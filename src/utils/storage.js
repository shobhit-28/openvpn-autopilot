
const fs = require('fs');
const path = require('path');

/**
 * A small JSON file store. Writes go to a temporary file first and are then
 * renamed into place, so a crash mid-write never leaves a corrupt file.
 */
class JSONStore {
  /**
   * @param {string} filePath Absolute path of the JSON file.
   * @param {object} defaults Value used when the file does not exist yet.
   */
  constructor(filePath, defaults = {}) {
    this.filePath = filePath;
    this.defaults = defaults;
    this.data = this.load();
  }

  load() {
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      return { ...structuredClone(this.defaults), ...JSON.parse(raw) };
    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.warn(`[storage] Could not read ${this.filePath}: ${error.message}`);
      }

      return structuredClone(this.defaults);
    }
  }

  get(key) {
    return this.data[key];
  }

  set(key, value) {
    this.data[key] = value;
    this.save();
    return value;
  }

  save() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });

    const temporaryPath = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(temporaryPath, `${JSON.stringify(this.data, null, 2)}\n`);
    fs.renameSync(temporaryPath, this.filePath);
  }
}

module.exports = {
  JSONStore
};
