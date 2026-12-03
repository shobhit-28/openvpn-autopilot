
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('appApi', {
  getAppInfo: () => ipcRenderer.invoke('app:get-info'),
  getVPNProfile: () => ipcRenderer.invoke('vpn:get-profile'),
  connectVPN: () => ipcRenderer.invoke('vpn:connect'),
  disconnectVPN: () => ipcRenderer.invoke('vpn:disconnect')
});
