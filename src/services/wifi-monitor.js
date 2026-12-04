
const EventEmitter = require('events');
const { execute } = require('../utils/exec');

// macOS hides the Wi-Fi name (SSID) from apps without Location permission,
// and that permission cannot be granted to an app without an Apple-issued
// signing certificate. So networks are recognised by their router's MAC
// address instead, which needs no permission. The user names each network
// once; the name is stored in the NetworkRegistry.

const MAC_PATTERN = /\b([0-9a-f]{1,2}(?::[0-9a-f]{1,2}){5})\b/i;

function isRedacted(value) {
  return /^<\s*redacted\s*>$/i.test(value);
}

/** Pads each octet so "a:b:c:d:e:f" and "0a:0b:..." give the same id. */
function normalizeMAC(mac) {
  return mac
    .toLowerCase()
    .split(':')
    .map((octet) => octet.padStart(2, '0'))
    .join(':');
}

class WiFiMonitor extends EventEmitter {
  /**
   * @param {object} options
   * @param {import('./network-registry')} [options.registry] Named networks
   * @param {number} [options.pollInterval]
   */
  constructor(options = {}) {
    super();

    this.registry = options.registry || null;
    this.pollInterval = options.pollInterval || 5000;
    this.timer = null;
    this.refreshing = null;
    this.wifiInterface = undefined;
    this.lastNetworkKey = undefined;

    this.state = {
      status: 'unknown',
      interface: null,
      networkId: null,
      routerIP: null,
      routerMAC: null,
      ssid: null,
      dnsServers: [],
      name: null,
      known: false,
      message: 'Checking Wi-Fi...',
      updatedAt: new Date().toISOString()
    };
  }

  getState() {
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

  /** Re-applies saved names to the current state (call after renaming). */
  reloadNames() {
    return this.updateState({ ...this.state });
  }

  // ---------------------------------------------------------------------------
  // macOS queries
  // ---------------------------------------------------------------------------

  async getWiFiInterface() {
    // Hardware does not change while the app runs; look it up once.
    if (this.wifiInterface !== undefined) {
      return this.wifiInterface;
    }

    const { stdout } = await execute(
      '/usr/sbin/networksetup',
      ['-listallhardwareports']
    );

    const blocks = stdout.split(/Hardware Port:\s*/i).slice(1);
    this.wifiInterface = null;

    for (const block of blocks) {
      const hardwarePort = block.split('\n')[0].trim();
      const device = block.match(/Device:\s*(\S+)/i)?.[1];

      if (device && /^(wi-fi|wifi|airport)$/i.test(hardwarePort)) {
        this.wifiInterface = device;
        break;
      }
    }

    return this.wifiInterface;
  }

  async getWiFiDetails(networkInterface) {
    const { stdout } = await execute(
      '/usr/sbin/ipconfig',
      ['getsummary', networkInterface]
    );

    const linkStatus = stdout.match(/^\s*LinkStatusActive\s*:\s*(TRUE|FALSE)\s*$/im);
    const ssidMatch = stdout.match(/^\s*SSID\s*:\s*(.*?)\s*$/im);
    const routerMatch = stdout.match(/^\s*Router\s*:\s*(\d{1,3}(?:\.\d{1,3}){3})\s*$/im);
    // DHCP-provided DNS, e.g. "domain_name_server (ip_mult): {192.168.1.1, 8.8.8.8}"
    const dnsMatch = stdout.match(/domain_name_server\s*\(ip_mult\)\s*:\s*\{([^}]*)\}/i);
    const dnsServers = (dnsMatch?.[1] || '')
      .split(',')
      .map((value) => value.trim())
      .filter((value) => /^\d{1,3}(\.\d{1,3}){3}$/.test(value) && !value.startsWith('127.'));

    const connected = linkStatus?.[1]?.toUpperCase() === 'TRUE';
    const rawSSID = ssidMatch?.[1]?.trim() || null;

    return {
      connected,
      // Usually redacted on modern macOS; kept in case a future macOS shows it.
      ssid: connected && rawSSID && !isRedacted(rawSSID) ? rawSSID : null,
      routerIP: connected ? routerMatch?.[1] || null : null,
      dnsServers: connected ? dnsServers : []
    };
  }

