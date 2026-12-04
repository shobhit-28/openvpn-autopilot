
const { JSONStore } = require('../utils/storage');

const NETWORK_ID_PATTERN = /^router:([0-9a-f]{2}:){5}[0-9a-f]{2}$/;
const MAX_NAME_LENGTH = 50;

/**
 * Networks the user has named. A network is identified by its router's
 * hardware (MAC) address, which macOS exposes without any permission,
 * unlike the Wi-Fi name (SSID).
 *
 * Stored as { networks: { [id]: { name, firstSeen, lastSeen } } }.
 * Later steps add per-network rules (e.g. auto-connect) to the same entries.
 */
class NetworkRegistry {
  constructor(filePath) {
    this.store = new JSONStore(filePath, { networks: {} });
  }

  static isValidId(id) {
    return typeof id === 'string' && NETWORK_ID_PATTERN.test(id);
  }

  get(id) {
    return this.store.get('networks')[id] || null;
  }

  list() {
    return Object.entries(this.store.get('networks')).map(([id, network]) => ({
      id,
      ...network
    }));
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
      ...networks[id],
      name: cleanName,
      firstSeen: networks[id]?.firstSeen || now,
      lastSeen: now
    };

    this.store.set('networks', networks);

    return { id, ...networks[id] };
  }

  /** Records that a named network was just seen (no-op for unnamed ones). */
  touch(id) {
    const networks = this.store.get('networks');

    if (!networks[id]) {
      return;
    }

    networks[id].lastSeen = new Date().toISOString();
    this.store.set('networks', networks);
  }
}

module.exports = NetworkRegistry;
