const { app } = require('electron');

// macOS registers the running app bundle. Under `npm start` that is the bare
// Electron.app, which would open an empty Electron window at login, so this
// only works in the installed app.
const supported = () => app.isPackaged;

function isEnabled() {
  return supported() && app.getLoginItemSettings().openAtLogin;
}

function setEnabled(enabled) {
  if (supported()) {
    app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
  }
}

/** Turns it on the first time the installed app runs; afterwards the user's choice stays. */
function enableOnFirstRun(settings) {
  if (supported() && !settings.get('app').loginItemSet) {
    setEnabled(true);
    settings.update('app', { loginItemSet: true });
  }
}

/** True when macOS started the app at login (it then starts in the menu bar only). */
function openedAtLogin() {
  return supported() && app.getLoginItemSettings().wasOpenedAtLogin;
}

module.exports = {
  supported,
  isEnabled,
  setEnabled,
  enableOnFirstRun,
  openedAtLogin
};
