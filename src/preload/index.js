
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

  // Status
  getVPNStatus: () => ipcRenderer.invoke('vpn:get-status'),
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

  // Live updates
  onVPNStatusChanged: (callback) => subscribe('vpn:status-changed', callback),
  onWiFiStatusChanged: (callback) => subscribe('wifi:status-changed', callback),
  onProfilesChanged: (callback) => subscribe('profiles:changed', callback),
  onNetworksChanged: (callback) => subscribe('networks:changed', callback),
  onAutomationChanged: (callback) => subscribe('automation:changed', callback)
});
