
// Runs the real VPNController + Automation + NetworkRegistry together with a
// fake VPN client and fake monitors, so no real VPN or network is touched.

const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');

const VPNController = require('../../src/core/controller');
const Automation = require('../../src/services/automation');
const NetworkRegistry = require('../../src/services/network-registry');

const OFFICE = 'router:aa:bb:cc:dd:ee:01';
const HOME = 'router:aa:bb:cc:dd:ee:02';

class FakeProvider {
  constructor(vpn) {
    this.vpn = vpn;
    this.calls = [];
    this.fail = false;
  }

  get name() {
    return 'Fake VPN';
  }

  async connect(profileId) {
    this.calls.push(['connect', profileId]);
    if (this.fail) throw new Error('client refused');
    this.vpn.status = 'connected';
    return { success: true };
  }

  async disconnect(profileId) {
    this.calls.push(['disconnect', profileId]);
    this.vpn.status = 'disconnected';
    return { success: true };
  }
}

class FakeVPNMonitor extends EventEmitter {
  constructor() {
    super();
    this.status = 'disconnected';
  }

  getState() {
    return { status: this.status };
  }

  beginOperation(operation) {
    this.status = operation === 'connect' ? 'connecting' : 'disconnecting';
  }

  cancelOperation() {
    this.status = 'unknown';
  }

  async waitForStableState() {
    this.emit('state-changed', this.getState());
    return this.getState();
  }

  /** Simulates the VPN changing outside the app. */
  externalChange(status) {
    this.status = status;
    this.emit('state-changed', this.getState());
  }
}

class FakeWiFiMonitor extends EventEmitter {
  constructor() {
    super();
    this.state = { status: 'connected', networkId: HOME };
  }

  getState() {
    return this.state;
  }

  join(networkId) {
    this.state = { status: 'connected', networkId };
    this.emit('state-changed', this.state);
    this.emit('network-changed', { networkId });
  }

  leave() {
    this.state = { status: 'disconnected', networkId: null };
    this.emit('state-changed', this.state);
    this.emit('network-changed', { networkId: null });
  }
}

class FakeSettings {
  constructor() {
    this.data = { automation: { enabled: true } };
  }

  get(section) {
    return { ...(this.data[section] || {}) };
  }

  update(section, values) {
    this.data[section] = { ...this.data[section], ...values };
    return this.get(section);
  }
}

function fakeProfiles() {
  const selected = { id: 'p1', name: 'Work', host: null };

  return {
    getState: () => ({ profiles: [selected, { id: 'p2', name: 'Other', host: null }], selected }),
    requireSelectedProfile: () => selected
  };
}

function setup(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'autopilot-test-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });

  const vpnMonitor = new FakeVPNMonitor();
  const wifiMonitor = new FakeWiFiMonitor();
  const provider = new FakeProvider(vpnMonitor);
  const profiles = fakeProfiles();
  const registry = new NetworkRegistry(path.join(directory, 'networks.json'));
  const controller = new VPNController({
    provider,
    monitor: vpnMonitor,
    profiles,
    isNetworkUp: () => wifiMonitor.getState().status === 'connected'
  });
  const automation = new Automation({
    controller,
    wifiMonitor,
    vpnMonitor,
    registry,
    profiles,
    settings: new FakeSettings()
  });

  registry.setName(OFFICE, 'Office');
  registry.setRule(OFFICE, { autoConnect: true });
  registry.setName(HOME, 'Home');

  automation.start();

  return { automation, controller, provider, registry, vpnMonitor, wifiMonitor, t };
}

/** Lets pending promises run, then advances fake time. */
async function advance(t, ms) {
  await new Promise(setImmediate);
  t.mock.timers.tick(ms);
  for (let i = 0; i < 5; i += 1) {
    await new Promise(setImmediate);
  }
}

test('joining an auto-connect network connects; leaving it disconnects', async (t) => {
  const { provider, wifiMonitor, vpnMonitor, controller } = setup(t);

  wifiMonitor.join(OFFICE);
  await advance(t, 3000);

  assert.deepEqual(provider.calls, [['connect', 'p1']]);
  assert.equal(vpnMonitor.status, 'connected');
  assert.equal(controller.connectedBy, 'automation');

  wifiMonitor.join(HOME);
  await advance(t, 3000);

  assert.deepEqual(provider.calls, [['connect', 'p1'], ['disconnect', 'p1']]);
  assert.equal(vpnMonitor.status, 'disconnected');
});

