
// Theme: saved in this window's storage; "system" follows macOS light/dark.
const THEMES = ['system', 'midnight', 'daylight', 'batman', 'deadpool', 'thor', 'ironman', 'spiderman', 'naruto', 'jjk', 'evangelion', 'demonslayer', 'onepiece', 'fallout', 'pacman', 'portal', 'zelda', 'halo'];
const darkScheme = window.matchMedia('(prefers-color-scheme: dark)');

function themeChoice() {
  const saved = localStorage.getItem('theme');
  return THEMES.includes(saved) ? saved : 'midnight';
}

function applyTheme() {
  const choice = themeChoice();
  document.documentElement.dataset.theme = choice === 'system'
    ? (darkScheme.matches ? 'midnight' : 'daylight')
    : choice;

  const theme = document.documentElement.dataset.theme;
  const art = THEME_ART[theme] || {};

  document.getElementById('theme-art').innerHTML = art.banner || '';
  document.getElementById('sidebar-art').innerHTML = art.sidebar || '';

  // The Dock icon is drawn in the theme's colours too.
  window.appApi.setTheme(theme);
}

applyTheme();
darkScheme.addEventListener('change', applyTheme);

// Theme animations stop while the window is hidden; Autopilot keeps running in the menu bar.
document.addEventListener('visibilitychange', () => {
  document.documentElement.classList.toggle('art-paused', document.hidden);
});

const elements = {
  appName: document.getElementById('app-name'),
  appVersion: document.getElementById('app-version'),
  profileName: document.getElementById('profile-name'),
  profileId: document.getElementById('profile-id'),
  profileHost: document.getElementById('profile-host'),
  profileStatus: document.getElementById('profile-status'),
  profileMessage: document.getElementById('profile-message'),
  profileSelect: document.getElementById('profile-select'),
  profileRefresh: document.getElementById('profile-refresh'),
  vpnStatus: document.getElementById('vpn-status'),
  vpnStatusBadge: document.getElementById('vpn-status-badge'),
  vpnMessage: document.getElementById('vpn-message'),
  connectButton: document.getElementById('connect-button'),
  disconnectButton: document.getElementById('disconnect-button'),
  feedback: document.getElementById('feedback'),
  currentWifi: document.getElementById('current-wifi') ||
    document.getElementById('wifi-name'),
  wifiStatus: document.getElementById('wifi-status'),
  wifiInterface: document.getElementById('wifi-interface'),
  wifiMessage: document.getElementById('wifi-message'),
  wifiRouter: document.getElementById('wifi-router'),
  networkNameForm: document.getElementById('network-name-form'),
  networkNameInput: document.getElementById('network-name-input'),
  networkNameSave: document.getElementById('network-name-save'),
  networkNameCancel: document.getElementById('network-name-cancel'),
  networkRenameButton: document.getElementById('network-rename-button'),
  automationStatus: document.getElementById('automation-status'),
  automationTitle: document.getElementById('automation-title'),
  automationMessage: document.getElementById('automation-message'),
  automationToggle: document.getElementById('automation-toggle'),
  automationResume: document.getElementById('automation-resume'),
  networkList: document.getElementById('network-list'),
  networksEmpty: document.getElementById('networks-empty'),
  exclusionsStatus: document.getElementById('exclusions-status'),
  exclusionsMessage: document.getElementById('exclusions-message'),
  exclusionsSetup: document.getElementById('exclusions-setup'),
  exclusionsToggleLabel: document.getElementById('exclusions-toggle-label'),
  exclusionsEnabled: document.getElementById('exclusions-enabled'),
  exclusionsBody: document.getElementById('exclusions-body'),
  presetList: document.getElementById('preset-list'),
  customDomainForm: document.getElementById('custom-domain-form'),
  customDomainInput: document.getElementById('custom-domain-input'),
  customDomainAdd: document.getElementById('custom-domain-add'),
  customDomainList: document.getElementById('custom-domain-list'),
  customDomainEmpty: document.getElementById('custom-domain-empty'),
  exclusionsUninstall: document.getElementById('exclusions-uninstall'),
  mainContent: document.getElementById('main-content'),
  welcomeTitle: document.getElementById('welcome-title'),
  welcomeText: document.getElementById('welcome-text'),
  welcomeSymbol: document.getElementById('welcome-symbol'),
  dashboardPage: document.querySelector('.page[data-page="dashboard"]'),
  vpnTraffic: document.getElementById('vpn-traffic'),
  trafficPeak: document.getElementById('traffic-peak'),
  trafficDown: document.getElementById('traffic-down'),
  trafficUp: document.getElementById('traffic-up'),
  trafficDownLine: document.getElementById('traffic-down-line'),
  trafficUpLine: document.getElementById('traffic-up-line'),
  topbar: document.querySelector('.topbar'),
  pageEyebrow: document.getElementById('page-eyebrow'),
  pageTitle: document.getElementById('page-title'),
  dashboardProfile: document.getElementById('dashboard-profile'),
  systemStatus: document.getElementById('system-status'),
  systemStatusText: document.getElementById('system-status-text'),
  providerFooter: document.getElementById('provider-footer'),
  providerName: document.getElementById('provider-name'),
  providerStatus: document.getElementById('provider-status'),
  dashboardNetworks: document.getElementById('dashboard-networks'),
  profileList: document.getElementById('profile-list'),
  profilesEmpty: document.getElementById('profiles-empty'),
  dashboardExclusionsStatus: document.getElementById('dashboard-exclusions-status'),
  dashboardExclusionsTitle: document.getElementById('dashboard-exclusions-title'),
  dashboardExclusionsMessage: document.getElementById('dashboard-exclusions-message'),
  helperState: document.getElementById('helper-state'),
  helperReinstall: document.getElementById('helper-reinstall'),
  openAtLogin: document.getElementById('open-at-login'),
  openAtLoginNote: document.getElementById('open-at-login-note'),
  ovpnConnectOnLaunch: document.getElementById('ovpn-connect-on-launch'),
  ovpnDisconnectConfirmation: document.getElementById('ovpn-disconnect-confirmation'),
  ovpnApply: document.getElementById('ovpn-apply'),
  showLog: document.getElementById('show-log'),
  viewLog: document.getElementById('view-log'),
  logViewer: document.getElementById('log-viewer'),
  logSummary: document.getElementById('log-summary'),
  logRefresh: document.getElementById('log-refresh'),
  logList: document.getElementById('log-list'),
  resetApp: document.getElementById('reset-app')
};

// ---------------------------------------------------------------------------
// Pages
// ---------------------------------------------------------------------------

