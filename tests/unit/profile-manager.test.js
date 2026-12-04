const test = require('node:test');
const assert = require('node:assert/strict');
const ProfileManager = require('../../src/services/profile-manager');

class FakeSettings {
  constructor() {
    this.data = {};
  }

  get(section) {
    return { ...(this.data[section] || {}) };
  }

  update(section, values) {
    this.data[section] = { ...this.data[section], ...values };
    return this.get(section);
  }
}

function setup() {
  const settings = new FakeSettings();
  const provider = {
    name: 'Fake VPN',
    listProfiles: async () => [
      { id: '1', name: 'client-us.ovpn', host: 'us.example.com' },
      { id: '2', name: 'client-eu.ovpn', host: 'eu.example.com' }
    ]
  };
  return { manager: new ProfileManager({ provider, settings }), settings };
}

const byId = (state, id) => state.profiles.find((profile) => profile.id === id);

test('a profile can get a name only Autopilot shows, and lose it again', async () => {
  const { manager, settings } = setup();
  await manager.refresh();
  manager.select('1');

  let state = manager.rename('1', '  Work   US ');
  assert.equal(byId(state, '1').name, 'Work US');
  assert.equal(byId(state, '1').originalName, 'client-us.ovpn');
  assert.equal(state.selected.name, 'Work US');
  assert.equal(byId(state, '2').name, 'client-eu.ovpn');

  // Kept across a refresh from the VPN client.
  state = await manager.refresh();
  assert.equal(byId(state, '1').name, 'Work US');

  state = manager.rename('1', '');
  assert.equal(byId(state, '1').name, 'client-us.ovpn');
  assert.deepEqual(settings.get('vpn').names, {});
});

test('renaming rejects unknown profiles and long names', async () => {
  const { manager } = setup();
  await manager.refresh();

  assert.throws(() => manager.rename('9', 'x'), /not found/);
  assert.throws(() => manager.rename('1', 'x'.repeat(51)), /at most 50/);
});
