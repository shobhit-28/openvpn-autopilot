
const EventEmitter = require('events');

// Re-reading profiles from OpenVPN Connect takes ~2s, so automatic refreshes
// (e.g. when the window gains focus) are spaced out.
const MIN_AUTO_REFRESH_INTERVAL = 30000;

/**
 * Knows which VPN profiles exist in the VPN client and which one the user
 * selected. The selection is saved in settings.
 *
 * State: { profiles, selectedId, selected, missing, loading, error, updatedAt }
 *  - missing: the saved profile no longer exists in the VPN client.
 */
class ProfileManager extends EventEmitter {
  /**
   * @param {object} options
   * @param {import('../providers/base/provider')} options.provider
   * @param {import('./settings')} options.settings
   */
  constructor({ provider, settings }) {
    super();

    this.provider = provider;
    this.settings = settings;
    this.lastRefreshAt = 0;
    this.pendingRefresh = null;

    this.state = this.buildState({
      profiles: [],
      loading: true,
      error: null
    });
  }

  getState() {
    return this.state;
  }

  /** The selected profile, or an error explaining why there is none. */
  requireSelectedProfile() {
    const { selected, missing, selectedId } = this.state;

    if (selected) {
      return selected;
    }

    if (missing) {
      throw new Error('The selected VPN profile no longer exists in OpenVPN Connect. Choose another profile.');
    }

    // Profiles may not have loaded yet; trust the saved id.
    if (selectedId && this.state.loading) {
      return { id: selectedId, name: selectedId, host: null };
    }

    throw new Error('Choose a VPN profile first.');
  }

  buildState({ profiles, loading, error }) {
    const selectedId = this.settings.get('vpn').profileId || null;
    const selected = profiles.find((profile) => profile.id === selectedId) || null;

    return {
      profiles,
      selectedId,
      selected,
      missing: Boolean(selectedId && !selected && !loading && !error),
      loading,
      error,
      provider: this.provider.name,
      updatedAt: new Date().toISOString()
    };
  }

  setState(values) {
    this.state = this.buildState({
      profiles: this.state?.profiles || [],
      loading: false,
      error: null,
      ...values
    });

    this.emit('state-changed', this.state);

    return this.state;
  }

  /** Re-reads profiles from the VPN client. Concurrent calls share one read. */
  refresh() {
    if (this.pendingRefresh) {
      return this.pendingRefresh;
    }

    this.pendingRefresh = this.loadProfiles().finally(() => {
      this.pendingRefresh = null;
    });

    return this.pendingRefresh;
  }

  /** Refreshes only if the last read is older than the minimum interval. */
  refreshIfStale() {
    if (Date.now() - this.lastRefreshAt < MIN_AUTO_REFRESH_INTERVAL) {
      return Promise.resolve(this.state);
    }

    return this.refresh();
  }

  async loadProfiles() {
    this.lastRefreshAt = Date.now();

    if (this.state.error) {
      this.setState({ loading: true, error: null });
    }

    try {
      const profiles = await this.provider.listProfiles();
      const { profileId } = this.settings.get('vpn');

      // With exactly one profile and nothing chosen yet, choose it.
      if (!profileId && profiles.length === 1) {
        this.settings.update('vpn', { profileId: profiles[0].id });
      }

      return this.setState({ profiles });
    } catch (error) {
      return this.setState({ error: error.message || 'Unable to read VPN profiles.' });
    }
  }

  select(profileId) {
    const profile = this.state.profiles.find((item) => item.id === profileId);

    if (!profile) {
      throw new Error('That VPN profile was not found. Refresh the list and try again.');
    }

    this.settings.update('vpn', { profileId: profile.id });

    return this.setState({ profiles: this.state.profiles });
  }
}

module.exports = ProfileManager;
