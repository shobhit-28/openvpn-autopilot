
const elements = {
  version: document.getElementById('app-version'),
  profileName: document.getElementById('profile-name'),
  profileId: document.getElementById('profile-id'),
  vpnStatus: document.getElementById('vpn-status'),
  vpnStatusBadge: document.getElementById('vpn-status-badge'),
  vpnMessage: document.getElementById('vpn-message'),
  connectButton: document.getElementById('connect-button'),
  disconnectButton: document.getElementById('disconnect-button'),
  feedback: document.getElementById('feedback-message'),
  activityTitle: document.getElementById('activity-title'),
  activityMessage: document.getElementById('activity-message'),
  activityTime: document.getElementById('activity-time')
};

let isBusy = false;

function updateActivity(title, message) {
  elements.activityTitle.textContent = title;
  elements.activityMessage.textContent = message;
  elements.activityTime.textContent = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit'
  });
}

function showFeedback(message, type = 'info') {
  elements.feedback.textContent = message;
  elements.feedback.className = `feedback-message visible ${type}`;
}

function setBusy(busy) {
  isBusy = busy;
  elements.connectButton.disabled = busy;
  elements.disconnectButton.disabled = busy;
  elements.connectButton.textContent = busy ? 'Please wait...' : 'Connect';
  elements.disconnectButton.textContent = busy ? 'Please wait...' : 'Disconnect';
}

function setCommandStatus(action, success, message) {
  elements.vpnStatus.textContent = success
    ? action === 'connect' ? 'Command accepted' : 'Disconnect requested'
    : 'Command failed';

  elements.vpnStatusBadge.textContent = success
    ? 'Awaiting verification'
    : 'Error';

  elements.vpnStatusBadge.className = `status-badge ${success ? 'warning' : 'error'}`;
  elements.vpnMessage.textContent = message;
}

async function executeVPNAction(action) {
  if (isBusy) return;

  setBusy(true);
  elements.vpnStatus.textContent = action === 'connect' ? 'Connecting...' : 'Disconnecting...';
  elements.vpnStatusBadge.textContent = 'In progress';
  elements.vpnStatusBadge.className = 'status-badge warning';
  elements.vpnMessage.textContent = 'Sending command to OpenVPN Connect...';

  try {
    const result = action === 'connect'
      ? await window.appApi.connectVPN()
      : await window.appApi.disconnectVPN();

    setCommandStatus(action, true, result.message);
    showFeedback(result.message, 'success');
    updateActivity(
      action === 'connect' ? 'Connect command executed' : 'Disconnect command executed',
      result.message
    );
  } catch (error) {
    setCommandStatus(action, false, error.message);
    showFeedback(error.message, 'error');
    updateActivity('VPN command failed', error.message);
    console.error(`VPN ${action} failed:`, error);
  } finally {
    setBusy(false);
  }
}

async function initializeApp() {
  try {
    const [appInfo, profile] = await Promise.all([
      window.appApi.getAppInfo(),
      window.appApi.getVPNProfile()
    ]);

    elements.version.textContent = `v${appInfo.version}`;
    elements.profileName.textContent = profile.name;
    elements.profileId.textContent = profile.id;
  } catch (error) {
    elements.profileName.textContent = 'Unable to load profile';
    elements.profileId.textContent = 'Unavailable';
    showFeedback(error.message, 'error');
    console.error('App initialization failed:', error);
  }
}

elements.connectButton.addEventListener('click', () => {
  executeVPNAction('connect');
});

elements.disconnectButton.addEventListener('click', () => {
  executeVPNAction('disconnect');
});

document.addEventListener('DOMContentLoaded', initializeApp);
