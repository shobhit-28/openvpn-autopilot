
const path = require('path');
const { ipcMain, app, BrowserWindow } = require('electron');
const OpenVPNProvider = require('../providers/openvpn');
const VPNController = require('../core/controller');
const VPNMonitor = require('../services/vpn-monitor');
const WiFiMonitor = require('../services/wifi-monitor');
const NetworkRegistry = require('../services/network-registry');
const ProfileManager = require('../services/profile-manager');
const Automation = require('../services/automation');
const Settings = require('../services/settings');
const { configureLogger } = require('../utils/logger');

const userData = app.getPath('userData');
configureLogger(path.join(userData, 'logs'));
const settings = new Settings(path.join(userData, 'settings.json'));
const openVPN = new OpenVPNProvider({
  executablePath: settings.get('openvpn').executablePath
});
const profileManager = new ProfileManager({ provider: openVPN, settings });
const vpnMonitor = new VPNMonitor();
const networkRegistry = new NetworkRegistry(path.join(userData, 'networks.json'));
const wifiMonitor = new WiFiMonitor({ registry: networkRegistry });
const controller = new VPNController({
  provider: openVPN,
  monitor: vpnMonitor,
  profiles: profileManager
});
const automation = new Automation({
  controller,
  wifiMonitor,
  vpnMonitor,
  registry: networkRegistry,
  profiles: profileManager,
  settings
});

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

  networkRegistry.on('changed', (networks) => {
    // Names shown in the Wi-Fi card come from the registry.
    wifiMonitor.reloadNames();
    broadcast('networks:changed', networks);
  });

  automation.on('state-changed', (state) => {
    broadcast('automation:changed', state);
  });

  profileManager.refresh();

  // Pick up profiles imported into OpenVPN Connect while the app was open.
  app.on('browser-window-focus', () => {
    profileManager.refreshIfStale();
  });

  vpnMonitor.start();
  wifiMonitor.start();
  automation.start();

  app.on('before-quit', () => {
    vpnMonitor.stop();
    wifiMonitor.stop();
  });

  ipcMain.handle('app:get-info', () => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform
  }));

  // Profiles
  ipcMain.handle('profiles:get', () => profileManager.getState());
  ipcMain.handle('profiles:refresh', () => profileManager.refresh());
  ipcMain.handle('profiles:select', (_, profileId) => profileManager.select(profileId));

  // Status
  ipcMain.handle('vpn:get-status', () => vpnMonitor.refresh());
  ipcMain.handle('wifi:get-status', () => wifiMonitor.refresh());

  // Networks and rules
  ipcMain.handle('networks:list', () => networkRegistry.list());

  ipcMain.handle('wifi:name-network', (_, networkId, name) => {
    return networkRegistry.setName(networkId, name);
  });

  ipcMain.handle('networks:set-rule', (_, networkId, rule) => {
    const clean = {};

    if (rule && 'autoConnect' in rule) {
      clean.autoConnect = rule.autoConnect === true;
    }

    if (rule && 'profileId' in rule) {
      clean.profileId = rule.profileId || null;
    }

    return networkRegistry.setRule(networkId, clean);
  });

  ipcMain.handle('networks:forget', (_, networkId) => {
    networkRegistry.forget(networkId);
    return networkRegistry.list();
  });

  // Automation
  ipcMain.handle('automation:get', () => automation.getState());
  ipcMain.handle('automation:set-enabled', (_, enabled) => automation.setEnabled(enabled === true));
  ipcMain.handle('automation:resume', () => automation.resume());

  // Manual VPN control
  ipcMain.handle('vpn:connect', () => controller.connect({ origin: 'user' }));
  ipcMain.handle('vpn:disconnect', () => controller.disconnect({ origin: 'user' }));
}

module.exports = {
  registerIpcHandlers
};
