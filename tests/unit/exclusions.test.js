
const test = require('node:test');
const assert = require('node:assert/strict');
const dgram = require('dgram');
const EventEmitter = require('events');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ExclusionManager = require('../../src/services/exclusions');
const DNSProxy = require('../../src/services/dns-proxy');
const { TYPE } = require('../../src/utils/dns-message');

const { normalizeDomain } = ExclusionManager;

test('normalizes what users type into a domain', () => {
  assert.equal(normalizeDomain('https://www.Netflix.com/browse?x=1'), 'netflix.com');
  assert.equal(normalizeDomain('*.example.co.uk'), 'example.co.uk');
  assert.equal(normalizeDomain('  Sub.Example.com. '), 'sub.example.com');
  assert.equal(normalizeDomain('example.com:8443/path'), 'example.com');

  for (const bad of ['', 'localhost', '1.2.3.4', 'exa mple.com', '../etc', '-bad.com', 'a;b.com']) {
    assert.throws(() => normalizeDomain(bad), undefined, bad);
  }
});

class FakeHelper {
  constructor() {
    this.calls = [];
  }

  async status() {
    return 'installed';
  }

  async run(args) {
    this.calls.push(args);
    return '';
  }
}

class FakeWiFi extends EventEmitter {
  constructor() {
    super();
    this.state = { status: 'connected', interface: 'en0', routerIP: '192.168.1.1', dnsServers: ['192.168.1.1'] };
  }

  getState() {
    return this.state;
  }

  change(state) {
    this.state = { ...this.state, ...state };
    this.emit('state-changed', this.state);
  }
}

function setup(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'autopilot-exclusions-'));
  const helper = new FakeHelper();
  const wifi = new FakeWiFi();
  const manager = new ExclusionManager({ helper, wifiMonitor: wifi, directory });

  // Do not bind the real DNS port in tests.
  manager.proxy.start = async () => {};
  manager.proxy.stop = () => {};
  // No real DNS lookups or route queries in tests.
  manager.resolve = async () => [];
  manager.routeInterface = async () => null;

  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));

  return { manager, helper, wifi, directory };
}

const commands = (helper, name) => helper.calls.filter(([command]) => command === name);

test('services start off; switching one on sticks', async (t) => {
  const { manager } = setup(t);
  await manager.start();

  const enabled = (state) => state.presets.filter((preset) => preset.enabled).map((preset) => preset.id);
  assert.deepEqual(enabled(manager.getState()), []);
  assert.deepEqual(manager.domains(), []);

  await manager.setPreset('primevideo', true);
  assert.deepEqual(enabled(manager.getState()), ['primevideo']);
  assert.ok(manager.domains().includes('primevideo.com'));
  assert.equal(manager.domains().includes('spotify.com'), false);
});

test('enabling a service points its domains at the proxy and flushes DNS', async (t) => {
  const { manager, helper } = setup(t);
  await manager.start();

  await manager.setPreset('netflix', true);

  const sync = commands(helper, 'resolver-sync').at(-1);
  assert.equal(sync[1], '53535');
  assert.ok(sync.includes('nflxvideo.net'));
  assert.equal(commands(helper, 'flush-dns').length > 0, true);
});

test('routes resolved addresses via the Wi-Fi gateway once, and moves them when the gateway changes', async (t) => {
  const { manager, helper, wifi } = setup(t);
  await manager.start();

  await manager.routeAddresses(['203.0.113.1', '203.0.113.2'], 'netflix.com');
  await manager.routeAddresses(['203.0.113.1'], 'netflix.com'); // already routed

  assert.deepEqual(commands(helper, 'route-add'), [['route-add', '192.168.1.1', '203.0.113.1', '203.0.113.2']]);

  wifi.change({ routerIP: '10.0.0.1', dnsServers: ['10.0.0.1'] });
  await new Promise(setImmediate);
  await new Promise(setImmediate);

  assert.deepEqual(commands(helper, 'route-add').at(-1), ['route-add', '10.0.0.1', '203.0.113.1', '203.0.113.2']);
});

