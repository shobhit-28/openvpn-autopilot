
const elements = {
  appName: document.getElementById('app-name'),
  appVersion: document.getElementById('app-version'),
  profileName: document.getElementById('profile-name'),
  profileId: document.getElementById('profile-id'),
  vpnStatus: document.getElementById('vpn-status'),
  vpnStatusBadge: document.getElementById('vpn-status-badge'),
  vpnMessage: document.getElementById('vpn-message'),
  connectButton: document.getElementById('connect-button'),
  disconnectButton: document.getElementById('disconnect-button'),
  activityTitle: document.getElementById('activity-title'),
  activityMessage: document.getElementById('activity-message'),
  activityTime: document.getElementById('activity-time'),
  feedback: document.getElementById('feedback')
};

const statusLabels = {
  connected: 'Connected',
  disconnected: 'Disconnected',
  connecting: 'Connecting',
  disconnecting: 'Disconnecting',
  unknown: 'Awaiting verification'
};

let unsubscribeFromStatus = null;
let operationInProgress = false;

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

function updateButtons(status) {
  const busy = operationInProgress ||
    status === 'connecting' ||
    status === 'disconnecting';

  if (elements.connectButton) {
    elements.connectButton.disabled = busy || status === 'connected';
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

async function loadAppInfo() {
  const info = await window.appApi.getAppInfo();

  if (elements.appName) {
    elements.appName.textContent = info.name;
  }

  if (elements.appVersion) {
    elements.appVersion.textContent = `v${info.version}`;
  }
}

async function loadProfile() {
  const profile = await window.appApi.getVPNProfile();

  if (elements.profileName) {
    elements.profileName.textContent = profile.name;
  }

  if (elements.profileId) {
    elements.profileId.textContent = profile.id;
  }
}

async function loadVPNStatus() {
  const state = await window.appApi.getVPNStatus();
  updateVPNStatus(state);
}

async function runVPNAction(action) {
  if (operationInProgress) {
    return;
  }

  operationInProgress = true;
  updateButtons(action === 'connect' ? 'connecting' : 'disconnecting');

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
    showFeedback(error.message || 'Unable to execute VPN command.', 'error');
    setActivity('VPN operation failed', error.message);
  } finally {
    operationInProgress = false;
    updateButtons(
      elements.vpnStatusBadge?.dataset.status || 'unknown'
    );
  }
}

function initializeEventListeners() {
  elements.connectButton?.addEventListener('click', () => {
    runVPNAction('connect');
  });

  elements.disconnectButton?.addEventListener('click', () => {
    runVPNAction('disconnect');
  });

  unsubscribeFromStatus = window.appApi.onVPNStatusChanged(updateVPNStatus);
}

async function initializeApp() {
  initializeEventListeners();

  try {
    await Promise.all([
      loadAppInfo(),
      loadProfile(),
      loadVPNStatus()
    ]);
  } catch (error) {
    showFeedback(error.message || 'Unable to initialize the dashboard.', 'error');
  }
}

window.addEventListener('beforeunload', () => {
  unsubscribeFromStatus?.();
});

initializeApp();
