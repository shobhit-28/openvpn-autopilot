const { BrowserWindow, app } = require('electron');
const path = require('path');

let mainWindow;
let quitting = false;

// Closing the window only hides it: Autopilot keeps working from the menu bar.
app.on('before-quit', () => {
  quitting = true;
});

function createWindow({ show = true } = {}) {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 900,
    minHeight: 650,
    show: false,
    backgroundColor: '#0b0d12',
    title: 'OpenVPN Autopilot',
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.loadFile(
    path.join(__dirname, '../renderer/index.html')
  );

  mainWindow.once('ready-to-show', () => {
    if (show) {
      mainWindow.show();
    }
  });

  mainWindow.on('close', (event) => {
    if (!quitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  // No Dock icon while only the menu-bar icon is showing.
  mainWindow.on('hide', () => app.dock?.hide());
  mainWindow.on('show', () => app.dock?.show());

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  return mainWindow;
}

/** Brings the window back, creating it again if needed. */
function showWindow() {
  if (!mainWindow) {
    createWindow();
    return;
  }

  mainWindow.show();
  mainWindow.focus();
}

module.exports = {
  createWindow,
  showWindow
};