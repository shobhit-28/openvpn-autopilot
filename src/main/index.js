
const path = require('path');
const { app } = require('electron');

// The development copy keeps its own settings and data, apart from the installed
// app. This must run before anything reads the userData path (ipc.js does on load).
if (!app.isPackaged) {
  app.setPath('userData', path.join(app.getPath('appData'), 'openvpn-autopilot-dev'));
}

const { createWindow, showWindow } = require('./window');
const { registerIpcHandlers } = require('./ipc');
const loginItem = require('./login-item');

// One Autopilot at a time: two copies would fight over the VPN and the DNS port.
// A second launch quits at once and brings the running one to the front.
if (!app.requestSingleInstanceLock()) {
  app.exit(0);
}

app.on('second-instance', showWindow);

// Live reload in development only; electron-reload is not shipped in the app.
if (!app.isPackaged) {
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