  async lookupMAC(ip, networkInterface) {
    try {
      const { stdout } = await execute('/usr/sbin/arp', ['-n', ip]);
      const match = stdout.match(MAC_PATTERN);

      if (match && stdout.includes(networkInterface)) {
        return normalizeMAC(match[1]);
      }
    } catch {
      // No ARP entry: handled by the caller.
    }

    return null;
  }

  async getRouterMAC(routerIP, networkInterface) {
    const cached = await this.lookupMAC(routerIP, networkInterface);

    if (cached) {
      return cached;
    }

    // The ARP entry can expire; one ping makes macOS look the router up again.
    try {
      await execute('/sbin/ping', ['-c', '1', '-t', '1', routerIP], { timeout: 3000 });
    } catch {
      // Some routers ignore ping; the ARP lookup still happens.
    }

    return this.lookupMAC(routerIP, networkInterface);
  }

  // ---------------------------------------------------------------------------
  // Polling
  // ---------------------------------------------------------------------------

  /** Checks the Wi-Fi now; a caller during a check gets that check's result, not the old state. */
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
      const networkInterface = await this.getWiFiInterface();

      if (!networkInterface) {
        return this.updateState({ status: 'unavailable' });
      }

      const details = await this.getWiFiDetails(networkInterface);

      if (!details.connected) {
        return this.updateState({ status: 'disconnected', interface: networkInterface });
      }

      // Reuse the MAC while the router IP is unchanged, to avoid running
      // arp on every poll.
      const routerMAC = details.routerIP && details.routerIP === this.state.routerIP && this.state.routerMAC
        ? this.state.routerMAC
        : details.routerIP
          ? await this.getRouterMAC(details.routerIP, networkInterface)
          : null;

      return this.updateState({
        status: 'connected',
        interface: networkInterface,
        routerIP: details.routerIP,
        routerMAC,
        ssid: details.ssid,
        dnsServers: details.dnsServers
      });
    } catch (error) {
      return this.updateState({
        ...this.state,
        status: 'unknown',
        message: error.message || 'Unable to read Wi-Fi status'
      });
    }
  }

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------

  describe(state) {
    switch (state.status) {
      case 'connected':
        if (state.known) {
          return `Connected to ${state.name}`;
        }

        if (state.networkId) {
          return 'Connected to a network Autopilot has not seen before. Name it so you can add rules for it.';
        }

        return 'Connected to Wi-Fi, but the network could not be identified yet.';
      case 'disconnected':
        return 'Not connected to a Wi-Fi network';
      case 'unavailable':
        return 'No Wi-Fi hardware found';
      default:
        return state.message || 'Unable to read Wi-Fi status';
    }
  }

  updateState(next) {
    const connected = next.status === 'connected';
    const networkId = connected && next.routerMAC ? `router:${next.routerMAC}` : null;
    const saved = networkId && this.registry ? this.registry.get(networkId) : null;

    const candidate = {
      status: next.status,
      interface: next.interface ?? null,
      networkId,
      routerIP: connected ? next.routerIP ?? null : null,
      routerMAC: connected ? next.routerMAC ?? null : null,
      ssid: connected ? next.ssid ?? null : null,
      dnsServers: connected ? next.dnsServers ?? [] : [],
      name: saved?.name || next.ssid || null,
      known: Boolean(saved)
    };

    candidate.message = next.status === 'unknown' && next.message
      ? next.message
      : this.describe(candidate);

    const changed = Object.keys(candidate).some((key) => (
      Array.isArray(candidate[key])
        ? candidate[key].join(',') !== (this.state[key] || []).join(',')
        : candidate[key] !== this.state[key]
    ));

    if (!changed) {
      return this.state;
    }

    this.state = {
      ...candidate,
      updatedAt: new Date().toISOString()
    };

    this.emit('state-changed', this.state);

    // The "network" is the router we are on, or the lack of a connection.
    const networkKey = this.state.networkId || this.state.status;

    if (this.lastNetworkKey !== networkKey) {
      if (this.state.known) {
        this.registry.touch(this.state.networkId);
      }

      if (this.lastNetworkKey !== undefined) {
        this.emit('network-changed', {
          previousNetworkId: this.lastNetworkKey.startsWith('router:') ? this.lastNetworkKey : null,
          networkId: this.state.networkId,
          state: this.state
        });
      }

      this.lastNetworkKey = networkKey;
    }

    return this.state;
  }
}

module.exports = WiFiMonitor;
