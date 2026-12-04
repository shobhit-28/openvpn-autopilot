
const EventEmitter = require('events');
const { decide } = require('../core/rule-engine');
const { createLogger } = require('../utils/logger');

const log = createLogger('automation');

// Wait for the network to settle before acting (Wi-Fi changes come in bursts:
// router -> disconnected -> router during roaming or wake from sleep).
const NETWORK_SETTLE_DELAY = 3000;

// A VPN change seen right after a network change is the network's doing
// (tunnels drop when Wi-Fi changes), not the user's.
const NETWORK_CHANGE_GRACE = 30000;

// A VPN change seen right after our own operation is ours.
const OPERATION_GRACE = 10000;

const STARTUP_DELAY = 4000;

/**
 * Applies the Wi-Fi rules. Acts only on discrete events (network change,
 * rule change, switching automation on, resume, startup) and never retries in
 * a loop, so it cannot fight the user.
 *
 * When the user connects or disconnects the VPN themselves (in this app or in
 * OpenVPN Connect), automation pauses until the Wi-Fi network changes or the
 * user clicks Resume.
 *
 * State: { enabled, status, paused, network, message, lastAction, updatedAt }
 *  - status: 'off' | 'paused' | 'active' | 'working'
 */
class Automation extends EventEmitter {
  constructor({ controller, wifiMonitor, vpnMonitor, registry, profiles, settings }) {
    super();

    this.controller = controller;
    this.wifiMonitor = wifiMonitor;
    this.vpnMonitor = vpnMonitor;
    this.registry = registry;
    this.profiles = profiles;
    this.settings = settings;

    this.paused = null; // { since, reason }
    this.working = false;
    this.lastAction = null; // { action, ok, message, at }
    this.message = 'Starting...';
    this.settleTimer = null;
    this.startupTimer = null;
    this.lastNetworkChangeAt = 0;
    this.lastOperationAt = 0;
    this.lastVPNStatus = null;
    this.recheckedSinceNetworkChange = false;
    this.state = this.buildState();
  }

  get enabled() {
    return this.settings.get('automation').enabled !== false;
  }

  start() {
    this.wifiMonitor.on('network-changed', (event) => this.handleNetworkChange(event));
    this.wifiMonitor.on('state-changed', () => this.publish());
    this.vpnMonitor.on('state-changed', (state) => this.handleVPNState(state));
    this.registry.on('changed', () => this.handleRulesChanged());
    this.controller.on('operation', (event) => this.handleOperation(event));

    this.startupTimer = setTimeout(() => this.evaluate('startup'), STARTUP_DELAY);
    this.publish();
  }

  getState() {
    return this.state;
  }

  // ---------------------------------------------------------------------------
  // User actions
  // ---------------------------------------------------------------------------

  setEnabled(enabled) {
    this.settings.update('automation', { enabled: Boolean(enabled) });
    this.paused = null;

    if (enabled) {
      this.evaluate('enabled');
    } else {
      this.message = 'Automation is off. The VPN is only changed when you click Connect or Disconnect.';
      this.publish();
    }

    return this.state;
  }

  resume() {
    this.paused = null;
    this.evaluate('resume');
    return this.state;
  }

  // ---------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------