const PAGES = {
  dashboard: ['WORKSPACE / OVERVIEW', 'Dashboard'],
  networks: ['WORKSPACE / AUTOMATION', 'Wi-Fi Rules'],
  exclusions: ['WORKSPACE / SPLIT TUNNELLING', 'Excluded Sites'],
  profiles: ['WORKSPACE / OPENVPN CONNECT', 'VPN Profiles'],
  settings: ['APP / PREFERENCES', 'Settings']
};

function showPage(name) {
  if (!PAGES[name]) {
    return;
  }

  document.querySelectorAll('.page').forEach((page) => {
    page.hidden = page.dataset.page !== name;
  });

  document.querySelectorAll('.nav-item').forEach((item) => {
    item.classList.toggle('active', item.dataset.goto === name);
  });

  setText(elements.pageEyebrow, PAGES[name][0]);
  setText(elements.pageTitle, PAGES[name][1]);

  // A message from another page would be out of context here.
  if (elements.feedback) {
    elements.feedback.hidden = true;
  }

  elements.mainContent?.scrollTo(0, 0);

  if (name === 'settings') {
    loadSettingsPage();
  }

  updateTrafficGraph();
}

const exclusionLabels = {
  checking: 'Checking',
  'setup-required': 'Setup needed',
  off: 'Off',
  error: 'Error',
  active: 'Active'
};

const automationLabels = {
  active: 'Active',
  working: 'Working',
  paused: 'Paused',
  off: 'Off'
};

const wifiStatusLabels = {
  connected: 'Connected',
  disconnected: 'Disconnected',
  unavailable: 'Unavailable',
  unknown: 'Unknown'
};

// The network currently shown, and whether the user is renaming it.
let currentWiFiState = null;
let currentVPNStatus = null;
let providerState = null;
let renamingNetworkId = null;

const statusLabels = {
  connected: 'Connected',
  disconnected: 'Disconnected',
  connecting: 'Connecting',
  disconnecting: 'Disconnecting',
  unknown: 'Awaiting verification'
};

let unsubscribeFromVPN = null;
let unsubscribeFromWiFi = null;
let unsubscribeFromProfiles = null;
let unsubscribeFromNetworks = null;
let unsubscribeFromAutomation = null;
let unsubscribeFromExclusions = null;
let operationInProgress = false;

// Saved networks and automation state from the main process.
let networks = [];
let automationState = null;
let lastAutomationActionAt = null;

// Latest profile state from the main process.
let profileState = null;

let feedbackTimer = null;

// Messages go away by themselves; problems stay longer so they can be read.
function showFeedback(message, type = 'info') {
  if (!elements.feedback) {
    return;
  }

  elements.feedback.textContent = message;
  elements.feedback.dataset.type = type;
  elements.feedback.hidden = false;

  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => {
    elements.feedback.hidden = true;
  }, type === 'error' || type === 'warning' ? 10000 : 4000);
}

function hasUsableProfile() {
  return Boolean(profileState?.selected || (profileState?.loading && profileState?.selectedId));
}

function updateButtons(status = elements.vpnStatusBadge?.dataset.status || 'unknown') {
  const busy = operationInProgress ||
    status === 'connecting' ||
    status === 'disconnecting';

  if (elements.connectButton) {
    elements.connectButton.disabled = busy || status === 'connected' || !hasUsableProfile();
  }

  if (elements.disconnectButton) {
    elements.disconnectButton.disabled = busy || status === 'disconnected';
  }
}

function updateVPNStatus(state) {
  if (!state) {
    return;
  }

  const status = state.status || 'unknown';
  const label = statusLabels[status] || statusLabels.unknown;
  const activeInterfaces = state.network?.activeInterfaces || [];

  if (elements.vpnStatus) {
    elements.vpnStatus.textContent = label;
  }

  if (elements.vpnStatusBadge) {
    elements.vpnStatusBadge.textContent = label;
    elements.vpnStatusBadge.dataset.status = status;
  }

  if (elements.vpnMessage) {
    const interfaceMessage = activeInterfaces.length
      ? ` Active tunnel interfaces: ${activeInterfaces.join(', ')}.`
      : '';

    elements.vpnMessage.textContent = `${state.message || ''}${interfaceMessage}`;
  }

  updateButtons(status);
  currentVPNStatus = status;
  updateSystemStatus();
}

// ---------------------------------------------------------------------------
// Status chip (top right) and provider (sidebar footer)
// ---------------------------------------------------------------------------

/** One line for "what is happening right now", most important first. */
function updateSystemStatus() {
  const wifi = currentWiFiState;
  let network = 'Checking Wi-Fi...';

  if (wifi?.status === 'connected') {
    network = wifi.name || 'New network';
  } else if (wifi?.status === 'disconnected' || wifi?.status === 'unavailable') {
    network = 'No Wi-Fi';
  }

  let state = '';
  let text = 'Checking...';

  if (providerState && !providerState.available) {
    state = 'danger';
    text = `${providerState.name} not found`;
  } else if (automationState?.status === 'paused') {
    state = 'warn';
    text = 'Automation paused';
  } else if (currentVPNStatus === 'connecting' || currentVPNStatus === 'disconnecting') {
    text = currentVPNStatus === 'connecting' ? 'VPN connecting...' : 'VPN disconnecting...';
  } else if (currentVPNStatus === 'connected') {
    state = 'ok';
    text = `VPN on · ${network}`;
  } else if (currentVPNStatus === 'disconnected') {
    text = `VPN off · ${network}`;
  }

  setText(elements.systemStatusText, text);

  if (elements.systemStatus) {
    elements.systemStatus.dataset.state = state;
  }

  updateWelcome(network);
  updateTrafficGraph();
}

// VPN speed graph in the dashboard banner: one sample a second, last minute shown.
const TRAFFIC_POINTS = 60;
const traffic = { timer: null, last: null, down: [], up: [] };

function formatRate(bytesPerSecond) {
  if (bytesPerSecond < 1024) {
    return `${Math.round(bytesPerSecond)} B/s`;
  }

  if (bytesPerSecond < 1024 * 1024) {
    return `${(bytesPerSecond / 1024).toFixed(1)} KB/s`;
  }

  return `${(bytesPerSecond / 1024 / 1024).toFixed(1)} MB/s`;
}

/** Runs only while the VPN is on and the dashboard is on screen; otherwise shows the Wi-Fi icon. */
function updateTrafficGraph() {
  if (!elements.vpnTraffic) {
    return;
  }

  const run = currentVPNStatus === 'connected' && !elements.dashboardPage.hidden && !document.hidden;

  elements.vpnTraffic.hidden = currentVPNStatus !== 'connected';
  elements.welcomeSymbol.toggleAttribute('hidden', currentVPNStatus === 'connected'); // an <svg>: no .hidden property

  if (run && !traffic.timer) {
    traffic.timer = setInterval(sampleTraffic, 1000);
    sampleTraffic();
  } else if (!run && traffic.timer) {
    clearInterval(traffic.timer);
    Object.assign(traffic, { timer: null, last: null, down: [], up: [] });
    renderTraffic();
  }
}

