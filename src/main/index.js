
const { app, BrowserWindow } = require('electron');
const { createWindow } = require('./window');
const { registerIpcHandlers } = require('./ipc');

if (process.env.NODE_ENV !== 'production') {
  require('electron-reload')(__dirname + '/../');
}

app.whenReady().then(() => {
  registerIpcHandlers();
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
