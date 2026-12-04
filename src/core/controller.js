
const EventEmitter = require('events');
const { createLogger } = require('../utils/logger');

const log = createLogger('controller');

// Tunnels drop briefly when the Wi-Fi network changes and OpenVPN Connect
// reconnects by itself, so a short outage does not end ownership. Only a VPN
// that stays down this long is considered finished.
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
   */
  constructor({ provider, monitor, profiles }) {
    super();

    this.provider = provider;
    this.monitor = monitor;
    this.profiles = profiles;
    this.busy = false;
    this.connectedProfileId = null;
    this.connectedBy = null;
    this.disconnectedSince = null;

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

    this.disconnectedSince = this.disconnectedSince || Date.now();

    if (Date.now() - this.disconnectedSince >= OWNERSHIP_TIMEOUT) {
      this.releaseOwnership();
    }
  }

  /** Records who is responsible for a VPN that is already on. */
  adoptOwnership(origin) {
    this.connectedBy = origin;
    this.disconnectedSince = null;
  }

  /** Forget who started the VPN (e.g. the user took over outside the app). */
  releaseOwnership() {
    if (this.connectedBy) {
      log.info('Ownership released', { previousOwner: this.connectedBy });
    }

    this.connectedProfileId = null;
    this.connectedBy = null;
    this.disconnectedSince = null;
  }

  get connectedByAutomation() {
    return this.connectedBy === 'automation';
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
