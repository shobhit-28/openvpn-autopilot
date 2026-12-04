const { BrowserWindow, app } = require('electron');
const path = require('path');

let mainWindow;
let quitting = false;

// The Dock icon follows the app theme; the bundle's own icon is the Midnight one.
const THEME_ICONS = ['midnight', 'daylight', 'batman', 'deadpool', 'thor', 'ironman', 'spiderman', 'naruto', 'jjk', 'evangelion', 'demonslayer', 'onepiece', 'fallout', 'pacman', 'portal', 'zelda', 'halo'];
let dockTheme = 'midnight';

function dockIcon() {
  return path.join(__dirname, '../../resources/icons/themes', `${dockTheme}.png`);
}

/** Switches the Dock icon to the given theme's logo. */
function setDockTheme(theme) {
  if (!THEME_ICONS.includes(theme)) {
    return;
  }

  dockTheme = theme;

  if (app.dock?.isVisible()) {
    app.dock.setIcon(dockIcon());
  }
}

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
  mainWindow.on('show', () => {
    app.dock?.show().then(() => app.dock.setIcon(dockIcon()));
  });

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
  showWindow,
  setDockTheme
};