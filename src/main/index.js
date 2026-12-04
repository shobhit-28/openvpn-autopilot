
const { app } = require('electron');
const { createWindow, showWindow } = require('./window');
const { registerIpcHandlers } = require('./ipc');
const loginItem = require('./login-item');

if (process.env.NODE_ENV !== 'production') {
  require('electron-reload')(__dirname + '/../');
}

app.whenReady().then(() => {
  registerIpcHandlers();

  // Opened at login: stay in the menu bar until the user opens the window.
  const atLogin = loginItem.openedAtLogin();
  createWindow({ show: !atLogin });

  if (atLogin) {
    app.dock?.hide();
  }

  app.on('activate', showWindow);
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
