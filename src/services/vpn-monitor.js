
const EventEmitter = require('events');
const NetworkInspector = require('./network-inspector');

class VPNMonitor extends EventEmitter {
  constructor(options = {}) {
    super();

    this.inspector = options.inspector || new NetworkInspector();
    this.pollInterval = options.pollInterval || 3000;
    this.operationTimeout = options.operationTimeout || 20000;
    this.state = {
      status: 'unknown',
      message: 'VPN status has not been checked yet',
      updatedAt: new Date().toISOString(),
      network: null
    };
    this.pendingOperation = null;
    this.timer = null;
    this.refreshing = null;
  }

  getState() {
    return this.state;
  }

  setState(status, message, network = this.state.network) {
    this.state = {
      status,
      message,
      updatedAt: new Date().toISOString(),
      network
    };

    this.emit('state-changed', this.state);

    return this.state;
  }

  beginOperation(operation) {
    const status = operation === 'connect' ? 'connecting' : 'disconnecting';

    this.pendingOperation = {
      operation,
      deadline: Date.now() + this.operationTimeout
    };

    return this.setState(
      status,
      operation === 'connect'
        ? 'Waiting for VPN routes to become active'
        : 'Waiting for VPN routes to disappear'
    );
  }

  /** Ends a pending connect/disconnect that failed before it started. */
  cancelOperation(message) {
    this.pendingOperation = null;
    return this.setState('unknown', message || 'VPN operation failed');
  }

  /** Callers that arrive while a check runs get that check's result, not the old state. */
  refresh() {
    if (!this.refreshing) {
      this.refreshing = this.check().finally(() => {
        this.refreshing = null;
      });
    }

    return this.refreshing;
  }

  async check() {
    try {
      const network = await this.inspector.inspect();
      const hasVPNRoutes = network.hasVPNRoutes;

      if (this.pendingOperation) {
        const { operation, deadline } = this.pendingOperation;

        if (operation === 'connect' && hasVPNRoutes) {
          this.pendingOperation = null;
          return this.setState(
            'connected',
            'VPN routes detected',
            network
          );
        }

        if (operation === 'disconnect' && !hasVPNRoutes) {
          this.pendingOperation = null;
          return this.setState(
            'disconnected',
            'No VPN routes detected',
            network
          );
        }

        if (Date.now() < deadline) {
          return this.setState(
            operation === 'connect' ? 'connecting' : 'disconnecting',
            operation === 'connect'
              ? 'Waiting for VPN routes to become active'
              : 'Waiting for VPN routes to disappear',
            network
          );
        }

        this.pendingOperation = null;
      }

      return this.setState(
        hasVPNRoutes ? 'connected' : 'disconnected',
        hasVPNRoutes
          ? 'VPN-related routes detected'
          : 'No VPN-related routes detected',
        network
      );
    } catch (error) {
      this.pendingOperation = null;

      return this.setState(
        'unknown',
        error.message || 'Unable to inspect macOS network state'
      );
    }
  }

  async waitForStableState() {
    const deadline = Date.now() + this.operationTimeout + 5000;

    while (Date.now() < deadline) {
      await this.refresh();

      if (
        this.state.status !== 'connecting' &&
        this.state.status !== 'disconnecting'
      ) {
        return this.state;
      }

      await new Promise((resolve) => setTimeout(resolve, 1000));
    }

    return this.state;
  }

  start() {
    if (this.timer) {
      return;
    }

    this.refresh();

    this.timer = setInterval(() => {
      this.refresh();
    }, this.pollInterval);

    this.timer.unref?.();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

module.exports = VPNMonitor;