async function sampleTraffic() {
  let sample = null;

  try {
    sample = await window.appApi.getVPNTraffic();
  } catch {
    return;
  }

  if (!sample || !traffic.timer) {
    return;
  }

  const last = traffic.last;
  traffic.last = sample;

  if (!last) {
    return;
  }

  const seconds = (sample.at - last.at) / 1000;

  // A reconnect resets the counters; count that second as no traffic.
  traffic.down.push(Math.max(0, (sample.received - last.received) / seconds));
  traffic.up.push(Math.max(0, (sample.sent - last.sent) / seconds));
  traffic.down = traffic.down.slice(-TRAFFIC_POINTS);
  traffic.up = traffic.up.slice(-TRAFFIC_POINTS);
  renderTraffic();
}

function renderTraffic() {
  const peak = Math.max(1024, ...traffic.down, ...traffic.up);
  const step = 240 / (TRAFFIC_POINTS - 1);
  // Newest sample at the right edge; the line grows leftwards over the first minute.
  const points = (values) => values
    .map((value, index) => {
      const x = 240 - (values.length - 1 - index) * step;
      const y = 63 - (value / peak) * 62; // top line (y=1) is the peak
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  elements.trafficDownLine.setAttribute('points', points(traffic.down));
  elements.trafficUpLine.setAttribute('points', points(traffic.up));
  setText(elements.trafficPeak, traffic.down.length ? formatRate(peak) : '');
  setText(elements.trafficDown, traffic.down.length ? formatRate(traffic.down.at(-1)) : 'Measuring...');
  setText(elements.trafficUp, traffic.up.length ? formatRate(traffic.up.at(-1)) : 'Measuring...');
}

/** Dashboard banner: what is happening now, and what Autopilot will do about it. */
function updateWelcome(network) {
  if (!elements.welcomeTitle) {
    return;
  }

  const wifi = currentWiFiState;
  const rule = automationState?.network;
  const noWiFi = wifi?.status === 'disconnected' || wifi?.status === 'unavailable';
  let title = ['Checking', '...'];
  let text = "Autopilot turns the VPN on and off for you, based on the Wi-Fi network you're on.";

  // "VPN on at Office." / "VPN off, no Wi-Fi."
  let place = ', checking Wi-Fi...';

  if (wifi?.status === 'connected') {
    place = wifi.name ? ` at ${network}.` : ' on a new network.';
  } else if (noWiFi) {
    place = ', no Wi-Fi.';
  }

  if (currentVPNStatus === 'connected' || currentVPNStatus === 'disconnected') {
    title = [currentVPNStatus === 'connected' ? 'VPN on' : 'VPN off', place];
  } else if (currentVPNStatus === 'connecting' || currentVPNStatus === 'disconnecting') {
    title = [currentVPNStatus === 'connecting' ? 'VPN connecting' : 'VPN disconnecting', '...'];
  }

  if (providerState && !providerState.available) {
    title = [`${providerState.name} `, "isn't installed."];
    text = 'Autopilot controls the VPN through it. Install it from openvpn.net, then come back here.';
  } else if (automationState?.status === 'off') {
    text = 'Automation is off, so the VPN only changes when you click Connect or Disconnect.';
  } else if (automationState?.status === 'paused') {
    text = 'You changed the VPN yourself, so Autopilot leaves it alone until you change networks or click Resume.';
  } else if (noWiFi) {
    text = 'Autopilot acts again when you join a Wi-Fi network.';
  } else if (rule?.autoConnect) {
    text = ''; // The headline already says it: VPN on at this network.
  } else if (rule) {
    text = `${rule.name} is set to stay off the VPN, so Autopilot keeps it off here.`;
  } else if (wifi?.networkId) {
    text = "This network isn't saved, so Autopilot keeps the VPN off here. Save it in Wi-Fi Rules to change that.";
  }

  elements.welcomeTitle.replaceChildren(title[0], createElement('span', '', title[1]));
  setText(elements.welcomeText, text);
  elements.welcomeText.hidden = !text;
}

function updateProvider(state) {
  providerState = state;

  setText(elements.providerName, state.name);
  setText(elements.providerStatus, state.available
    ? 'Installed. Autopilot controls the VPN through it.'
    : 'Not installed. Get it from openvpn.net.');

  if (elements.providerFooter) {
    elements.providerFooter.dataset.state = state.available ? 'ok' : 'danger';
  }

  updateSystemStatus();
}

async function loadProvider() {
  updateProvider(await window.appApi.getProviderStatus());
}

function updateWiFiStatus(state) {
  if (!state) {
    return;
  }

  currentWiFiState = state;

  const status = state.status || 'unknown';
  let name;

  if (status === 'connected') {
    name = state.name || (state.networkId ? 'New network' : 'Identifying network...');
  } else if (status === 'disconnected') {
    name = 'Not connected';
  } else if (status === 'unavailable') {
    name = 'Wi-Fi unavailable';
  } else {
    name = 'Checking network';
  }

  if (elements.currentWifi) {
    elements.currentWifi.textContent = name;
  }

  if (elements.wifiMessage) {
    elements.wifiMessage.textContent = state.message || '';
  }

  if (elements.wifiInterface) {
    elements.wifiInterface.textContent = state.interface || 'Unavailable';
  }

  if (elements.wifiRouter) {
    elements.wifiRouter.textContent = state.routerMAC
      ? `${state.routerIP} (${state.routerMAC})`
      : state.routerIP || 'Not connected';
  }

  if (elements.wifiStatus) {
    elements.wifiStatus.textContent = wifiStatusLabels[status] || wifiStatusLabels.unknown;
    elements.wifiStatus.dataset.status = status;
  }


  renderNetworks();
  updateSystemStatus();

  // Leaving the network being renamed cancels the rename.
  if (renamingNetworkId && renamingNetworkId !== state.networkId) {
    renamingNetworkId = null;
  }

  updateNetworkNameControls();
}

function updateNetworkNameControls() {
  const state = currentWiFiState;
  const canName = Boolean(state?.status === 'connected' && state.networkId);
  const isNew = canName && !state.known;
  const isRenaming = canName && renamingNetworkId === state.networkId;
  const showForm = isNew || isRenaming;

  if (elements.networkNameForm) {
    const wasHidden = elements.networkNameForm.hidden;
    elements.networkNameForm.hidden = !showForm;

    // Prefill when the form appears, but never overwrite what the user is typing.
    if (showForm && wasHidden && elements.networkNameInput) {
      elements.networkNameInput.value = isRenaming ? state.name || '' : '';
    }
  }

  if (elements.networkNameCancel) {
    elements.networkNameCancel.hidden = !isRenaming;
  }

  if (elements.networkRenameButton) {
    elements.networkRenameButton.hidden = !(canName && state.known && !isRenaming);
  }
}

async function saveNetworkName(event) {
  event.preventDefault();

  const networkId = currentWiFiState?.networkId;
  const name = elements.networkNameInput?.value || '';

  if (!networkId) {
    return;
  }

  if (elements.networkNameSave) {
    elements.networkNameSave.disabled = true;
  }

  try {
    const network = await window.appApi.nameNetwork(networkId, name);
    renamingNetworkId = null;
    showFeedback(`Saved this network as "${network.name}".`, 'success');
  } catch (error) {
    showFeedback(cleanIpcError(error) || 'Unable to save the network name.', 'error');
  } finally {
    if (elements.networkNameSave) {
      elements.networkNameSave.disabled = false;
    }

    updateNetworkNameControls();
  }
}

function startRenamingNetwork() {
  renamingNetworkId = currentWiFiState?.networkId || null;
  updateNetworkNameControls();
  elements.networkNameInput?.focus();
  elements.networkNameInput?.select();
}

function cancelRenamingNetwork() {
  renamingNetworkId = null;
  updateNetworkNameControls();
}

// Electron prefixes errors thrown in the main process with
// "Error invoking remote method '...': Error: ". Show only the message.
function cleanIpcError(error) {
  return (error?.message || '').replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '');
}

async function loadAppInfo() {
  const info = await window.appApi.getAppInfo();

  if (elements.appName) {
    elements.appName.textContent = info.name;
  }

  if (elements.appVersion) {
    elements.appVersion.textContent = `v${info.version}`;
  }
}

function setText(element, text) {
  if (element) {
    element.textContent = text;
  }
}

function updateProfiles(state) {
  if (!state) {
    return;
  }

  profileState = state;

  const { profiles, selected, missing, loading, error } = state;
  let title;
  let message;
  let badge;

  if (error) {
    title = 'Profiles unavailable';
    message = error;
    badge = 'Error';
  } else if (loading && !profiles.length) {
    title = 'Loading profiles...';
    message = 'Reading profiles from OpenVPN Connect.';
    badge = 'Loading';
  } else if (!profiles.length) {
    title = 'No profiles found';
    message = 'Import a profile in OpenVPN Connect, then click Refresh.';
    badge = 'None';
  } else if (missing) {
    title = 'Profile removed';
    message = 'The saved profile no longer exists in OpenVPN Connect. Choose another one.';
    badge = 'Choose';
  } else if (!selected) {
    title = 'Choose a profile';
    message = 'Pick which OpenVPN Connect profile Autopilot should use.';
    badge = 'Choose';
  } else {
    title = selected.name;
    message = `Autopilot connects with this profile. ${profiles.length} profile${profiles.length === 1 ? '' : 's'} available in OpenVPN Connect.`;
    badge = 'Selected';
  }

  setText(elements.profileName, title);
  setText(elements.profileMessage, message);
  setText(elements.profileStatus, badge);
  setText(elements.profileHost, selected?.host || '-');
  setText(elements.profileId, selected?.id || '-');

  if (elements.profileStatus) {
    elements.profileStatus.dataset.status = selected ? 'selected' : error ? 'error' : 'pending';
  }

  setText(elements.dashboardProfile, selected?.name || 'Choose a profile');

  renderProfileOptions(state);
  renderProfileList();
  renderNetworks();

  if (elements.profileRefresh) {
    elements.profileRefresh.disabled = loading;
    elements.profileRefresh.textContent = loading ? 'Loading...' : 'Refresh';
  }

  updateButtons();
}

function renderProfileOptions({ profiles, selected }) {
  const select = elements.profileSelect;

  if (!select) {
    return;
  }

  select.replaceChildren();

  if (!selected) {
    const placeholder = new Option(
      profiles.length ? 'Choose a profile...' : 'No profiles',
      ''
    );
    placeholder.disabled = true;
    placeholder.selected = true;
    select.add(placeholder);
  }

  for (const profile of profiles) {
    const label = profile.host && profile.host !== profile.name
      ? `${profile.name} (${profile.host})`
      : profile.name;

    select.add(new Option(label, profile.id, false, profile.id === selected?.id));
  }

  select.disabled = !profiles.length || operationInProgress;
}

async function selectProfile() {
  const profileId = elements.profileSelect?.value;

  if (!profileId || profileId === profileState?.selected?.id) {
    return;
  }

  try {
    const state = await window.appApi.selectProfile(profileId);
    updateProfiles(state);
  } catch (error) {
    showFeedback(cleanIpcError(error) || 'Unable to select the profile.', 'error');
    updateProfiles(profileState);
  }
}

// The profile being renamed on the VPN Profiles page.
let renamingProfileId = null;

function renderProfileList() {
  if (!elements.profileList || !profileState) {
    return;
  }

  // Keep what the user is typing if the list is redrawn meanwhile.
  const typing = elements.profileList.querySelector('input')?.value;
  const { profiles, selected, loading } = profileState;

  elements.profileList.replaceChildren(...profiles.map((profile) => {
    const row = createElement('li', 'network-row profile-row');
    const renamed = profile.name !== profile.originalName;

    const identity = createElement('div', 'network-identity');
    const details = [renamed ? `In OpenVPN Connect: ${profile.originalName}` : null, profile.host]
      .filter(Boolean)
      .join(' · ');
    identity.append(createElement('strong', '', profile.name), createElement('span', '', details));

    let status;

    if (profile.id === selected?.id) {
      status = createElement('span', 'default-tag', 'DEFAULT');
    } else {
      status = createElement('button', 'link-button', 'Use as default');
      status.type = 'button';
      status.addEventListener('click', () => useProfile(profile.id));
    }

    const actions = createElement('div', 'row-actions');
    const rename = createElement('button', 'link-button', 'Rename');
    rename.type = 'button';
    rename.addEventListener('click', () => {
      renamingProfileId = profile.id;
      renderProfileList();
      elements.profileList.querySelector('input')?.select();
    });
    actions.append(rename);

    if (renamed) {
      const reset = createElement('button', 'link-button', 'Reset name');
      reset.type = 'button';
      reset.addEventListener('click', () => renameProfile(profile.id, ''));
      actions.append(reset);
    }

    row.append(identity, status, actions);

    if (renamingProfileId === profile.id) {
      row.append(buildNameForm({
        value: profile.name,
        typing,
        placeholder: profile.originalName,
        label: `New name for ${profile.name}`,
        onSave: (name) => renameProfile(profile.id, name),
        onCancel: () => {
          renamingProfileId = null;
          renderProfileList();
        }
      }));
    }

    return row;
  }));

  if (elements.profilesEmpty) {
    elements.profilesEmpty.hidden = loading || profiles.length > 0;
  }
}

async function renameProfile(profileId, name) {
  try {
    const state = await window.appApi.renameProfile(profileId, name);
    renamingProfileId = null;
    updateProfiles(state);
  } catch (error) {
    showFeedback(cleanIpcError(error) || 'Unable to rename the profile.', 'error');
  }
}

async function useProfile(profileId) {
  try {
    updateProfiles(await window.appApi.selectProfile(profileId));
  } catch (error) {
    showFeedback(cleanIpcError(error) || 'Unable to select the profile.', 'error');
  }
}

async function refreshProfiles() {
  try {
    updateProfiles(await window.appApi.refreshProfiles());
  } catch (error) {
    showFeedback(cleanIpcError(error) || 'Unable to refresh profiles.', 'error');
  }
}

async function loadProfiles() {
  updateProfiles(await window.appApi.getProfiles());
}

// ---------------------------------------------------------------------------
// Automation
// ---------------------------------------------------------------------------

function updateAutomation(state) {
  if (!state) {
    return;
  }

  const isFirstUpdate = automationState === null;
  automationState = state;
  updateSystemStatus();

  const label = automationLabels[state.status] || 'Unknown';
  let title = label;

  if (state.status === 'active') {
    title = state.network?.autoConnect
      ? `Auto-connect on ${state.network.name}`
      : 'Watching networks';
  } else if (state.status === 'working') {
    title = 'Changing VPN...';
  }

  setText(elements.automationStatus, label);
  setText(elements.automationTitle, title);
  setText(elements.automationMessage, state.message || '');

  if (elements.automationStatus) {
    elements.automationStatus.dataset.status = state.status;
  }

  if (elements.automationToggle) {
    elements.automationToggle.textContent = state.enabled ? 'Turn off' : 'Turn on';
  }

  if (elements.automationResume) {
    elements.automationResume.hidden = state.status !== 'paused';
  }

  const last = state.lastAction;

  // Surface each new automatic action once (not ones from before the window opened).
  if (last && last.at !== lastAutomationActionAt) {
    lastAutomationActionAt = last.at;

    if (!isFirstUpdate && !last.ok) {
      showFeedback(last.message, 'error');
    }
  }
}

async function toggleAutomation() {
  if (!automationState || !elements.automationToggle) {
    return;
  }

  elements.automationToggle.disabled = true;

  try {
    updateAutomation(await window.appApi.setAutomationEnabled(!automationState.enabled));
  } catch (error) {
    showFeedback(cleanIpcError(error) || 'Unable to change automation.', 'error');
  } finally {
    elements.automationToggle.disabled = false;
  }
}

async function resumeAutomation() {
  try {
    updateAutomation(await window.appApi.resumeAutomation());
  } catch (error) {
    showFeedback(cleanIpcError(error) || 'Unable to resume automation.', 'error');
  }
}

// ---------------------------------------------------------------------------
// Wi-Fi rules
// ---------------------------------------------------------------------------

function createElement(tag, className, text) {
  const element = document.createElement(tag);

  if (className) {
    element.className = className;
  }

  if (text !== undefined) {
    element.textContent = text;
  }

  return element;
}

/**
 * An inline "name" form (input, Save, optional Cancel) for list rows.
 * `typing` keeps what the user typed when the list is redrawn meanwhile.
 */
function buildNameForm({ value, typing, placeholder, label, onSave, onCancel }) {
  const form = createElement('form', 'network-name-form');
  const input = createElement('input', 'text-input');
  const save = createElement('button', 'action-button connect-button', 'Save');

  input.type = 'text';
  input.maxLength = 50;
  input.value = typing ?? value;
  input.placeholder = placeholder;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.setAttribute('aria-label', label);
  save.type = 'submit';

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    onSave(input.value);
  });

  form.append(input, save);

  if (onCancel) {
    const cancel = createElement('button', 'action-button secondary-button', 'Cancel');
    cancel.type = 'button';
    cancel.addEventListener('click', onCancel);
    form.append(cancel);
  }

  return form;
}