test('turning exclusions off removes resolver files and routes', async (t) => {
  const { manager, helper } = setup(t);
  await manager.start();
  await manager.setPreset('spotify', true);
  await manager.routeAddresses(['203.0.113.5'], 'spotify.com');

  await manager.setEnabled(false);

  assert.deepEqual(commands(helper, 'resolver-sync').at(-1), ['resolver-sync', '53535']);
  assert.deepEqual(commands(helper, 'route-delete').at(-1), ['route-delete', '203.0.113.5']);
  assert.equal(manager.getState().status, 'off');
});

test('switching a service off removes only its routes', async (t) => {
  const { manager, helper } = setup(t);
  await manager.start();
  await manager.setPreset('primevideo', true);
  await manager.addCustom('ipinfo.io');
  await manager.routeAddresses(['203.0.113.7', '203.0.113.8'], 'atv-ps.primevideo.com');
  await manager.routeAddresses(['203.0.113.9'], 'ipinfo.io');

  await manager.setPreset('primevideo', false);

  assert.deepEqual(commands(helper, 'route-delete'), [['route-delete', '203.0.113.7', '203.0.113.8']]);
  assert.equal(manager.getState().routedCount, 1);
});

test('a website can be switched off without removing it', async (t) => {
  const { manager, helper } = setup(t);
  await manager.start();
  await manager.addCustom('ipinfo.io');
  await manager.addCustom('example.com');
  await manager.routeAddresses(['203.0.113.9'], 'ipinfo.io');
  await manager.routeAddresses(['203.0.113.10'], 'example.com');

  await manager.setCustomEnabled('ipinfo.io', false);

  assert.deepEqual(manager.getState().custom, ['example.com', 'ipinfo.io']);
  assert.deepEqual(manager.getState().paused, ['ipinfo.io']);
  assert.equal(manager.domains().includes('ipinfo.io'), false);
  assert.equal(commands(helper, 'resolver-sync').at(-1).includes('ipinfo.io'), false);
  assert.deepEqual(commands(helper, 'route-delete'), [['route-delete', '203.0.113.9']]);
  assert.equal(manager.getState().customChecks['ipinfo.io'], null);

  await manager.setCustomEnabled('ipinfo.io', true);
  assert.ok(manager.domains().includes('ipinfo.io'));
  assert.deepEqual(manager.getState().paused, []);

  // Removing a switched-off website forgets it entirely.
  await manager.setCustomEnabled('ipinfo.io', false);
  await manager.removeCustom('ipinfo.io');
  assert.deepEqual(manager.getState().paused, []);
  assert.deepEqual(manager.getState().custom, ['example.com']);
});

test('checks by itself that a switched-on site goes around the VPN', async (t) => {
  const { manager } = setup(t);
  // Like macOS: the lookup goes through the proxy, which routes the answer.
  manager.resolve = async (name) => {
    await manager.routeAddresses(['203.0.113.7'], name);
    return ['203.0.113.7'];
  };
  manager.routeInterface = async (ip) => (manager.routes.has(ip) ? 'en0' : 'utun4');
  await manager.start();

  const prime = () => manager.getState().presets.find((preset) => preset.id === 'primevideo');
  assert.equal(prime().check, null);

  await manager.setPreset('primevideo', true);
  assert.equal(prime().check, 'checking');
  await new Promise(setImmediate);
  assert.equal(prime().check, 'ok');

  // Not routed (e.g. the proxy is not being used): reported, not hidden.
  manager.resolve = async () => ['198.51.100.1'];
  await manager.addCustom('ipinfo.io');
  await new Promise(setImmediate);
  assert.equal(manager.getState().customChecks['ipinfo.io'], 'failed');

  await manager.setPreset('primevideo', false);
  assert.equal(prime().check, null);
});