  handleNetworkChange(event = {}) {
    this.lastNetworkChangeAt = Date.now();
    log.info('Network changed', {
      from: event.previousNetworkId ?? null,
      to: event.networkId ?? null,
      vpn: this.vpnMonitor.getState().status,
      owner: this.controller.connectedBy
    });

    // The network evaluation below replaces the startup one.
    clearTimeout(this.startupTimer);
    this.recheckedSinceNetworkChange = false;

    // A new network ends a manual pause.
    if (this.paused) {
      this.paused = null;
    }

    clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => {
      this.settleTimer = null;
      this.evaluate('network');
    }, NETWORK_SETTLE_DELAY);
    this.publish();
  }

  handleRulesChanged() {
    // Apply a rule change for the current network right away.
    this.evaluate('rule');
  }

  handleOperation({ action, origin, ok, error }) {
    this.lastOperationAt = Date.now();
    log.info('VPN operation finished', { action, origin, ok, error });

    if (origin === 'user') {
      this.pause(`You ${action === 'connect' ? 'connected' : 'disconnected'} the VPN yourself.`);
    }

    if (origin === 'automation') {
      this.lastAction = {
        action,
        ok,
        message: ok
          ? `VPN ${action === 'connect' ? 'connected' : 'disconnected'} automatically.`
          : `Automatic ${action} failed${error ? `: ${error}` : '. The VPN state could not be confirmed'}.`,
        at: new Date().toISOString()
      };
    }

    this.publish();
  }

  handleVPNState(state) {
    const previous = this.lastVPNStatus;
    this.lastVPNStatus = state.status;

    if (previous !== state.status) {
      log.info('VPN status changed', {
        from: previous,
        to: state.status,
        owner: this.controller.connectedBy,
        busy: this.controller.busy || this.working
      });
    }

    if (this.controller.busy || this.working) {
      return;
    }

    const now = Date.now();
    const afterNetworkChange = now - this.lastNetworkChangeAt < NETWORK_CHANGE_GRACE;

    // After a network change OpenVPN Connect often re-establishes the tunnel
    // by itself, possibly after the rules were already checked while it was
    // down. Check once more when it comes back.
    if (
      afterNetworkChange &&
      state.status === 'connected' &&
      previous !== null &&
      previous !== 'connected' &&
      !this.recheckedSinceNetworkChange &&
      !this.settleTimerPending()
    ) {
      this.recheckedSinceNetworkChange = true;
      log.info('VPN came back after a network change; checking rules again');
      this.evaluate('vpn-reconnected');
      return;
    }

    const flipped = (previous === 'connected' && state.status === 'disconnected') ||
      (previous === 'disconnected' && state.status === 'connected');

    if (!flipped || afterNetworkChange || now - this.lastOperationAt < OPERATION_GRACE) {
      return;
    }

    // Changed outside this app, e.g. in OpenVPN Connect: the user took over.
    this.controller.releaseOwnership();

    if (this.enabled) {
      this.pause(`The VPN was ${state.status === 'connected' ? 'connected' : 'disconnected'} outside Autopilot.`);
    }
  }

  settleTimerPending() {
    return this.settleTimer !== null;
  }

  pause(reason) {
    if (!this.enabled) {
      return;
    }

    log.info('Automation paused', { reason });
    clearTimeout(this.settleTimer);
    this.settleTimer = null;
    this.paused = { since: new Date().toISOString(), reason };
    this.message = `${reason} Automation is paused until you change networks or click Resume.`;
    this.publish();
  }

  // ---------------------------------------------------------------------------
  // Decision
  // ---------------------------------------------------------------------------

  currentRule() {
    const { networkId } = this.wifiMonitor.getState();
    return networkId ? this.registry.get(networkId) : null;
  }

  async evaluate(trigger) {
    if (this.working) {
      log.info('Skipped rule check: automation is already working', { trigger });
      return;
    }

    const profileState = this.profiles.getState();
    const wifi = this.wifiMonitor.getState();
    const rule = this.currentRule();
    const vpnStatus = this.vpnMonitor.getState().status;

    // A VPN that is on while we are on an auto-connect network is what the
    // rule wants, so automation takes charge of it unless someone else owns
    // it. This covers a VPN that was already on when the app started.
    if (
      this.enabled &&
      !this.paused &&
      rule?.autoConnect &&
      wifi.networkId === rule.id &&
      vpnStatus === 'connected' &&
      !this.controller.connectedBy
    ) {
      this.controller.adoptOwnership('automation');
      log.info('Took charge of a VPN that was already on', { network: rule.name });
    }

    const decision = decide({
      enabled: this.enabled,
      paused: Boolean(this.paused),
      wifi,
      rule,
      vpnStatus,
      connectedByAutomation: this.controller.connectedByAutomation,
      defaultProfileId: profileState.selected?.id || null,
      profiles: profileState.profiles
    });

    log.info('Rule check', {
      trigger,
      network: wifi.networkId,
      rule: rule ? { name: rule.name, autoConnect: rule.autoConnect } : null,
      vpn: vpnStatus,
      owner: this.controller.connectedBy,
      paused: Boolean(this.paused),
      decision: decision.action,
      reason: decision.reason
    });

    if (decision.action === 'none') {
      if (!this.paused) {
        this.message = decision.reason;
      }

      this.publish();
      return;
    }

    if (this.controller.busy) {
      this.message = 'Waiting for the current VPN operation to finish.';
      this.publish();
      return;
    }

    this.working = true;
    this.message = decision.reason;
    this.publish();

    try {
      if (decision.action === 'connect') {
        await this.controller.connect({ origin: 'automation', profileId: decision.profileId });
      } else {
        await this.controller.disconnect({ origin: 'automation' });
      }
    } catch {
      // Recorded through the controller's 'operation' event.
    } finally {
      this.working = false;
      this.message = this.lastAction?.message || decision.reason;
      this.publish();
    }

    this.emit('evaluated', { trigger, decision });
  }

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------

  buildState() {
    const wifi = this.wifiMonitor.getState();
    const rule = wifi.networkId ? this.registry.get(wifi.networkId) : null;

    let status = 'active';
    if (!this.enabled) {
      status = 'off';
    } else if (this.paused) {
      status = 'paused';
    } else if (this.working) {
      status = 'working';
    }

    return {
      enabled: this.enabled,
      status,
      paused: this.paused,
      network: rule
        ? { id: rule.id, name: rule.name, autoConnect: rule.autoConnect }
        : null,
      message: !this.enabled
        ? 'Automation is off. The VPN is only changed when you click Connect or Disconnect.'
        : this.message,
      lastAction: this.lastAction,
      updatedAt: new Date().toISOString()
    };
  }

  publish() {
    const next = this.buildState();
    const { updatedAt, ...comparable } = next;
    const { updatedAt: _previous, ...current } = this.state;

    if (JSON.stringify(comparable) === JSON.stringify(current)) {
      return;
    }

    this.state = next;
    this.emit('state-changed', this.state);
  }
}

module.exports = Automation;