// The saved network being renamed on the Wi-Fi Rules page.
let renamingRowId = null;

function buildProfileSelect(network) {
  const select = createElement('select', 'text-input select-input');
  const profiles = profileState?.profiles || [];
  const defaultName = profileState?.selected?.name;

  select.setAttribute('aria-label', `VPN profile for ${network.name}`);
  select.add(new Option(defaultName ? `Default (${defaultName})` : 'Default profile', ''));

  for (const profile of profiles) {
    select.add(new Option(profile.name, profile.id));
  }

  if (network.profileId && !profiles.some((profile) => profile.id === network.profileId)) {
    select.add(new Option('Removed profile (uses default)', network.profileId));
  }

  select.value = network.profileId || '';
  select.disabled = !network.autoConnect;

  select.addEventListener('change', () => {
    updateNetworkRule(network.id, { profileId: select.value || null });
  });

  return select;
}

function buildNetworkRow(network, typing) {
  const row = createElement('li', 'network-row');
  const isCurrent = network.id === currentWiFiState?.networkId;

  const identity = createElement('div', 'network-identity');
  const name = createElement('strong', '', network.name);

  if (isCurrent) {
    name.append(createElement('span', 'current-tag', 'CURRENT'));
  }

  identity.append(name, createElement('span', '', `Router ${network.id.replace(/^router:/, '')}`));

  const toggle = createElement('label', 'toggle');
  const checkbox = createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = network.autoConnect;
  checkbox.setAttribute('aria-label', `Auto-connect VPN on ${network.name}`);
  checkbox.addEventListener('change', () => {
    updateNetworkRule(network.id, { autoConnect: checkbox.checked });
  });
  toggle.append(checkbox, createElement('span', 'toggle-track'), createElement('span', '', 'Auto-connect'));

  const actions = createElement('div', 'row-actions');
  const rename = createElement('button', 'link-button', 'Rename');
  rename.type = 'button';
  rename.addEventListener('click', () => {
    renamingRowId = network.id;
    renderNetworks();
    elements.networkList.querySelector('input[type="text"]')?.select();
  });

  const forget = createElement('button', 'link-button danger-link', 'Forget');
  forget.type = 'button';
  forget.addEventListener('click', () => forgetNetwork(network));

  actions.append(rename, forget);
  row.append(identity, toggle, buildProfileSelect(network), actions);

  if (renamingRowId === network.id) {
    row.append(buildNameForm({
      value: network.name,
      typing,
      placeholder: network.name,
      label: `New name for ${network.name}`,
      onSave: (name) => renameNetwork(network.id, name),
      onCancel: () => {
        renamingRowId = null;
        renderNetworks();
      }
    }));
  }

  return row;
}

