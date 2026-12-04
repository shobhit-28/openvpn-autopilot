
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
  activityTitle: document.getElementById('activity-title'),
  activityMessage: document.getElementById('activity-message'),
  activityTime: document.getElementById('activity-time'),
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
  networkRenameButton: document.getElementById('network-rename-button')
};

const wifiStatusLabels = {
  connected: 'Connected',
  disconnected: 'Disconnected',
  unavailable: 'Unavailable',
  unknown: 'Unknown'
};

// The network currently shown, and whether the user is renaming it.
let currentWiFiState = null;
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
let operationInProgress = false;

// Latest profile state from the main process.
let profileState = null;

function showFeedback(message, type = 'info') {
  if (!elements.feedback) {
    return;
  }

  elements.feedback.textContent = message;
  elements.feedback.dataset.type = type;
  elements.feedback.hidden = false;
}

function setActivity(title, message) {
  if (elements.activityTitle) {
    elements.activityTitle.textContent = title;
  }

  if (elements.activityMessage) {
    elements.activityMessage.textContent = message;
  }

  if (elements.activityTime) {
    elements.activityTime.textContent = new Date().toLocaleTimeString();
  }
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

  if (state.updatedAt) {
    setActivity('VPN status updated', state.message || label);

    if (elements.activityTime) {
      elements.activityTime.textContent = new Date(
        state.updatedAt
      ).toLocaleTimeString();
    }
  }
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
    setActivity('Network named', `This network will be recognised as ${network.name}.`);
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

  renderProfileOptions(state);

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
    setActivity('VPN profile selected', `Autopilot will connect with ${state.selected?.name || 'the selected profile'}.`);
  } catch (error) {
    showFeedback(cleanIpcError(error) || 'Unable to select the profile.', 'error');
    updateProfiles(profileState);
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

async function loadInitialStatus() {
  const [vpnState, wifiState] = await Promise.all([
    window.appApi.getVPNStatus(),
    window.appApi.getWiFiStatus()
  ]);

  updateVPNStatus(vpnState);
  updateWiFiStatus(wifiState);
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

  setActivity(
    action === 'connect' ? 'Connecting VPN' : 'Disconnecting VPN',
    'Waiting for macOS network verification'
  );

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
    setActivity('VPN operation failed', message);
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

  elements.profileSelect?.addEventListener('change', selectProfile);
  elements.profileRefresh?.addEventListener('click', refreshProfiles);

  elements.networkNameForm?.addEventListener('submit', saveNetworkName);
  elements.networkNameCancel?.addEventListener('click', cancelRenamingNetwork);
  elements.networkRenameButton?.addEventListener('click', startRenamingNetwork);

  unsubscribeFromVPN = window.appApi.onVPNStatusChanged(updateVPNStatus);
  unsubscribeFromWiFi = window.appApi.onWiFiStatusChanged(updateWiFiStatus);
  unsubscribeFromProfiles = window.appApi.onProfilesChanged(updateProfiles);
}

async function initializeApp() {
  initializeEventListeners();

  try {
    await Promise.all([
      loadAppInfo(),
      loadProfiles(),
      loadInitialStatus()
    ]);
  } catch (error) {
    showFeedback(error.message || 'Unable to initialize the dashboard.', 'error');
  }
}

window.addEventListener('beforeunload', () => {
  unsubscribeFromVPN?.();
  unsubscribeFromWiFi?.();
  unsubscribeFromProfiles?.();
});

initializeApp();
