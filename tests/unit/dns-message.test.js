
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  TYPE,
  parseQuery,
  parseAnswers,
  buildEmptyResponse,
  buildAddressResponse,
  buildFailureResponse
} = require('../../src/utils/dns-message');

function encodeName(name) {
  return Buffer.concat([
    ...name.split('.').map((label) => Buffer.concat([Buffer.from([label.length]), Buffer.from(label)])),
    Buffer.from([0])
  ]);
}

function buildQuery(name, type, id = 0x1234) {
  const header = Buffer.from([id >> 8, id & 0xff, 0x01, 0x00, 0, 1, 0, 0, 0, 0, 0, 0]);
  return Buffer.concat([header, encodeName(name), Buffer.from([0, type, 0, 1])]);
}

/** Response: www.example.com CNAME edge.example.net (compressed), then 2 A records. */
function buildResponse(id = 0x1234) {
  const question = Buffer.concat([encodeName('www.example.com'), Buffer.from([0, 1, 0, 1])]);
  const header = Buffer.from([id >> 8, id & 0xff, 0x81, 0x80, 0, 1, 0, 3, 0, 0, 0, 0]);
  const cnameTarget = encodeName('edge.example.net');
  const cname = Buffer.concat([
    Buffer.from([0xc0, 12]), // pointer to www.example.com
    Buffer.from([0, TYPE.CNAME, 0, 1, 0, 0, 0, 60, 0, cnameTarget.length]),
    cnameTarget
  ]);
  const cnameTargetOffset = 12 + question.length + 12;
  const a = (ip, ttl) => Buffer.concat([
    Buffer.from([0xc0, cnameTargetOffset]),
    Buffer.from([0, TYPE.A, 0, 1, 0, 0, 0, ttl, 0, 4]),
    Buffer.from(ip.split('.').map(Number))
  ]);

  return Buffer.concat([header, question, cname, a('203.0.113.10', 30), a('203.0.113.11', 40)]);
}

test('parses the question of a query', () => {
  const query = parseQuery(buildQuery('WWW.Netflix.com', TYPE.A, 7));
  assert.deepEqual({ id: query.id, name: query.name, type: query.type }, { id: 7, name: 'www.netflix.com', type: TYPE.A });
});

test('extracts A records, following compressed names and skipping CNAMEs', () => {
  assert.deepEqual(parseAnswers(buildResponse()), [
    { address: '203.0.113.10', ttl: 30 },
    { address: '203.0.113.11', ttl: 40 }
  ]);
});

test('builds an empty successful answer that echoes the question', () => {
  const query = buildQuery('netflix.com', TYPE.AAAA, 99);
  const response = buildEmptyResponse(query);

  assert.equal(response.readUInt16BE(0), 99);
  assert.equal(response.readUInt16BE(2) & 0x8000, 0x8000, 'is a response');
  assert.equal(response.readUInt16BE(2) & 0x000f, 0, 'NOERROR');
  assert.equal(response.readUInt16BE(6), 0, 'no answers');
  assert.equal(parseQuery(Buffer.concat([Buffer.from([0, 99, 1, 0]), response.subarray(4)])).name, 'netflix.com');
});

test('builds a SERVFAIL answer', () => {
  const response = buildFailureResponse(buildQuery('netflix.com', TYPE.A));
  assert.equal(response.readUInt16BE(2) & 0x000f, 2);
});

test('rejects malformed messages instead of crashing', () => {
  const loop = Buffer.concat([Buffer.from([0, 1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0]), Buffer.from([0xc0, 12])]);

  assert.throws(() => parseQuery(Buffer.alloc(5)));
  assert.throws(() => parseQuery(loop), /loop/);
  assert.throws(() => parseAnswers(buildResponse().subarray(0, 60)));
});

test('answers addresses under the name asked for, without the CNAME chain', () => {
  const query = buildQuery('www.example.com', TYPE.A, 0x1234);
  const response = buildAddressResponse(query, parseAnswers(buildResponse()));

  assert.equal(response.readUInt16BE(0), 0x1234);
  assert.equal(response.readUInt16BE(6), 2); // Two answers, no CNAME.
  assert.equal(parseQuery(response).name, 'www.example.com');
  // Both addresses, each with the shortest TTL of the original answer.
  assert.deepEqual(parseAnswers(response), [
    { address: '203.0.113.10', ttl: 30 },
    { address: '203.0.113.11', ttl: 30 }
  ]);
});