/** The network you are on, before it has a name: naming it saves it. */
function buildNewNetworkRow(state, typing) {
  const row = createElement('li', 'network-row');
  const identity = createElement('div', 'network-identity');
  const name = createElement('strong', '', 'New network');

  name.append(createElement('span', 'current-tag', 'CURRENT'));
  identity.append(name, createElement('span', '', `Router ${state.networkId.replace(/^router:/, '')}`));

  row.append(identity, buildNameForm({
    value: '',
    typing,
    placeholder: 'Name this network, e.g. Office',
    label: 'Name for this network',
    onSave: (value) => renameNetwork(state.networkId, value)
  }));

  return row;
}

async function renameNetwork(networkId, name) {
  try {
    const network = await window.appApi.nameNetwork(networkId, name);
    renamingRowId = null;
    showFeedback(`Saved as "${network.name}".`, 'success');
    renderNetworks();
  } catch (error) {
    showFeedback(cleanIpcError(error) || 'Unable to save the network name.', 'error');
  }
}

function renderNetworks() {
  if (!elements.networkList) {
    return;
  }

  // Keep what the user is typing if the list is redrawn meanwhile.
  const typing = elements.networkList.querySelector('input[type="text"]')?.value;
  const current = currentWiFiState;
  const unsaved = current?.status === 'connected' && current.networkId && !current.known;

  if (renamingRowId && !networks.some((network) => network.id === renamingRowId)) {
    renamingRowId = null;
  }

  const rows = networks.map((network) => buildNetworkRow(network, renamingRowId === network.id ? typing : undefined));

  if (unsaved) {
    rows.unshift(buildNewNetworkRow(current, renamingRowId ? undefined : typing));
  }

  const hadFocus = elements.networkList.contains(document.activeElement);
  elements.networkList.replaceChildren(...rows);

  if (hadFocus) {
    elements.networkList.querySelector('input[type="text"]')?.focus();
  }

  if (elements.networksEmpty) {
    elements.networksEmpty.hidden = rows.length > 0;
  }
}

