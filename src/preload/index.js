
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
  getProfiles: () => ipcRenderer.invoke('profiles:get'),
  refreshProfiles: () => ipcRenderer.invoke('profiles:refresh'),
  selectProfile: (profileId) => ipcRenderer.invoke('profiles:select', profileId),
  getVPNStatus: () => ipcRenderer.invoke('vpn:get-status'),
  getWiFiStatus: () => ipcRenderer.invoke('wifi:get-status'),
  nameNetwork: (networkId, name) => ipcRenderer.invoke('wifi:name-network', networkId, name),
  connectVPN: () => ipcRenderer.invoke('vpn:connect'),
  disconnectVPN: () => ipcRenderer.invoke('vpn:disconnect'),
  onVPNStatusChanged: (callback) => {
    return subscribe('vpn:status-changed', callback);
  },
  onWiFiStatusChanged: (callback) => {
    return subscribe('wifi:status-changed', callback);
  },
  onProfilesChanged: (callback) => {
    return subscribe('profiles:changed', callback);
  }
});
