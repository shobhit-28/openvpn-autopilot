
const defaults = require('../../config/defaults');
const { JSONStore } = require('../utils/storage');

/**
 * User settings, saved as settings.json in the app's user data folder.
 * Each section is merged over config/defaults.js, so new default keys appear
 * automatically for existing users.
 */
class Settings {
  constructor(filePath) {
    this.store = new JSONStore(filePath, {});
  }

  /** Returns one section (e.g. 'vpn') with defaults filled in. */
  get(section) {
    return {
      ...(defaults[section] || {}),
      ...(this.store.get(section) || {})
    };
  }

  /** Merges values into a section and saves. */
  update(section, values) {
    const next = {
      ...(this.store.get(section) || {}),
      ...values
    };

    this.store.set(section, next);

    return this.get(section);
  }
}

module.exports = Settings;