function updateNetworks(list) {
  networks = Array.isArray(list) ? list : [];
  setText(elements.dashboardNetworks, networks.length
    ? `Manage ${networks.length} ${networks.length === 1 ? 'network' : 'networks'}`
    : 'Add a network');
  renderNetworks();
}

async function updateNetworkRule(networkId, rule) {
  try {
    await window.appApi.setNetworkRule(networkId, rule);
  } catch (error) {
    showFeedback(cleanIpcError(error) || 'Unable to update the rule.', 'error');
    renderNetworks();
  }
}

async function forgetNetwork(network) {
  if (!window.confirm(`Forget "${network.name}"? Its name and rule will be removed.`)) {
    return;
  }

  try {
    updateNetworks(await window.appApi.forgetNetwork(network.id));
  } catch (error) {
    showFeedback(cleanIpcError(error) || 'Unable to forget the network.', 'error');
  }
}

// ---------------------------------------------------------------------------
// Excluded sites
// ---------------------------------------------------------------------------

function updateExclusions(state) {
  if (!state) {
    return;
  }

  const installed = state.helper === 'installed';

  setText(elements.exclusionsStatus, exclusionLabels[state.status] || state.status);
  setText(elements.exclusionsMessage, state.message);

  if (elements.exclusionsStatus) {
    elements.exclusionsStatus.dataset.status = state.status === 'active'
      ? 'active'
      : state.status === 'setup-required' || state.status === 'error' ? 'paused' : '';
  }

  if (elements.exclusionsSetup) {
    elements.exclusionsSetup.hidden = installed;
    elements.exclusionsSetup.textContent = state.helper === 'outdated' ? 'Update' : 'Set up';
  }

  if (elements.exclusionsToggleLabel) {
    elements.exclusionsToggleLabel.hidden = !installed;
  }

  if (elements.exclusionsEnabled) {
    elements.exclusionsEnabled.checked = state.enabled;
  }

  if (elements.exclusionsUninstall) {
    elements.exclusionsUninstall.hidden = !installed;
  }

  const sites = [
    ...state.presets.filter((preset) => preset.enabled).map((preset) => preset.name),
    ...state.custom.filter((domain) => !state.paused.includes(domain))
  ];

  setText(elements.dashboardExclusionsStatus, exclusionLabels[state.status] || state.status);
  setText(elements.dashboardExclusionsTitle, state.status === 'active'
    ? `${sites.length} site${sites.length === 1 ? '' : 's'} skip the VPN`
    : exclusionLabels[state.status] || state.status);
  setText(elements.dashboardExclusionsMessage, state.status === 'active' ? sites.join(', ') : state.message);

  if (elements.dashboardExclusionsStatus && elements.exclusionsStatus) {
    elements.dashboardExclusionsStatus.dataset.status = elements.exclusionsStatus.dataset.status;
  }

  setText(elements.helperState, {
    installed: 'Installed. Needed for excluded sites.',
    outdated: 'Out of date. Reinstall it to keep excluded sites working.',
    missing: 'Not installed. Set it up on the Excluded Sites page when you want to exclude sites.',
    checking: 'Checking...'
  }[state.helper] || 'Needed for excluded sites.');

  if (elements.helperReinstall) {
    elements.helperReinstall.hidden = !installed && state.helper !== 'outdated';
  }

  // Lists can be edited before setup; they apply once the helper is installed.
  elements.exclusionsBody?.classList.toggle('disabled', installed && !state.enabled);

  // Only meaningful while exclusions are actually running.
  const live = state.status === 'active';
  renderPresets(state.presets, live);
  renderCustomDomains(state.custom, state.paused, state.customChecks, live);
}

const CHECK_LABELS = {
  checking: ['Checking...', 'Making sure this site goes around the VPN.'],
  ok: ['Active', 'Checked: this site goes around the VPN. Tabs that were already open may take up to a minute to follow.'],
  failed: ['Not working', 'Could not confirm this site goes around the VPN. Check that Wi-Fi is connected, then switch it off and on.']
};

/** The result of Autopilot's own check that a site skips the VPN. */
function createCheckState(check) {
  const [text, title] = CHECK_LABELS[check] || CHECK_LABELS.checking;
  const state = createElement('small', 'use-state', text);
  state.dataset.state = check || 'checking';
  state.title = title;
  return state;
}

