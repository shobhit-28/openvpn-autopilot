
const config = require('../../../config/defaults');
const { execute } = require('../../utils/exec');

class OpenVPNProvider {
  constructor() {
    this.executablePath = config.openvpn.executablePath;
    this.profile = config.vpn.profile;
  }

  async connect() {
    const result = await execute(this.executablePath, [
      `--connect-shortcut=${this.profile.id}`
    ]);

    return {
      success: true,
      action: 'connect',
      message: 'OpenVPN connection command executed',
      output: result.stdout
    };
  }

  async disconnect() {
    const result = await execute(this.executablePath, [
      `--disconnect-shortcut=${this.profile.id}`
    ]);

    return {
      success: true,
      action: 'disconnect',
      message: 'OpenVPN disconnection command executed',
      output: result.stdout
    };
  }

  getProfile() {
    return {
      ...this.profile
    };
  }
}

module.exports = OpenVPNProvider;
