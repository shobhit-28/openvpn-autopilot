const test = require('node:test');
const assert = require('node:assert/strict');
const { parseTraffic } = require('../../src/services/network-inspector');

const NETSTAT = `Name       Mtu   Network       Address            Ipkts Ierrs     Ibytes    Opkts Oerrs     Obytes  Coll
en0        1500  <Link#14>   aa:bb:cc:dd:ee:ff   900000     0  999999999   500000     0  888888888     0
utun1      1500  <Link#19>                            0     0          0        1     0         80     0
utun4      1500  <Link#22>                         4150     0    1970210     2320     0     822432     0
utun4      1500  10.8/24       10.8.0.50           4150     -    1970210     2320     -     822432     -
utun4      1500  fe80::5e9b: fe80:16::5e9b:a6f     4150     -    1970210     2320     -     822432     -`;

test('counts only the link line of the VPN interfaces', () => {
  assert.deepEqual(parseTraffic(NETSTAT, ['utun4']), { received: 1970210, sent: 822432 });
});

test('adds up several VPN interfaces and ignores the others', () => {
  assert.deepEqual(parseTraffic(NETSTAT, ['utun4', 'utun1']), { received: 1970210, sent: 822512 });
});

test('returns zero when the interface is missing', () => {
  assert.deepEqual(parseTraffic(NETSTAT, ['utun9']), { received: 0, sent: 0 });
});