function renderPresets(presets = [], live = false) {
  if (!elements.presetList) {
    return;
  }

  elements.presetList.replaceChildren(...presets.map((preset) => {
    const item = createElement('li', 'preset-item');
    const toggle = createElement('label', 'toggle');
    const checkbox = createElement('input');

    checkbox.type = 'checkbox';
    checkbox.checked = preset.enabled;
    checkbox.setAttribute('aria-label', `Exclude ${preset.name} from the VPN`);
    checkbox.addEventListener('change', () => runExclusionAction(
      () => window.appApi.setExclusionPreset(preset.id, checkbox.checked)
    ));

    const label = createElement('span', '', preset.name);
    label.title = preset.domains.join(', ');

    toggle.append(checkbox, createElement('span', 'toggle-track'), label);
    item.append(toggle, live && preset.enabled
      ? createCheckState(preset.check)
      : createElement('small', '', `${preset.domains.length} domains`));

    return item;
  }));
}

function renderCustomDomains(domains = [], paused = [], checks = {}, live = false) {
  if (!elements.customDomainList) {
    return;
  }

  elements.customDomainList.replaceChildren(...domains.map((domain) => {
    const item = createElement('li');
    const remove = createElement('button', 'link-button danger-link', 'Remove');

    remove.type = 'button';
    remove.addEventListener('click', () => runExclusionAction(
      () => window.appApi.removeExclusion(domain)
    ));

    const enabled = !paused.includes(domain);
    const toggle = createElement('label', 'toggle');
    const checkbox = createElement('input');

    checkbox.type = 'checkbox';
    checkbox.checked = enabled;
    checkbox.setAttribute('aria-label', `Exclude ${domain} from the VPN`);
    checkbox.addEventListener('change', () => runExclusionAction(
      () => window.appApi.setExclusionCustom(domain, checkbox.checked)
    ));

    const name = createElement('span', '', domain);

    if (live && enabled) {
      name.append(' ', createCheckState(checks[domain]));
    }

    toggle.append(checkbox, createElement('span', 'toggle-track'), name);
    item.append(toggle, remove);
    return item;
  }));

  if (elements.customDomainEmpty) {
    elements.customDomainEmpty.hidden = domains.length > 0;
  }
}

/** Runs an exclusions call, shows the result, and reports errors. */
async function runExclusionAction(action) {
  try {
    updateExclusions(await action());

    return true;
  } catch (error) {
    showFeedback(cleanIpcError(error) || 'Unable to update excluded sites.', 'error');
    updateExclusions(await window.appApi.getExclusions());
    return false;
  }
}

async function addCustomDomain(event) {
  event.preventDefault();

  const input = elements.customDomainInput?.value || '';

  if (elements.customDomainAdd) {
    elements.customDomainAdd.disabled = true;
  }

  const ok = await runExclusionAction(
    () => window.appApi.addExclusion(input)
  );

  if (ok && elements.customDomainInput) {
    elements.customDomainInput.value = '';
  }

  if (elements.customDomainAdd) {
    elements.customDomainAdd.disabled = false;
  }
}

async function setUpExclusions() {
  if (elements.exclusionsSetup) {
    elements.exclusionsSetup.disabled = true;
    elements.exclusionsSetup.textContent = 'Waiting for password...';
  }

  showFeedback('macOS will ask for your password once to install the helper.', 'info');

  const ok = await runExclusionAction(
    () => window.appApi.installExclusionHelper()
  );

  if (ok) {
    showFeedback('Setup complete. Excluded sites now skip the VPN.', 'success');
  }

  if (elements.exclusionsSetup) {
    elements.exclusionsSetup.disabled = false;
  }
}

async function reinstallHelper() {
  showFeedback('macOS will ask for your password to reinstall the helper.', 'info');

  if (await runExclusionAction(() => window.appApi.installExclusionHelper())) {
    showFeedback('System helper reinstalled.', 'success');
  }
}

