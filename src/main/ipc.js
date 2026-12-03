const { ipcMain, app } = require('electron');

function registerIpcHandlers() {
  ipcMain.handle('app:get-info', () => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform
  }));
}

module.exports = {
  registerIpcHandlers
};