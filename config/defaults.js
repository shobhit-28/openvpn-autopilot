// Built-in defaults. User choices (such as the selected VPN profile) are not
// stored here: they live in settings.json in the app's user data folder.
module.exports = {
  vpn: {
    provider: 'openvpn',
    profileId: null
  },
  automation: {
    enabled: true
  },
  openvpn: {
    executablePath: '/Applications/OpenVPN Connect.app/Contents/MacOS/OpenVPN Connect'
  }
};
