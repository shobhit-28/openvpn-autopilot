
const EventEmitter = require('events');
const { createLogger } = require('../utils/logger');

const log = createLogger('controller');

// Tunnels drop when the Wi-Fi network changes or the Mac is offline, and
// OpenVPN Connect resumes the session by itself afterwards. So ownership only
// ends when the VPN stays down this long WHILE the network is up; time
// without any network does not count.
const OWNERSHIP_TIMEOUT = 120000;

/**
 * The only place that connects or disconnects the VPN. Runs one operation at
 * a time and remembers who started the current connection ('user' or
 * 'automation'), so automation never turns off a VPN the user turned on.
 *
 * Emits 'operation' { action, origin, ok, state, error } after each attempt.
 */
class VPNController extends EventEmitter {
  /**
   * @param {object} options
   * @param {import('../providers/base/provider')} options.provider
   * @param {import('../services/vpn-monitor')} options.monitor
   * @param {import('../services/profile-manager')} options.profiles
   * @param {() => boolean} [options.isNetworkUp] Whether the Mac is online
   * @param {import('../services/settings')} [options.settings] Saves who owns the
   *   VPN, so it survives app restarts
   */
  constructor({ provider, monitor, profiles, isNetworkUp = () => true, settings = null }) {
    super();

    this.provider = provider;
    this.monitor = monitor;
    this.profiles = profiles;
    this.isNetworkUp = isNetworkUp;
    this.settings = settings;
    this.busy = false;
    this.disconnectedSince = null;

    const saved = settings?.get('vpnOwnership') || {};
    this.connectedBy = ['user', 'automation'].includes(saved.connectedBy) ? saved.connectedBy : null;
    this.connectedProfileId = typeof saved.profileId === 'string' ? saved.profileId : null;

    if (this.connectedBy) {
      log.info('Restored VPN owner from the last run', { owner: this.connectedBy });
    }

    this.monitor.on('state-changed', (state) => this.trackOwnership(state));
  }

  trackOwnership(state) {
    if (state.status !== 'disconnected') {
      this.disconnectedSince = null;
      return;
    }

    if (this.busy || !this.connectedBy) {
      return;
    }

    // Offline: the session is only waiting for a network. Restart the clock.
    if (!this.isNetworkUp()) {
      this.disconnectedSince = null;
      return;
    }

    this.disconnectedSince = this.disconnectedSince || Date.now();

    if (Date.now() - this.disconnectedSince >= OWNERSHIP_TIMEOUT) {
      this.releaseOwnership();
    }
  }

  /** Saves the owner so a restart of the app does not forget it. */
  saveOwnership() {
    this.settings?.update('vpnOwnership', {
      connectedBy: this.connectedBy,
      profileId: this.connectedProfileId
    });
  }

  /** Records who is responsible for a VPN that is already on. */
  adoptOwnership(origin) {
    this.connectedBy = origin;
    this.disconnectedSince = null;
    this.saveOwnership();
  }

  /** Forget who started the VPN (e.g. the user took over outside the app). */
  releaseOwnership() {
    if (this.connectedBy) {
      log.info('Ownership released', { previousOwner: this.connectedBy });
    }

    this.connectedProfileId = null;
    this.connectedBy = null;
    this.disconnectedSince = null;
    this.saveOwnership();
  }

  /**
   * @param {{origin: 'user'|'automation', profileId?: string}} options
   */
  async connect({ origin, profileId } = {}) {
    const id = profileId || this.profiles.requireSelectedProfile().id;

    return this.run('connect', origin, async () => {
      const result = await this.provider.connect(id);
      this.connectedProfileId = id;
      this.connectedBy = origin;
      this.saveOwnership();
      return result;
    });
  }

  /**
   * @param {{origin: 'user'|'automation'}} options
   */
  async disconnect({ origin } = {}) {
    const id = this.connectedProfileId || this.profiles.requireSelectedProfile().id;

    return this.run('disconnect', origin, async () => {
      const result = await this.provider.disconnect(id);
      this.connectedProfileId = null;
      this.connectedBy = null;
      this.saveOwnership();
      return result;
    });
  }

  async run(action, origin, command) {
    if (this.busy) {
      throw new Error('Another VPN operation is already in progress.');
    }

    this.busy = true;
    this.monitor.beginOperation(action);

    try {
      const result = await command();
      const state = await this.monitor.waitForStableState();
      const ok = state.status === (action === 'connect' ? 'connected' : 'disconnected');

      this.emit('operation', { action, origin, ok, state, error: null });

      return { ...result, state };
    } catch (error) {
      this.monitor.cancelOperation(error.message);
      this.emit('operation', {
        action,
        origin,
        ok: false,
        state: this.monitor.getState(),
        error: error.message
      });

      throw error;
    } finally {
      this.busy = false;
    }
  }
}

module.exports = VPNController;
