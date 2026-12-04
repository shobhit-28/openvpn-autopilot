
const test = require('node:test');
const assert = require('node:assert/strict');
const { decide } = require('../../src/core/rule-engine');

const OFFICE = { id: 'router:aa:bb:cc:dd:ee:01', name: 'Office', autoConnect: true, profileId: null };
const HOME = { id: 'router:aa:bb:cc:dd:ee:02', name: 'Home', autoConnect: false, profileId: null };

function input(overrides = {}) {
  return {
    enabled: true,
    paused: false,
    wifi: { status: 'connected', networkId: OFFICE.id },
    rule: OFFICE,
    vpnStatus: 'disconnected',
    defaultProfileId: 'p1',
    profiles: [{ id: 'p1' }, { id: 'p2' }],
    ...overrides
  };
}

test('connects on an auto-connect network with the default profile', () => {
  assert.deepEqual(
    { action: decide(input()).action, profileId: decide(input()).profileId },
    { action: 'connect', profileId: 'p1' }
  );
});

test('uses the network-specific profile when it exists', () => {
  const result = decide(input({ rule: { ...OFFICE, profileId: 'p2' } }));
  assert.equal(result.action, 'connect');
  assert.equal(result.profileId, 'p2');
});

test('falls back to the default profile when the network profile was removed', () => {
  const result = decide(input({ rule: { ...OFFICE, profileId: 'gone' } }));
  assert.equal(result.action, 'connect');
  assert.equal(result.profileId, 'p1');
  assert.match(result.reason, /no longer exists/);
});

test('does nothing when the VPN is already connected on an auto-connect network', () => {
  assert.equal(decide(input({ vpnStatus: 'connected' })).action, 'none');
});

test('does nothing without any profile to connect with', () => {
  const result = decide(input({ defaultProfileId: null }));
  assert.equal(result.action, 'none');
  assert.match(result.reason, /Choose a VPN profile/);
});

test('disconnects on a non-auto network, whoever connected the VPN', () => {
  const onHome = { wifi: { status: 'connected', networkId: HOME.id }, rule: HOME };

  assert.equal(decide(input({ ...onHome, vpnStatus: 'connected' })).action, 'disconnect');
  assert.equal(decide(input({ ...onHome, vpnStatus: 'disconnected' })).action, 'none');
  // Connected again by the user: automation is paused and leaves it on.
  assert.equal(decide(input({ ...onHome, vpnStatus: 'connected', paused: true })).action, 'none');
});

test('treats an unnamed network like a non-auto network', () => {
  const unnamed = { wifi: { status: 'connected', networkId: 'router:aa:bb:cc:dd:ee:99' }, rule: null, vpnStatus: 'connected' };

  assert.equal(decide(input(unnamed)).action, 'disconnect');
});

test('does nothing when off, paused, busy, off Wi-Fi, or network unidentified', () => {
  const cases = [
    { enabled: false },
    { paused: true },
    { vpnStatus: 'connecting' },
    { vpnStatus: 'disconnecting' },
    { wifi: { status: 'disconnected', networkId: null } },
    { wifi: { status: 'connected', networkId: null } }
  ];

  for (const overrides of cases) {
    assert.equal(decide(input(overrides)).action, 'none', JSON.stringify(overrides));
  }
});
