
const EventEmitter = require('events');
const { JSONStore } = require('../utils/storage');

const NETWORK_ID_PATTERN = /^router:([0-9a-f]{2}:){5}[0-9a-f]{2}$/;
const PROFILE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_NAME_LENGTH = 50;

/**
 * Networks the user has named, and the automation rule for each.
 *
 * A network is identified by its router's hardware (MAC) address, which macOS
 * exposes without any permission, unlike the Wi-Fi name (SSID).
 *
 * Stored as { networks: { [id]: { name, autoConnect, profileId, firstSeen, lastSeen } } }
 *  - autoConnect: connect the VPN whenever this network is joined.
 *  - profileId:   VPN profile to use here; null means the selected default.
 *
 * Emits 'changed' with the full list whenever names or rules change.
 */
class NetworkRegistry extends EventEmitter {
  constructor(filePath) {
    super();
    this.store = new JSONStore(filePath, { networks: {} });
  }

  static isValidId(id) {
    return typeof id === 'string' && NETWORK_ID_PATTERN.test(id);
  }

  normalize(id, network) {
    return {
      id,
      name: network.name,
      autoConnect: Boolean(network.autoConnect),
      profileId: network.profileId || null,
      firstSeen: network.firstSeen || null,
      lastSeen: network.lastSeen || null
    };
  }

  get(id) {
    const network = this.store.get('networks')[id];
    return network ? this.normalize(id, network) : null;
  }

  list() {
    return Object.entries(this.store.get('networks'))
      .map(([id, network]) => this.normalize(id, network))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  requireNetwork(id) {
    if (!NetworkRegistry.isValidId(id) || !this.store.get('networks')[id]) {
      throw new Error('That network is not saved. Name it first.');
    }
  }

  save(networks) {
    this.store.set('networks', networks);
    this.emit('changed', this.list());
  }

  setName(id, name) {
    if (!NetworkRegistry.isValidId(id)) {
      throw new Error('Unknown network.');
    }

    const cleanName = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';

    if (!cleanName) {
      throw new Error('Please enter a name for this network.');
    }

    if (cleanName.length > MAX_NAME_LENGTH) {
      throw new Error(`Network names can be at most ${MAX_NAME_LENGTH} characters.`);
    }

    const networks = this.store.get('networks');
    const now = new Date().toISOString();

    networks[id] = {
      autoConnect: false,
      profileId: null,
      ...networks[id],
      name: cleanName,
      firstSeen: networks[id]?.firstSeen || now,
      lastSeen: now
    };

    this.save(networks);

    return this.get(id);
  }

  /**
   * @param {string} id
   * @param {{autoConnect?: boolean, profileId?: string|null}} rule
   */
  setRule(id, rule = {}) {
    this.requireNetwork(id);

    const networks = this.store.get('networks');
    const next = { ...networks[id] };

    if ('autoConnect' in rule) {
      next.autoConnect = rule.autoConnect === true;
    }

    if ('profileId' in rule) {
      if (rule.profileId !== null && !PROFILE_ID_PATTERN.test(String(rule.profileId))) {
        throw new Error('Invalid VPN profile.');
      }

      next.profileId = rule.profileId;
    }

    networks[id] = next;
    this.save(networks);

    return this.get(id);
  }

  forget(id) {
    this.requireNetwork(id);

    const networks = this.store.get('networks');
    delete networks[id];
    this.save(networks);
  }

  /** Records that a named network was just seen (no-op for unnamed ones). */
  touch(id) {
    const networks = this.store.get('networks');

    if (!networks[id]) {
      return;
    }

    networks[id].lastSeen = new Date().toISOString();
    // Not a user-visible change: save without emitting 'changed'.
    this.store.set('networks', networks);
  }
}

module.exports = NetworkRegistry;
