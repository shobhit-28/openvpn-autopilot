
const { app, BrowserWindow, ipcMain } = require('electron');
const { createWindow } = require('./window');

if (process.env.NODE_ENV !== 'production') {
  require('electron-reload')(__dirname + '/../');
}

ipcMain.handle('app:get-info', () => ({
  name: app.getName(),
  version: app.getVersion(),
  platform: process.platform
}));

app.whenReady().then(() => {
  console.log('IPC handlers registered');

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
