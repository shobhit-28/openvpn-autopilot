
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execute } = require('../utils/exec');

const HELPER_PATH = '/Library/PrivilegedHelperTools/com.shobhit.openvpnautopilot.helper';
const SUDOERS_PATH = '/etc/sudoers.d/openvpn-autopilot';
const HELPER_VERSION = '1';
const SOURCE_PATH = path.join(__dirname, '..', '..', 'resources', 'helper', 'autopilot-helper.sh');
const USERNAME_PATTERN = /^[a-z_][a-z0-9_.-]{0,31}$/i;

const PROMPT = 'OpenVPN Autopilot needs administrator access once, to install a small helper that sends excluded sites outside the VPN.';

/** Escapes text for a double-quoted AppleScript string. */
function appleScriptString(text) {
  return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Runs a shell script as root after the standard macOS admin password prompt. */
async function runAsAdmin(script) {
  try {
    await execute('/usr/bin/osascript', [
      '-e',
      `do shell script ${appleScriptString(script)} with prompt ${appleScriptString(PROMPT)} with administrator privileges`
    ], { timeout: 120000 });
  } catch (error) {
    if (/-128|cancel/i.test(error.message)) {
      throw new Error('Setup was cancelled.');
    }

    throw new Error(`Administrator step failed: ${error.message}`);
  }
}

/**
 * The root-owned helper script (resources/helper/autopilot-helper.sh) and the
 * sudoers rule that lets this user run it without a password.
 */
class PrivilegedHelper {
  get path() {
    return HELPER_PATH;
  }

  /** @returns {Promise<'installed'|'outdated'|'missing'>} */
  async status() {
    if (!fs.existsSync(HELPER_PATH) || !fs.existsSync(SUDOERS_PATH)) {
      return 'missing';
    }

    try {
      const version = await this.run(['version']);
      return version.trim() === HELPER_VERSION ? 'installed' : 'outdated';
    } catch {
      return 'missing';
    }
  }

  /** Runs a helper command as root (no password: allowed by the sudoers rule). */
  async run(args) {
    const { stdout } = await execute('/usr/bin/sudo', ['-n', HELPER_PATH, ...args], {
      timeout: 15000
    });

    return stdout;
  }

  async install() {
    const username = os.userInfo().username;

    if (!USERNAME_PATTERN.test(username)) {
      throw new Error('Your macOS user name contains characters the installer does not support.');
    }

    const source = fs.readFileSync(SOURCE_PATH);
    const hash = crypto.createHash('sha256').update(source).digest('hex');

    // Copy the script out of the app (it may be inside an .asar archive) to a
    // private temp folder the root step can read.
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'autopilot-helper-'));
    const staged = path.join(directory, 'helper.sh');
    fs.writeFileSync(staged, source, { mode: 0o644 });

    if (/['\n]/.test(staged)) {
      throw new Error('Unexpected temporary folder path.');
    }

    const rule = `${username} ALL=(root) NOPASSWD: ${HELPER_PATH}`;

    const script = [
      'set -e',
      'mkdir -p /Library/PrivilegedHelperTools',
      `install -o root -g wheel -m 755 '${staged}' '${HELPER_PATH}'`,
      // The installed copy must be exactly what the app shipped.
      `if [ "$(shasum -a 256 '${HELPER_PATH}' | cut -d ' ' -f 1)" != '${hash}' ]; then rm -f '${HELPER_PATH}'; echo 'helper verification failed' >&2; exit 1; fi`,
      'rule_file=$(mktemp /tmp/autopilot-sudoers.XXXXXX)',
      `printf '%s\\n' '${rule}' > "$rule_file"`,
      // Never install a sudoers file that does not validate.
      'visudo -cf "$rule_file" >/dev/null',
      `install -o root -g wheel -m 440 "$rule_file" '${SUDOERS_PATH}'`,
      'rm -f "$rule_file"'
    ].join('\n');

    try {
      await runAsAdmin(script);
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }

    const status = await this.status();

    if (status !== 'installed') {
      throw new Error('The helper was installed but cannot be run. Try setting it up again.');
    }

    return status;
  }

  async uninstall() {
    const script = [
      // Remove resolver files this helper created (they start with its marker).
      'for f in /etc/resolver/*; do [ -f "$f" ] && [ "$(head -n 1 "$f")" = "# managed by openvpn-autopilot" ] && rm -f "$f"; done; true',
      `rm -f '${SUDOERS_PATH}' '${HELPER_PATH}'`,
      'dscacheutil -flushcache; killall -HUP mDNSResponder 2>/dev/null; true'
    ].join('\n');

    await runAsAdmin(script);
  }
}

module.exports = PrivilegedHelper;
