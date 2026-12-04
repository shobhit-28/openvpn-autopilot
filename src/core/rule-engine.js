
/**
 * Decides what automation should do. Pure function: no I/O, easy to test.
 *
 * Rules:
 *  - On a network marked "auto-connect": connect the VPN if it is not on.
 *  - On any other network: disconnect the VPN, but only if automation was the
 *    one that connected it. A VPN the user turned on is never turned off.
 *  - Do nothing while automation is off or paused, while the network is not
 *    identified yet, or while Wi-Fi is not connected.
 *
 * @param {object} input
 * @param {boolean} input.enabled       Automation switched on.
 * @param {boolean} input.paused        Paused because the user took over.
 * @param {object}  input.wifi          WiFiMonitor state.
 * @param {object|null} input.rule      Saved network (NetworkRegistry entry) or null.
 * @param {string}  input.vpnStatus     VPNMonitor status.
 * @param {boolean} input.connectedByAutomation
 * @param {string|null} input.defaultProfileId Profile selected in settings.
 * @param {Array<{id: string}>} input.profiles Profiles that exist.
 * @returns {{action: 'connect'|'disconnect'|'none', profileId?: string, reason: string}}
 */
function decide(input) {
  const {
    enabled,
    paused,
    wifi,
    rule,
    vpnStatus,
    connectedByAutomation,
    defaultProfileId,
    profiles = []
  } = input;

  if (!enabled) {
    return { action: 'none', reason: 'Automation is off.' };
  }

  if (paused) {
    return { action: 'none', reason: 'Paused because you changed the VPN yourself.' };
  }

  if (vpnStatus === 'connecting' || vpnStatus === 'disconnecting') {
    return { action: 'none', reason: 'A VPN operation is already in progress.' };
  }

  if (!wifi || wifi.status !== 'connected') {
    return { action: 'none', reason: 'Not connected to Wi-Fi.' };
  }

  if (!wifi.networkId) {
    return { action: 'none', reason: 'Identifying the network...' };
  }

  if (rule?.autoConnect) {
    if (vpnStatus === 'connected') {
      return { action: 'none', reason: `VPN is already on for ${rule.name}.` };
    }

    const ruleProfileExists = rule.profileId &&
      profiles.some((profile) => profile.id === rule.profileId);
    const profileId = ruleProfileExists ? rule.profileId : defaultProfileId;

    if (!profileId) {
      return { action: 'none', reason: 'Choose a VPN profile so automation can connect.' };
    }

    return {
      action: 'connect',
      profileId,
      reason: rule.profileId && !ruleProfileExists
        ? `Connecting on ${rule.name} with the default profile (the profile set for this network no longer exists).`
        : `Connecting because ${rule.name} is set to auto-connect.`
    };
  }

  const networkLabel = rule?.name || 'this network';

  if (vpnStatus === 'connected' && connectedByAutomation) {
    return {
      action: 'disconnect',
      reason: `Disconnecting because ${networkLabel} is not set to auto-connect.`
    };
  }

  return {
    action: 'none',
    reason: rule ? `${rule.name} is not set to auto-connect.` : 'This network has no rule.'
  };
}

module.exports = {
  decide
};