async function uninstallExclusions() {
  if (!window.confirm('Remove the system helper? Excluded sites will go through the VPN again, and macOS will ask for your password.')) {
    return;
  }

  await runExclusionAction(
    () => window.appApi.uninstallExclusionHelper()
  );
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

function showOpenVPNSetting(element, ok) {
  if (element) {
    element.textContent = ok ? 'Set correctly' : 'Needs changing';
    element.dataset.state = ok ? 'ok' : 'change';
  }
}

async function loadOpenVPNSettings(request) {
  try {
    const settings = await request;
    showOpenVPNSetting(elements.ovpnConnectOnLaunch, !settings.connectOnLaunch);
    showOpenVPNSetting(elements.ovpnDisconnectConfirmation, !settings.disconnectConfirmation);

    if (elements.ovpnApply) {
      elements.ovpnApply.hidden = !settings.connectOnLaunch && !settings.disconnectConfirmation;
    }

    return true;
  } catch (error) {
    setText(elements.ovpnConnectOnLaunch, 'Unavailable');
    setText(elements.ovpnDisconnectConfirmation, 'Unavailable');
    showFeedback(cleanIpcError(error) || 'Unable to read OpenVPN Connect settings.', 'error');
    return false;
  }
}

async function loadSettingsPage() {
  const choice = themeChoice();

  document.querySelectorAll('input[name="theme"]').forEach((radio) => {
    radio.checked = radio.value === choice;
  });

  try {
    const preferences = await window.appApi.getPreferences();

    if (elements.openAtLogin) {
      elements.openAtLogin.checked = preferences.openAtLogin;
      elements.openAtLogin.disabled = !preferences.openAtLoginSupported;
    }

    if (!preferences.openAtLoginSupported) {
      setText(elements.openAtLoginNote, 'Available in the installed app. When run from the project folder, macOS would start Electron instead of Autopilot.');
    }
  } catch (error) {
    showFeedback(cleanIpcError(error) || 'Unable to read settings.', 'error');
  }

  loadOpenVPNSettings(window.appApi.getOpenVPNSettings());
}

async function setOpenAtLogin() {
  try {
    const preferences = await window.appApi.setOpenAtLogin(elements.openAtLogin.checked);
    elements.openAtLogin.checked = preferences.openAtLogin;
  } catch (error) {
    showFeedback(cleanIpcError(error) || 'Unable to change open at login.', 'error');
  }
}

function toggleLogViewer() {
  const open = elements.logViewer.hidden;

  elements.logViewer.hidden = !open;
  elements.viewLog.textContent = open ? 'Hide log' : 'View log';
  elements.viewLog.setAttribute('aria-expanded', String(open));

  if (open) {
    loadLog();
  }
}

function formatLogTime(time) {
  const date = new Date(time);
  const clock = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  return date.toDateString() === new Date().toDateString()
    ? clock
    : `${date.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${clock}`;
}

function formatLogDetails(details) {
  return Object.entries(details || {})
    .map(([key, value]) => `${key}: ${typeof value === 'object' ? JSON.stringify(value) : value}`)
    .join(' · ');
}

/** Shows the latest log entries, newest first. */
async function loadLog() {
  try {
    const entries = await window.appApi.readLog();

    elements.logSummary.textContent = entries.length
      ? `Latest ${entries.length} entries, newest first.`
      : 'Nothing logged yet.';
    elements.logList.replaceChildren(...entries.reverse().map((entry) => {
      const item = createElement('li', 'log-entry');
      const message = createElement('span', 'log-message', entry.message);
      const details = formatLogDetails(entry.details);

      item.dataset.level = entry.level;
      item.append(
        createElement('time', 'log-time', formatLogTime(entry.time)),
        createElement('span', 'log-scope', entry.scope),
        message
      );

      if (details) {
        message.append(createElement('small', 'log-details', details));
      }

      return item;
    }));
    elements.logList.scrollTop = 0;
  } catch (error) {
    elements.logSummary.textContent = cleanIpcError(error) || 'Unable to read the log.';
  }
}

async function applyOpenVPNRecommended() {
  elements.ovpnApply.disabled = true;

  if (await loadOpenVPNSettings(window.appApi.applyOpenVPNRecommended())) {
    showFeedback('OpenVPN Connect settings updated.', 'success');
  }

  elements.ovpnApply.disabled = false;
}

async function resetApp() {
  if (!window.confirm('Reset Autopilot? Saved networks, rules, excluded sites, profile names and settings are forgotten, and Autopilot restarts.')) {
    return;
  }

  localStorage.removeItem('theme');
  await window.appApi.resetApp();
}

async function loadExclusions() {
  updateExclusions(await window.appApi.getExclusions());
}

async function loadNetworksAndAutomation() {
  const [list, automation] = await Promise.all([
    window.appApi.listNetworks(),
    window.appApi.getAutomation()
  ]);

  updateNetworks(list);
  updateAutomation(automation);
}

async function loadInitialStatus() {
  // Show each as soon as it arrives: holding one back until the other is in
  // can overwrite a newer update that was pushed in the meantime.
  await Promise.all([
    window.appApi.getVPNStatus().then(updateVPNStatus),
    window.appApi.getWiFiStatus().then(updateWiFiStatus)
  ]);
}

async function runVPNAction(action) {
  if (operationInProgress) {
    return;
  }

  operationInProgress = true;
  updateButtons(action === 'connect' ? 'connecting' : 'disconnecting');

  // Switching profiles mid-operation would be confusing.
  if (elements.profileSelect) {
    elements.profileSelect.disabled = true;
  }

  if (elements.feedback) {
    elements.feedback.hidden = true;
  }

  try {
    const result = action === 'connect'
      ? await window.appApi.connectVPN()
      : await window.appApi.disconnectVPN();

    updateVPNStatus(result.state);

    if (result.state.status === 'connected') {
      showFeedback('VPN tunnel detected successfully.', 'success');
    } else if (result.state.status === 'disconnected') {
      showFeedback('VPN is disconnected.', 'success');
    } else {
      showFeedback(
        'The command was accepted, but the VPN state could not be confirmed yet.',
        'warning'
      );
    }
  } catch (error) {
    const message = cleanIpcError(error) || 'Unable to execute VPN command.';
    showFeedback(message, 'error');
  } finally {
    operationInProgress = false;
    updateButtons();

    if (profileState) {
      renderProfileOptions(profileState);
    }
  }
}

function initializeEventListeners() {
  elements.connectButton?.addEventListener('click', () => {
    runVPNAction('connect');
  });

  elements.disconnectButton?.addEventListener('click', () => {
    runVPNAction('disconnect');
  });

  // Sidebar items and in-page links that open another page.
  document.addEventListener('click', (event) => {
    const target = event.target.closest('[data-goto]');

    if (target) {
      showPage(target.dataset.goto);
    }
  });

  document.querySelectorAll('input[name="theme"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      localStorage.setItem('theme', radio.value);
      applyTheme();
    });
  });

  elements.openAtLogin?.addEventListener('change', setOpenAtLogin);
  elements.ovpnApply?.addEventListener('click', applyOpenVPNRecommended);
  elements.showLog?.addEventListener('click', () => window.appApi.showLogFile());
  document.addEventListener('visibilitychange', updateTrafficGraph);
  elements.mainContent?.addEventListener('scroll', () => {
    elements.topbar.classList.toggle('scrolled', elements.mainContent.scrollTop > 0);
  });
  elements.viewLog?.addEventListener('click', toggleLogViewer);
  elements.logRefresh?.addEventListener('click', loadLog);
  elements.helperReinstall?.addEventListener('click', reinstallHelper);
  elements.resetApp?.addEventListener('click', resetApp);

  elements.exclusionsSetup?.addEventListener('click', setUpExclusions);
  elements.exclusionsUninstall?.addEventListener('click', uninstallExclusions);
  elements.customDomainForm?.addEventListener('submit', addCustomDomain);
  elements.exclusionsEnabled?.addEventListener('change', () => runExclusionAction(
    () => window.appApi.setExclusionsEnabled(elements.exclusionsEnabled.checked)
  ));

  elements.automationToggle?.addEventListener('click', toggleAutomation);
  elements.automationResume?.addEventListener('click', resumeAutomation);

  elements.profileSelect?.addEventListener('change', selectProfile);
  elements.profileRefresh?.addEventListener('click', refreshProfiles);

  elements.networkNameForm?.addEventListener('submit', saveNetworkName);
  elements.networkNameCancel?.addEventListener('click', cancelRenamingNetwork);
  elements.networkRenameButton?.addEventListener('click', startRenamingNetwork);

  unsubscribeFromVPN = window.appApi.onVPNStatusChanged(updateVPNStatus);
  unsubscribeFromWiFi = window.appApi.onWiFiStatusChanged(updateWiFiStatus);
  unsubscribeFromProfiles = window.appApi.onProfilesChanged(updateProfiles);
  unsubscribeFromNetworks = window.appApi.onNetworksChanged(updateNetworks);
  unsubscribeFromAutomation = window.appApi.onAutomationChanged(updateAutomation);
  unsubscribeFromExclusions = window.appApi.onExclusionsChanged(updateExclusions);
}

async function initializeApp() {
  initializeEventListeners();

  try {
    await Promise.all([
      loadAppInfo(),
      loadProvider(),
      loadProfiles(),
      loadNetworksAndAutomation(),
      loadExclusions(),
      loadInitialStatus()
    ]);
  } catch (error) {
    showFeedback(error.message || 'Unable to initialize the dashboard.', 'error');
  }
}

// Notice OpenVPN Connect being installed or removed while the app runs.
window.addEventListener('focus', () => {
  loadProvider().catch(() => {});
});

window.addEventListener('beforeunload', () => {
  unsubscribeFromVPN?.();
  unsubscribeFromWiFi?.();
  unsubscribeFromProfiles?.();
  unsubscribeFromNetworks?.();
  unsubscribeFromAutomation?.();
  unsubscribeFromExclusions?.();
});

initializeApp();
