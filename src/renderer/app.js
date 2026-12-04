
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
  automationLastAction: document.getElementById('automation-last-action'),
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
  exclusionsUninstall: document.getElementById('exclusions-uninstall')
};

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

function showFeedback(message, type = 'info') {
  if (!elements.feedback) {
    return;
  }

  elements.feedback.textContent = message;
  elements.feedback.dataset.type = type;
  elements.feedback.hidden = false;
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

  renderProfileOptions(state);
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

  setText(
    elements.automationLastAction,
    last ? `${last.ok ? 'OK' : 'Failed'} at ${new Date(last.at).toLocaleTimeString()}` : 'None yet'
  );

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

function buildNetworkRow(network) {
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

  const forget = createElement('button', 'link-button danger-link', 'Forget');
  forget.type = 'button';
  forget.addEventListener('click', () => forgetNetwork(network));

  row.append(identity, toggle, buildProfileSelect(network), forget);

  return row;
}

function renderNetworks() {
  if (!elements.networkList) {
    return;
  }

  elements.networkList.replaceChildren(...networks.map(buildNetworkRow));

  if (elements.networksEmpty) {
    elements.networksEmpty.hidden = networks.length > 0;
  }
}

function updateNetworks(list) {
  networks = Array.isArray(list) ? list : [];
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

async function uninstallExclusions() {
  if (!window.confirm('Remove the system helper? Excluded sites will go through the VPN again, and macOS will ask for your password.')) {
    return;
  }

  await runExclusionAction(
    () => window.appApi.uninstallExclusionHelper()
  );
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
      loadProfiles(),
      loadNetworksAndAutomation(),
      loadExclusions(),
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
  unsubscribeFromNetworks?.();
  unsubscribeFromAutomation?.();
  unsubscribeFromExclusions?.();
});

initializeApp();