test('a VPN the user connected stays on until the network changes', async (t) => {
  const { provider, controller, wifiMonitor, automation } = setup(t);
  const CAFE = 'router:aa:bb:cc:dd:ee:03';

  await controller.connect({ origin: 'user' }); // on Home, no auto-connect
  assert.equal(automation.getState().status, 'paused');

  automation.evaluate('rule');
  await advance(t, 3000);
  assert.deepEqual(provider.calls, [['connect', 'p1']]);

  // A new network ends the pause; it has no auto-connect, so the VPN goes off.
  wifiMonitor.join(CAFE);
  await advance(t, 3000);
  assert.deepEqual(provider.calls, [['connect', 'p1'], ['disconnect', 'p1']]);
});

test('a manual disconnect pauses automation until the network changes', async (t) => {
  const { provider, controller, wifiMonitor, registry, automation } = setup(t);

  wifiMonitor.join(OFFICE);
  await advance(t, 3000);
  await controller.disconnect({ origin: 'user' });

  assert.equal(automation.getState().status, 'paused');

  // A rule change on the same network is not applied while paused.
  registry.setRule(OFFICE, { autoConnect: true });
  await advance(t, 3000);
  assert.equal(provider.calls.filter(([action]) => action === 'connect').length, 1);

  // Changing networks ends the pause and the rule applies again.
  wifiMonitor.join(HOME);
  await advance(t, 3000);
  wifiMonitor.join(OFFICE);
  await advance(t, 3000);

  assert.equal(automation.getState().status, 'active');
  assert.equal(provider.calls.filter(([action]) => action === 'connect').length, 2);
});

test('a VPN change made outside the app pauses automation (but not right after a network change)', async (t) => {
  const { vpnMonitor, automation } = setup(t);

  vpnMonitor.externalChange('disconnected'); // a regular status poll
  await advance(t, 31000);
  vpnMonitor.externalChange('connected');
  assert.equal(automation.getState().status, 'paused');
});

test('a VPN coming back shortly after a network change does not pause; the rule applies', async (t) => {
  const { provider, vpnMonitor, wifiMonitor, automation } = setup(t);

  vpnMonitor.externalChange('disconnected'); // a regular status poll
  wifiMonitor.join(HOME);
  await advance(t, 3000);
  vpnMonitor.externalChange('connected'); // OpenVPN Connect reconnecting
  await advance(t, 0);

  assert.equal(automation.getState().status, 'active');
  assert.deepEqual(provider.calls.map(([action]) => action), ['disconnect']);
});

test('resume re-applies the rule for the current network', async (t) => {
  const { provider, controller, wifiMonitor, automation } = setup(t);

  wifiMonitor.join(OFFICE);
  await advance(t, 3000);
  await controller.disconnect({ origin: 'user' });

  automation.resume();
  await advance(t, 0);

  assert.deepEqual(provider.calls.map(([action]) => action), ['connect', 'disconnect', 'connect']);
});

test('turning auto-connect on for the current network connects right away', async (t) => {
  const { provider, wifiMonitor, registry } = setup(t);

  wifiMonitor.join(HOME);
  await advance(t, 3000);
  assert.deepEqual(provider.calls, []);

  registry.setRule(HOME, { autoConnect: true });
  await advance(t, 0);

  assert.deepEqual(provider.calls, [['connect', 'p1']]);
});

test('a failed automatic connect is reported and not retried', async (t) => {
  const { provider, wifiMonitor, automation } = setup(t);
  provider.fail = true;

  wifiMonitor.join(OFFICE);
  await advance(t, 3000);
  await advance(t, 60000);

  assert.equal(provider.calls.length, 1);
  assert.equal(automation.getState().lastAction.ok, false);
  assert.match(automation.getState().lastAction.message, /client refused/);
});

test('when automation is off, nothing happens', async (t) => {
  const { provider, wifiMonitor, automation } = setup(t);

  automation.setEnabled(false);
  wifiMonitor.join(OFFICE);
  await advance(t, 3000);

  assert.deepEqual(provider.calls, []);
  assert.equal(automation.getState().status, 'off');
});

// Regression: switching Wi-Fi drops the tunnel briefly and OpenVPN Connect
// reconnects by itself. Automation must still disconnect a VPN it started.
test('disconnects after a network switch even if the tunnel blipped and came back before the check', async (t) => {
  const { provider, wifiMonitor, vpnMonitor, controller } = setup(t);

  wifiMonitor.join(OFFICE);
  await advance(t, 3000);
  assert.equal(controller.connectedBy, 'automation');

  wifiMonitor.join(HOME);
  vpnMonitor.externalChange('disconnected'); // tunnel drops during the switch
  await advance(t, 1000);
  vpnMonitor.externalChange('connected'); // OpenVPN Connect reconnects itself
  await advance(t, 2000); // settle check runs

  assert.deepEqual(provider.calls.map(([action]) => action), ['connect', 'disconnect']);
});

