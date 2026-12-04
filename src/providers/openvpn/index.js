
const fs = require('fs');
const config = require('../../../config/defaults');
const VPNProvider = require('../base/provider');
const { execute } = require('../../utils/exec');

// Profile ids from OpenVPN Connect are numeric strings; anything else is
// rejected before it reaches the command line.
const PROFILE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

// OpenVPN Connect settings that matter to Autopilot. Changing them does not
// affect how the VPN itself works:
//  - connect-on-launch: connecting by itself when opened fights the Wi-Fi rules.
//  - disconnect-confirmation: an "are you sure?" prompt blocks automatic disconnects.
const MANAGED_SETTINGS = ['connect-on-launch', 'disconnect-confirmation'];

// OpenVPN Connect's installer puts the app in /Applications/OpenVPN Connect/ and
// adds a /Applications/OpenVPN Connect.app shortcut to it. The shortcut can go
// missing (e.g. after restoring the app from the Trash), so the real location is
// checked too.
const INSTALLED_PATH = '/Applications/OpenVPN Connect/OpenVPN Connect.app/Contents/MacOS/OpenVPN Connect';

/**
 * Drives OpenVPN Connect through its command-line interface.
 */
class OpenVPNProvider extends VPNProvider {
  constructor(options = {}) {
    super();
    this.executablePath = options.executablePath || config.openvpn.executablePath;
    this.candidatePaths = [...new Set([this.executablePath, INSTALLED_PATH])];
  }

  get name() {
    return 'OpenVPN Connect';
  }

  /** Whether OpenVPN Connect is installed; commands then use the path that was found. */
  async isAvailable() {
    for (const candidate of this.candidatePaths) {
      try {
        await fs.promises.access(candidate, fs.constants.X_OK);
        this.executablePath = candidate;
        return true;
      } catch {
        // Try the next location.
      }
    }

    return false;
  }

  async ensureAvailable() {
    if (!(await this.isAvailable())) {
      throw new Error('OpenVPN Connect is not installed. Install it from openvpn.net, then try again.');
    }
  }

  async listProfiles() {
    await this.ensureAvailable();

    const { stdout } = await execute(this.executablePath, ['--list-profiles']);

    // The output is a JSON array; ignore anything printed around it.
    const start = stdout.indexOf('[');
    const end = stdout.lastIndexOf(']');

    if (start === -1 || end < start) {
      throw new Error('OpenVPN Connect returned an unexpected profile list.');
    }

    let profiles;

    try {
      profiles = JSON.parse(stdout.slice(start, end + 1));
    } catch {
      throw new Error('OpenVPN Connect returned an unreadable profile list.');
    }

    return profiles
      .filter((profile) => profile && PROFILE_ID_PATTERN.test(String(profile.id)))
      .map((profile) => ({
        id: String(profile.id),
        name: String(profile.name || profile.host || profile.id),
        host: profile.host ? String(profile.host) : null
      }));
  }

  /** OpenVPN Connect's own settings, e.g. { 'connect-on-launch': false, ... }. */
  async getSettings() {
    await this.ensureAvailable();

    const { stdout } = await execute(this.executablePath, ['--list-settings']);
    const start = stdout.indexOf('{');
    const end = stdout.lastIndexOf('}');

    try {
      return JSON.parse(stdout.slice(start, end + 1));
    } catch {
      throw new Error('OpenVPN Connect returned unreadable settings.');
    }
  }

  /** Changes one of the OpenVPN Connect settings Autopilot manages. */
  async setSetting(name, value) {
    if (!MANAGED_SETTINGS.includes(name) || typeof value !== 'boolean') {
      throw new Error('Unsupported OpenVPN Connect setting.');
    }

    await this.ensureAvailable();
    await execute(this.executablePath, [`--set-setting=${name}`, `--value=${value}`]);
  }

  validateProfileId(profileId) {
    if (!PROFILE_ID_PATTERN.test(String(profileId || ''))) {
      throw new Error('Choose a VPN profile first.');
    }
  }

  async connect(profileId) {
    this.validateProfileId(profileId);
    await this.ensureAvailable();

    const result = await execute(this.executablePath, [
      `--connect-shortcut=${profileId}`
    ]);

    return {
      success: true,
      action: 'connect',
      message: 'OpenVPN connection command executed',
      output: result.stdout
    };
  }

  async disconnect(profileId) {
    this.validateProfileId(profileId);
    await this.ensureAvailable();

    const result = await execute(this.executablePath, [
      `--disconnect-shortcut=${profileId}`
    ]);

    return {
      success: true,
      action: 'disconnect',
      message: 'OpenVPN disconnection command executed',
      output: result.stdout
    };
  }
}

module.exports = OpenVPNProvider;