test('quitting removes routes and the saved route list', async (t) => {
  const { manager, directory } = setup(t);
  await manager.start();
  await manager.addCustom('ipinfo.io');
  await manager.routeAddresses(['203.0.113.9'], 'ipinfo.io');
  await new Promise((resolve) => setTimeout(resolve, 1100)); // let the list be saved

  await manager.shutdown();

  assert.equal(fs.existsSync(path.join(directory, 'exclusion-routes.json')), false);
});

test('cleans up routes left behind by a crash', async (t) => {
  const { manager, helper, directory } = setup(t);
  fs.writeFileSync(path.join(directory, 'exclusion-routes.json'), JSON.stringify(['203.0.113.9', 'bogus']));

  await manager.start();

  assert.deepEqual(commands(helper, 'route-delete')[0], ['route-delete', '203.0.113.9']);
  assert.equal(fs.existsSync(path.join(directory, 'exclusion-routes.json')), false);
});

test('does nothing to the system before the helper is set up', async (t) => {
  const { manager, helper } = setup(t);
  helper.status = async () => 'missing';
  await manager.start();
  await manager.addCustom('example.com');

  assert.deepEqual(helper.calls, []);
  assert.equal(manager.getState().status, 'setup-required');
  assert.deepEqual(manager.getState().custom, ['example.com']);
});

// --- DNS proxy end to end, with a fake upstream DNS server -------------------

function encodeName(name) {
  return Buffer.concat([
    ...name.split('.').map((label) => Buffer.concat([Buffer.from([label.length]), Buffer.from(label)])),
    Buffer.from([0])
  ]);
}

function query(name, type) {
  return Buffer.concat([
    Buffer.from([0xab, 0xcd, 0x01, 0x00, 0, 1, 0, 0, 0, 0, 0, 0]),
    encodeName(name),
    Buffer.from([0, type, 0, 1])
  ]);
}

function ask(port, message) {
  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4');
    const timer = setTimeout(() => { socket.close(); reject(new Error('timeout')); }, 2000);
    socket.on('message', (response) => { clearTimeout(timer); socket.close(); resolve(response); });
    socket.send(message, port, '127.0.0.1');
  });
}

test('proxy routes A answers before replying, and hides AAAA', async (t) => {
  const upstream = dgram.createSocket('udp4');
  await new Promise((resolve) => upstream.bind(0, '127.0.0.1', resolve));
  upstream.on('message', (message, remote) => {
    // Answer with one A record 203.0.113.7 (pointer to the question name).
    const response = Buffer.concat([
      message.subarray(0, 2), Buffer.from([0x81, 0x80, 0, 1, 0, 1, 0, 0, 0, 0]),
      message.subarray(12),
      Buffer.from([0xc0, 12, 0, 1, 0, 1, 0, 0, 0, 30, 0, 4, 203, 0, 113, 7])
    ]);
    upstream.send(response, remote.port, remote.address);
  });

  const order = [];
  const proxy = new DNSProxy({
    port: 0,
    upstreamPort: upstream.address().port,
    getUpstreams: () => ['127.0.0.1'],
    onAddresses: async (addresses, name) => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      order.push(`routed ${name} ${addresses.join(',')}`);
    }
  });

  await proxy.start();
  const port = proxy.socket.address().port;
  t.after(() => { proxy.stop(); upstream.close(); });

  const answer = await ask(port, query('video.nflxvideo.net', TYPE.A));
  order.push('answered');

  assert.deepEqual(order, ['routed video.nflxvideo.net 203.0.113.7', 'answered']);
  assert.equal(answer.readUInt16BE(6), 1);

  const empty = await ask(port, query('video.nflxvideo.net', TYPE.AAAA));
  assert.equal(empty.readUInt16BE(6), 0);
  assert.equal(empty.readUInt16BE(2) & 0x000f, 0);
});
