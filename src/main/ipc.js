
const path = require('path');
const { ipcMain, app, BrowserWindow } = require('electron');
const OpenVPNProvider = require('../providers/openvpn');
const VPNMonitor = require('../services/vpn-monitor');
const WiFiMonitor = require('../services/wifi-monitor');
const NetworkRegistry = require('../services/network-registry');
const ProfileManager = require('../services/profile-manager');
const Settings = require('../services/settings');

const userData = app.getPath('userData');
const settings = new Settings(path.join(userData, 'settings.json'));
const openVPN = new OpenVPNProvider({
  executablePath: settings.get('openvpn').executablePath
});
const profileManager = new ProfileManager({ provider: openVPN, settings });
const vpnMonitor = new VPNMonitor();
const networkRegistry = new NetworkRegistry(path.join(userData, 'networks.json'));
const wifiMonitor = new WiFiMonitor({ registry: networkRegistry });

// The profile we last connected, so "disconnect" targets it even if the user
// selects a different profile in the meantime.
let connectedProfileId = null;

function broadcast(channel, state) {
  BrowserWindow.getAllWindows().forEach((window) => {
    if (!window.isDestroyed()) {
      window.webContents.send(channel, state);
    }
  });
}

function registerIpcHandlers() {
  vpnMonitor.on('state-changed', (state) => {
    broadcast('vpn:status-changed', state);
  });

  wifiMonitor.on('state-changed', (state) => {
    broadcast('wifi:status-changed', state);
  });

  profileManager.on('state-changed', (state) => {
    broadcast('profiles:changed', state);
  });

  profileManager.refresh();

  // Pick up profiles imported into OpenVPN Connect while the app was open.
  app.on('browser-window-focus', () => {
    profileManager.refreshIfStale();
  });

  vpnMonitor.start();
  wifiMonitor.start();

  app.on('before-quit', () => {
    vpnMonitor.stop();
    wifiMonitor.stop();
  });

  ipcMain.handle('app:get-info', () => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform
  }));

  ipcMain.handle('profiles:get', () => profileManager.getState());

  ipcMain.handle('profiles:refresh', () => profileManager.refresh());

  ipcMain.handle('profiles:select', (_, profileId) => profileManager.select(profileId));

  ipcMain.handle('vpn:get-status', () => vpnMonitor.refresh());

  ipcMain.handle('wifi:get-status', () => wifiMonitor.refresh());

  ipcMain.handle('wifi:name-network', (_, networkId, name) => {
    const network = networkRegistry.setName(networkId, name);
    wifiMonitor.reloadNames();
    return network;
  });

  ipcMain.handle('vpn:connect', async () => {
    const profile = profileManager.requireSelectedProfile();

    vpnMonitor.beginOperation('connect');

    try {
      const result = await openVPN.connect(profile.id);
      connectedProfileId = profile.id;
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
    const profileId = connectedProfileId || profileManager.requireSelectedProfile().id;

    vpnMonitor.beginOperation('disconnect');

    try {
      const result = await openVPN.disconnect(profileId);
      connectedProfileId = null;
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
