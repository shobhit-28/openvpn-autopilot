
const dgram = require('dgram');
const EventEmitter = require('events');
const {
  TYPE,
  parseQuery,
  parseAnswers,
  buildEmptyResponse,
  buildAddressResponse,
  buildFailureResponse
} = require('../utils/dns-message');

const UPSTREAM_TIMEOUT = 2500;

/**
 * A tiny DNS forwarder on 127.0.0.1. macOS sends it lookups for excluded
 * domains only (via /etc/resolver files). For each lookup it:
 *   1. asks the Wi-Fi network's own DNS server (outside the VPN),
 *   2. lets the caller route the returned IPv4 addresses outside the VPN
 *      (onAddresses) BEFORE answering, so the first connection already
 *      bypasses the VPN,
 *   3. answers with just the addresses, under the name asked for (no CNAME
 *      chain; see buildAddressResponse). IPv6 and HTTPS records are answered
 *      empty, so apps connect over IPv4, the address family that is routed.
 */
class DNSProxy extends EventEmitter {
  /**
   * @param {object} options
   * @param {number} options.port
   * @param {() => string[]} options.getUpstreams DNS servers to forward to
   * @param {(addresses: string[], name: string) => Promise<void>} options.onAddresses
   * @param {number} [options.upstreamPort] For tests; DNS servers listen on 53.
   */
  constructor({ port, getUpstreams, onAddresses, upstreamPort = 53 }) {
    super();

    this.port = port;
    this.upstreamPort = upstreamPort;
    this.getUpstreams = getUpstreams;
    this.onAddresses = onAddresses;
    this.socket = null;
    this.stats = { queries: 0, failures: 0 };
  }

  get running() {
    return Boolean(this.socket);
  }

  start() {
    if (this.socket) {
      return Promise.resolve();
    }

    return new Promise((resolve, reject) => {
      const socket = dgram.createSocket('udp4');

      socket.once('error', (error) => {
        this.socket = null;
        reject(error.code === 'EADDRINUSE'
          ? new Error(`Port ${this.port} is already in use by another program.`)
          : error);
      });

      socket.on('message', (message, remote) => {
        this.handle(message, remote).catch((error) => this.emit('error', error));
      });

      socket.bind(this.port, '127.0.0.1', () => {
        socket.removeAllListeners('error');
        socket.on('error', (error) => this.emit('error', error));
        this.socket = socket;
        resolve();
      });
    });
  }

  stop() {
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
  }

  reply(buffer, remote) {
    this.socket?.send(buffer, remote.port, remote.address);
  }

  async handle(message, remote) {
    let query;

    try {
      query = parseQuery(message);
    } catch {
      return; // Not a query we understand; drop it.
    }

    this.stats.queries += 1;

    if (query.type === TYPE.AAAA || query.type === TYPE.HTTPS) {
      this.reply(buildEmptyResponse(message), remote);
      return;
    }

    const response = await this.forward(message);

    if (!response) {
      this.stats.failures += 1;
      this.reply(buildFailureResponse(message), remote);
      return;
    }

    if (query.type === TYPE.A) {
      try {
        const records = parseAnswers(response);
        const addresses = [...new Set(records.map((record) => record.address))];

        if (addresses.length) {
          await this.onAddresses(addresses, query.name);
          this.reply(buildAddressResponse(message, records), remote);
          return;
        }
      } catch (error) {
        this.emit('error', error);
      }
    }

    this.reply(response, remote);
  }

  /** Sends the query to each upstream in turn until one answers. */
  async forward(message) {
    const id = message.readUInt16BE(0);

    for (const upstream of this.getUpstreams()) {
      const response = await this.ask(upstream, message, id);

      if (response) {
        return response;
      }
    }

    return null;
  }

  ask(upstream, message, id) {
    return new Promise((resolve) => {
      const socket = dgram.createSocket('udp4');
      let done = false;

      const finish = (value) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        socket.close();
        resolve(value);
      };

      const timer = setTimeout(() => finish(null), UPSTREAM_TIMEOUT);

      socket.on('error', () => finish(null));
      socket.on('message', (response) => {
        if (response.length >= 12 && response.readUInt16BE(0) === id) {
          finish(response);
        }
      });

      socket.send(message, this.upstreamPort, upstream, (error) => {
        if (error) finish(null);
      });
    });
  }
}

module.exports = DNSProxy;
