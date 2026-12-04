
const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_, state) => callback(state);

  ipcRenderer.on(channel, listener);

  return () => {
    ipcRenderer.removeListener(channel, listener);
  };
}

contextBridge.exposeInMainWorld('appApi', {
  getAppInfo: () => ipcRenderer.invoke('app:get-info'),

  // Profiles
  getProfiles: () => ipcRenderer.invoke('profiles:get'),
  refreshProfiles: () => ipcRenderer.invoke('profiles:refresh'),
  selectProfile: (profileId) => ipcRenderer.invoke('profiles:select', profileId),
  renameProfile: (profileId, name) => ipcRenderer.invoke('profiles:rename', profileId, name),

  // Status
  getProviderStatus: () => ipcRenderer.invoke('provider:get-status'),
  getVPNStatus: () => ipcRenderer.invoke('vpn:get-status'),
  getVPNTraffic: () => ipcRenderer.invoke('vpn:get-traffic'),
  getWiFiStatus: () => ipcRenderer.invoke('wifi:get-status'),

  // Manual VPN control
  connectVPN: () => ipcRenderer.invoke('vpn:connect'),
  disconnectVPN: () => ipcRenderer.invoke('vpn:disconnect'),

  // Networks and rules
  listNetworks: () => ipcRenderer.invoke('networks:list'),
  nameNetwork: (networkId, name) => ipcRenderer.invoke('wifi:name-network', networkId, name),
  setNetworkRule: (networkId, rule) => ipcRenderer.invoke('networks:set-rule', networkId, rule),
  forgetNetwork: (networkId) => ipcRenderer.invoke('networks:forget', networkId),

  // Automation
  getAutomation: () => ipcRenderer.invoke('automation:get'),
  setAutomationEnabled: (enabled) => ipcRenderer.invoke('automation:set-enabled', enabled),
  resumeAutomation: () => ipcRenderer.invoke('automation:resume'),

  // Excluded sites
  getExclusions: () => ipcRenderer.invoke('exclusions:get'),
  setExclusionsEnabled: (enabled) => ipcRenderer.invoke('exclusions:set-enabled', enabled),
  setExclusionPreset: (id, enabled) => ipcRenderer.invoke('exclusions:set-preset', id, enabled),
  addExclusion: (input) => ipcRenderer.invoke('exclusions:add', input),
  setExclusionCustom: (domain, enabled) => ipcRenderer.invoke('exclusions:set-custom', domain, enabled),
  removeExclusion: (domain) => ipcRenderer.invoke('exclusions:remove', domain),
  installExclusionHelper: () => ipcRenderer.invoke('exclusions:install'),
  uninstallExclusionHelper: () => ipcRenderer.invoke('exclusions:uninstall'),

  // Settings
  getPreferences: () => ipcRenderer.invoke('app:get-preferences'),
  setOpenAtLogin: (enabled) => ipcRenderer.invoke('app:set-open-at-login', enabled),
  showLogFile: () => ipcRenderer.invoke('app:show-log'),
  setTheme: (theme) => ipcRenderer.invoke('app:set-theme', theme),
  readLog: () => ipcRenderer.invoke('app:read-log'),
  resetApp: () => ipcRenderer.invoke('app:reset'),
  getOpenVPNSettings: () => ipcRenderer.invoke('openvpn:get-settings'),
  applyOpenVPNRecommended: () => ipcRenderer.invoke('openvpn:apply-recommended'),

  // Live updates
  onVPNStatusChanged: (callback) => subscribe('vpn:status-changed', callback),
  onWiFiStatusChanged: (callback) => subscribe('wifi:status-changed', callback),
  onProfilesChanged: (callback) => subscribe('profiles:changed', callback),
  onNetworksChanged: (callback) => subscribe('networks:changed', callback),
  onAutomationChanged: (callback) => subscribe('automation:changed', callback),
  onExclusionsChanged: (callback) => subscribe('exclusions:changed', callback)
});
