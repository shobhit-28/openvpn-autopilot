
/**
 * The contract every VPN provider (OpenVPN now, WireGuard later) implements.
 *
 * A profile is: { id, name, host }.
 */
class VPNProvider {
  get name() {
    throw new Error('Not implemented');
  }

  /** @returns {Promise<boolean>} Whether the VPN client is installed. */
  async isAvailable() {
    throw new Error('Not implemented');
  }

  /** @returns {Promise<Array<{id: string, name: string, host: string|null}>>} */
  async listProfiles() {
    throw new Error('Not implemented');
  }

  /** @param {string} profileId */
  async connect(profileId) { // eslint-disable-line no-unused-vars
    throw new Error('Not implemented');
  }

  /** @param {string} profileId */
  async disconnect(profileId) { // eslint-disable-line no-unused-vars
    throw new Error('Not implemented');
  }
}

module.exports = VPNProvider;
