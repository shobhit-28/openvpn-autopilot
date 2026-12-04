
// Minimal DNS wire-format helpers: just enough to read the question of a
// query and the A records of a response, and to build an empty answer.

const TYPE = {
  A: 1,
  CNAME: 5,
  AAAA: 28,
  HTTPS: 65
};

/**
 * Reads a (possibly compressed) domain name.
 * @returns {{name: string, next: number}} next = offset after the name in place
 */
function readName(buffer, offset) {
  const labels = [];
  let position = offset;
  let next = -1;
  let jumps = 0;

  while (true) {
    if (position >= buffer.length) {
      throw new Error('Name runs past the end of the message');
    }

    const length = buffer[position];

    if (length === 0) {
      position += 1;
      break;
    }

    // Compression pointer: two bytes, top bits 11.
    if ((length & 0xc0) === 0xc0) {
      if (position + 1 >= buffer.length) {
        throw new Error('Truncated name pointer');
      }

      if (++jumps > 32) {
        throw new Error('Name pointer loop');
      }

      if (next === -1) {
        next = position + 2;
      }

      position = ((length & 0x3f) << 8) | buffer[position + 1];
      continue;
    }

    if (length > 63 || position + 1 + length > buffer.length) {
      throw new Error('Invalid label');
    }

    labels.push(buffer.toString('latin1', position + 1, position + 1 + length));
    position += 1 + length;
  }

  return {
    name: labels.join('.').toLowerCase(),
    next: next === -1 ? position : next
  };
}

/**
 * @returns {{id: number, name: string, type: number, questionEnd: number}}
 */
function parseQuery(buffer) {
  if (buffer.length < 12) {
    throw new Error('Message too short');
  }

  const questions = buffer.readUInt16BE(4);

  if (questions !== 1) {
    throw new Error('Expected exactly one question');
  }

  const { name, next } = readName(buffer, 12);

  if (next + 4 > buffer.length) {
    throw new Error('Truncated question');
  }

  return {
    id: buffer.readUInt16BE(0),
    name,
    type: buffer.readUInt16BE(next),
    questionEnd: next + 4
  };
}

/**
 * Returns the IPv4 addresses (A records) in a response's answer section,
 * with their TTLs.
 * @returns {Array<{address: string, ttl: number}>}
 */
function parseAnswers(buffer) {
  if (buffer.length < 12) {
    throw new Error('Message too short');
  }

  const questions = buffer.readUInt16BE(4);
  const answers = buffer.readUInt16BE(6);
  let position = 12;

  for (let i = 0; i < questions; i += 1) {
    position = readName(buffer, position).next + 4;
  }

  const records = [];

  for (let i = 0; i < answers; i += 1) {
    position = readName(buffer, position).next;

    if (position + 10 > buffer.length) {
      throw new Error('Truncated record');
    }

    const type = buffer.readUInt16BE(position);
    const ttl = buffer.readUInt32BE(position + 4);
    const length = buffer.readUInt16BE(position + 8);
    const dataStart = position + 10;

    if (dataStart + length > buffer.length) {
      throw new Error('Truncated record data');
    }

    if (type === TYPE.A && length === 4) {
      records.push({
        address: Array.from(buffer.subarray(dataStart, dataStart + 4)).join('.'),
        ttl
      });
    }

    position = dataStart + length;
  }

  return records;
}

/**
 * Builds a successful response with no answers for a query (used to hide
 * IPv6 and HTTPS records of excluded sites so clients use IPv4, which is the
 * address family Autopilot routes outside the VPN).
 */
function buildEmptyResponse(query) {
  const { id, questionEnd } = parseQuery(query);
  const header = Buffer.alloc(12);

  header.writeUInt16BE(id, 0);
  // QR=1, opcode copied, RD copied, RA=1, RCODE=0.
  header.writeUInt16BE(0x8000 | (query.readUInt16BE(2) & 0x7900) | 0x0080, 2);
  header.writeUInt16BE(1, 4);

  return Buffer.concat([header, query.subarray(12, questionEnd)]);
}

/**
 * Builds an answer that gives the addresses directly under the name asked
 * for, without the CNAME chain the server returned. macOS caches a CNAME
 * chain and, once the addresses expire, looks up the chain's last name
 * itself. That name (e.g. e123.akamaiedge.net) is not an excluded domain, so
 * the lookup would go through the VPN's DNS and return addresses that are
 * not routed outside the VPN. Without the chain, every refresh comes back
 * here.
 * @param {Buffer} query
 * @param {Array<{address: string, ttl: number}>} records
 */
function buildAddressResponse(query, records) {
  const response = buildEmptyResponse(query);
  // The shortest lifetime in the original answer, so nothing is kept longer.
  const ttl = Math.min(...records.map((record) => record.ttl));

  response.writeUInt16BE(records.length, 6);

  const answers = records.map(({ address }) => {
    const record = Buffer.alloc(16);
    record.writeUInt16BE(0xc00c, 0); // Name: pointer to the question.
    record.writeUInt16BE(TYPE.A, 2);
    record.writeUInt16BE(1, 4); // Class IN.
    record.writeUInt32BE(ttl, 6);
    record.writeUInt16BE(4, 10);
    address.split('.').forEach((octet, index) => record.writeUInt8(Number(octet), 12 + index));
    return record;
  });

  return Buffer.concat([response, ...answers]);
}

/** Builds a SERVFAIL response (upstream unreachable). */
function buildFailureResponse(query) {
  const response = buildEmptyResponse(query);
  response.writeUInt16BE(response.readUInt16BE(2) | 0x0002, 2);
  return response;
}

module.exports = {
  TYPE,
  parseQuery,
  parseAnswers,
  buildEmptyResponse,
  buildAddressResponse,
  buildFailureResponse
};
