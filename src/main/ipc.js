
const { ipcMain, app, BrowserWindow } = require('electron');
const OpenVPNProvider = require('../providers/openvpn');
const VPNMonitor = require('../services/vpn-monitor');

const openVPN = new OpenVPNProvider();
const vpnMonitor = new VPNMonitor();

function broadcastVPNStatus(state) {
  BrowserWindow.getAllWindows().forEach((window) => {
    if (!window.isDestroyed()) {
      window.webContents.send('vpn:status-changed', state);
    }
  });
}

function registerIpcHandlers() {
  vpnMonitor.on('state-changed', broadcastVPNStatus);
  vpnMonitor.start();

  ipcMain.handle('app:get-info', () => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform
  }));

  ipcMain.handle('vpn:get-profile', () => openVPN.getProfile());

  ipcMain.handle('vpn:get-status', async () => {
    return vpnMonitor.refresh();
  });

  ipcMain.handle('vpn:connect', async () => {
    vpnMonitor.beginOperation('connect');

    try {
      const result = await openVPN.connect();
      const state = await vpnMonitor.waitForStableState();

      return {
        ...result,
        state
      };
    } catch (error) {
      vpnMonitor.pendingOperation = null;
      vpnMonitor.setState('unknown', error.message);

      throw error;
    }
  });

  ipcMain.handle('vpn:disconnect', async () => {
    vpnMonitor.beginOperation('disconnect');

    try {
      const result = await openVPN.disconnect();
      const state = await vpnMonitor.waitForStableState();

      return {
        ...result,
        state
      };
    } catch (error) {
      vpnMonitor.pendingOperation = null;
      vpnMonitor.setState('unknown', error.message);

      throw error;
    }
  });
}

module.exports = {
  registerIpcHandlers
};
