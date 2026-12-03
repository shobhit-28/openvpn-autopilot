
const { app, BrowserWindow } = require('electron');
const { createWindow } = require('./window');

if (process.env.NODE_ENV !== 'production') {
  require('electron-reload')(__dirname + '/../');
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});
