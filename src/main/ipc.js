
const { ipcMain, app } = require('electron');
const OpenVPNProvider = require('../providers/openvpn');

const openVPN = new OpenVPNProvider();

function registerIpcHandlers() {
  ipcMain.handle('app:get-info', () => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform
  }));

  ipcMain.handle('vpn:get-profile', () => {
    return openVPN.getProfile();
  });

  ipcMain.handle('vpn:connect', async () => {
    return openVPN.connect();
  });

  ipcMain.handle('vpn:disconnect', async () => {
    return openVPN.disconnect();
  });
}

module.exports = {
  registerIpcHandlers
};
