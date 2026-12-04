const path = require('path');
const { Tray, Menu, nativeImage, nativeTheme, app, dialog } = require('electron');
const { createLogger } = require('../utils/logger');
const loginItem = require('./login-item');

const log = createLogger('tray');
const ICONS = path.join(__dirname, '..', '..', 'resources', 'tray');

const VPN_LABELS = {
  connected: 'VPN connected',
  connecting: 'VPN connecting...',
  disconnecting: 'VPN disconnecting...',
  disconnected: 'VPN disconnected'
};

let tray = null;

/**
 * Shield, Wi-Fi, globe and the lines joining them, all in one colour: green while
 * the VPN is connected, amber while automation is paused with the VPN off, red otherwise. Not a
 * template image, so the light or dark version is picked to match the menu bar.
 */
function icon(state) {
  const look = nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
  return nativeImage.createFromPath(path.join(ICONS, `tray-${state}-${look}.png`));
}

/**
 * Menu-bar icon and menu. Shows the VPN, automation and excluded-sites state
 * and offers the common actions, so the window can stay closed.
 */
function createTray({ controller, vpnMonitor, wifiMonitor, automation, exclusions, showWindow }) {
  if (tray) {
    return tray;
  }

  tray = new Tray(icon('off'));

  const run = (action) => async () => {
    try {
      await action();
    } catch (error) {
      log.error('Menu action failed', { error: error.message });
      dialog.showErrorBox('OpenVPN Autopilot', error.message);
    }
  };

  function update() {
    const vpn = vpnMonitor.getState().status;
    const wifi = wifiMonitor.getState();
    const auto = automation.getState();
    const excluded = exclusions.getState();

    const busy = vpn === 'connecting' || vpn === 'disconnecting';
    const network = wifi.status === 'connected'
      ? wifi.name || 'Unnamed network'
      : 'No Wi-Fi';

    let automationLabel = 'Automation on';
    let automationItem = { label: 'Turn off automation', click: run(() => automation.setEnabled(false)) };

    if (!auto.enabled) {
      automationLabel = 'Automation off';
      automationItem = { label: 'Turn on automation', click: run(() => automation.setEnabled(true)) };
    } else if (auto.paused) {
      automationLabel = 'Automation paused';
      automationItem = { label: 'Resume automation', click: run(() => automation.resume()) };
    }

    const sites = excluded.status === 'active'
      ? [
        ...excluded.presets.filter((preset) => preset.enabled).map((preset) => preset.name),
        ...excluded.custom.filter((domain) => !excluded.paused.includes(domain))
      ]
      : [];

    // Connected always shows green; amber only when paused with the VPN off.
    let iconState = 'off';
    if (vpn === 'connected') {
      iconState = 'on';
    } else if (auto.enabled && auto.paused) {
      iconState = 'paused';
    }
    tray.setImage(icon(iconState));
    tray.setToolTip(`OpenVPN Autopilot: ${VPN_LABELS[vpn] || 'VPN status unknown'}`);

    tray.setContextMenu(Menu.buildFromTemplate([
      { label: `${VPN_LABELS[vpn] || 'VPN status unknown'} · ${network}`, enabled: false },
      { label: automationLabel, enabled: false },
      { label: sites.length ? `Excluded: ${sites.join(', ')}` : 'No sites excluded', enabled: false },
      { type: 'separator' },
      vpn === 'connected'
        ? { label: 'Disconnect', enabled: !busy, click: run(() => controller.disconnect({ origin: 'user' })) }
        : { label: 'Connect', enabled: !busy, click: run(() => controller.connect({ origin: 'user' })) },
      automationItem,
      { type: 'separator' },
      {
        label: loginItem.supported() ? 'Open at login' : 'Open at login (installed app only)',
        type: 'checkbox',
        checked: loginItem.isEnabled(),
        enabled: loginItem.supported(),
        click: (item) => {
          loginItem.setEnabled(item.checked);
          update();
        }
      },
      { label: 'Open Autopilot...', click: showWindow },
      { label: 'Quit Autopilot', click: () => app.quit() }
    ]));
  }

  [vpnMonitor, wifiMonitor, automation, exclusions].forEach((source) => {
    source.on('state-changed', update);
  });
  nativeTheme.on('updated', update);

  update();
  return tray;
}

module.exports = {
  createTray
};
