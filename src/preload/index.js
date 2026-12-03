
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('appApi', {
  getAppInfo: () => ipcRenderer.invoke('app:get-info'),
  getVPNProfile: () => ipcRenderer.invoke('vpn:get-profile'),
  getVPNStatus: () => ipcRenderer.invoke('vpn:get-status'),
  connectVPN: () => ipcRenderer.invoke('vpn:connect'),
  disconnectVPN: () => ipcRenderer.invoke('vpn:disconnect'),
  onVPNStatusChanged: (callback) => {
    const listener = (_, state) => callback(state);

    ipcRenderer.on('vpn:status-changed', listener);

    return () => {
      ipcRenderer.removeListener('vpn:status-changed', listener);
    };
  }
});
