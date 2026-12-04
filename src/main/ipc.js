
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
const PrivilegedHelper = require('../services/privileged-helper');
const ExclusionManager = require('../services/exclusions');
const { configureLogger } = require('../utils/logger');
const { createTray } = require('./tray');
const { showWindow } = require('./window');
const loginItem = require('./login-item');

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
  profiles: profileManager,
  isNetworkUp: () => wifiMonitor.getState().status === 'connected',
  settings
});
const exclusions = new ExclusionManager({
  helper: new PrivilegedHelper(),
  wifiMonitor,
  directory: userData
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

  exclusions.on('state-changed', (state) => {
    broadcast('exclusions:changed', state);
  });

  profileManager.refresh();

  // Pick up profiles imported into OpenVPN Connect while the app was open.
  app.on('browser-window-focus', () => {
    profileManager.refreshIfStale();
  });

  vpnMonitor.start();
  wifiMonitor.start();
  automation.start();
  exclusions.start().catch((error) => console.error('[exclusions] start failed:', error.message));

  loginItem.enableOnFirstRun(settings);
  createTray({ controller, vpnMonitor, wifiMonitor, automation, exclusions, showWindow });

  app.on('before-quit', () => {
    vpnMonitor.stop();
    wifiMonitor.stop();
  });

  // Remove exclusion routes and resolver files before the app exits, so
  // excluded sites keep working (through the VPN) while Autopilot is closed.
  let cleanedUp = false;
  app.on('will-quit', (event) => {
    if (cleanedUp) {
      return;
    }

    event.preventDefault();
    cleanedUp = true;

    const timeout = new Promise((resolve) => setTimeout(resolve, 5000));
    Promise.race([exclusions.shutdown(), timeout])
      .catch(() => {})
      // Quit handlers already ran; app.quit() would be ignored here.
      .finally(() => app.exit(0));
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

  // Excluded sites
  ipcMain.handle('exclusions:get', () => exclusions.getState());
  ipcMain.handle('exclusions:set-enabled', (_, enabled) => exclusions.setEnabled(enabled === true));
  ipcMain.handle('exclusions:set-preset', (_, id, enabled) => exclusions.setPreset(String(id), enabled === true));
  ipcMain.handle('exclusions:add', (_, input) => exclusions.addCustom(String(input ?? '')));
  ipcMain.handle('exclusions:set-custom', (_, domain, enabled) => exclusions.setCustomEnabled(String(domain ?? ''), enabled === true));
  ipcMain.handle('exclusions:remove', (_, domain) => exclusions.removeCustom(String(domain ?? '')));
  ipcMain.handle('exclusions:install', () => exclusions.installHelper());
  ipcMain.handle('exclusions:uninstall', () => exclusions.uninstallHelper());

  // Manual VPN control
  ipcMain.handle('vpn:connect', () => controller.connect({ origin: 'user' }));
  ipcMain.handle('vpn:disconnect', () => controller.disconnect({ origin: 'user' }));
}

module.exports = {
  registerIpcHandlers
};