test('disconnects after a network switch when the tunnel comes back only after the check', async (t) => {
  const { provider, wifiMonitor, vpnMonitor } = setup(t);

  wifiMonitor.join(OFFICE);
  await advance(t, 3000);

  wifiMonitor.join(HOME);
  vpnMonitor.externalChange('disconnected');
  await advance(t, 3000); // check runs while the tunnel is down: nothing to do
  assert.deepEqual(provider.calls.map(([action]) => action), ['connect']);

  await advance(t, 5000);
  vpnMonitor.externalChange('connected'); // reconnects later
  await advance(t, 0);

  assert.deepEqual(provider.calls.map(([action]) => action), ['connect', 'disconnect']);
});

test('ownership ends when the VPN stays down for two minutes', async (t) => {
  const { wifiMonitor, vpnMonitor, controller } = setup(t);

  wifiMonitor.join(OFFICE);
  await advance(t, 3000);

  vpnMonitor.externalChange('disconnected');
  await advance(t, 60000);
  vpnMonitor.externalChange('disconnected');
  assert.equal(controller.connectedBy, 'automation');

  await advance(t, 60000);
  vpnMonitor.externalChange('disconnected');
  assert.equal(controller.connectedBy, null);
});

test('a VPN the user turned off outside the app is no longer owned by automation', async (t) => {
  const { wifiMonitor, vpnMonitor, controller, automation } = setup(t);

  wifiMonitor.join(OFFICE);
  await advance(t, 3000);
  await advance(t, 31000);

  vpnMonitor.externalChange('disconnected');

  assert.equal(controller.connectedBy, null);
  assert.equal(automation.getState().status, 'paused');
});

// Regression: the app restarted while a rule-connected VPN was already on.
test('takes charge of a VPN already on at startup on an auto-connect network, and disconnects on leaving', async (t) => {
  const { provider, wifiMonitor, vpnMonitor, controller } = setup(t);

  vpnMonitor.status = 'connected';
  wifiMonitor.state = { status: 'connected', networkId: OFFICE };
  await advance(t, 4000); // startup check

  assert.equal(controller.connectedBy, 'automation');
  assert.deepEqual(provider.calls, []);

  wifiMonitor.join(HOME);
  await advance(t, 3000);

  assert.deepEqual(provider.calls.map(([action]) => action), ['disconnect']);
});

test('does not take charge of a VPN while paused', async (t) => {
  const { provider, wifiMonitor, controller, automation } = setup(t);

  wifiMonitor.join(OFFICE);
  await advance(t, 3000);
  await controller.disconnect({ origin: 'user' });
  await controller.connect({ origin: 'user' });

  automation.evaluate('rule');
  await advance(t, 0);

  assert.equal(controller.connectedBy, 'user');
  assert.equal(provider.calls.filter(([action]) => action === 'disconnect').length, 1);
});

// Regression: offline for a long time, then a new unnamed network. OpenVPN
// Connect resumes the session automation started; it must be disconnected.
test('a long time offline does not end ownership; the resumed VPN is disconnected on a no-rule network', async (t) => {
  const { provider, wifiMonitor, vpnMonitor, controller } = setup(t);
  const UNNAMED = 'router:aa:bb:cc:dd:ee:99';

  wifiMonitor.join(OFFICE);
  await advance(t, 3000);
  assert.equal(controller.connectedBy, 'automation');

  wifiMonitor.leave();
  vpnMonitor.externalChange('disconnected');

  // 20 minutes offline, with regular status polls.
  for (let minute = 0; minute < 20; minute += 1) {
    await advance(t, 60000);
    vpnMonitor.externalChange('disconnected');
  }

  assert.equal(controller.connectedBy, 'automation');

  wifiMonitor.join(UNNAMED);
  await advance(t, 3000); // rules checked while the tunnel is still down
  vpnMonitor.externalChange('connected'); // OpenVPN Connect resumes the session
  await advance(t, 0);

  assert.deepEqual(provider.calls.map(([action]) => action), ['connect', 'disconnect']);
});

// Regression: the app was quit/restarted while automation's VPN was on.
test('remembers that automation owns the VPN across an app restart', async (t) => {
  const first = setup(t);
  const settings = new FakeSettings();
  const makeController = (monitor, provider) => new VPNController({
    provider,
    monitor,
    profiles: fakeProfiles(),
    settings
  });

  const controller = makeController(first.vpnMonitor, first.provider);
  await controller.connect({ origin: 'automation' });
  assert.deepEqual(settings.get('vpnOwnership'), { connectedBy: 'automation', profileId: 'p1' });

  // "Restart": a new controller reading the same settings.
  const restarted = makeController(first.vpnMonitor, first.provider);
  assert.equal(restarted.connectedBy, 'automation');

  await restarted.disconnect({ origin: 'user' });
  assert.equal(makeController(first.vpnMonitor, first.provider).connectedBy, null);
});
