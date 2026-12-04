
const { execute } = require('../utils/exec');

const TUNNEL_INTERFACE_PATTERN = /^(utun|tun|tap|ppp|wg)\d*$/i;

function isLinkLocalOrLocal(value) {
  const normalized = value.toLowerCase();

  return (
    normalized.startsWith('127.') ||
    normalized.startsWith('169.254.') ||
    normalized.startsWith('224.') ||
    normalized.startsWith('239.') ||
    normalized.startsWith('255.') ||
    normalized.startsWith('fe80:') ||
    normalized.startsWith('ff') ||
    normalized === '::1' ||
    normalized === 'localhost' ||
    normalized.startsWith('link#')
  );
}

function isRelevantRoute(destination, gateway) {
  if (
    isLinkLocalOrLocal(destination) ||
    isLinkLocalOrLocal(gateway)
  ) {
    return false;
  }

  return true;
}

function parseTunnelInterfaces(output) {
  return output
    .trim()
    .split(/\s+/)
    .filter((name) => TUNNEL_INTERFACE_PATTERN.test(name));
}

function parseRoutes(output, tunnelInterfaces) {
  const interfaces = new Set(tunnelInterfaces);

  return output
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .filter((parts) => {
      if (parts.length < 4) {
        return false;
      }

      const [destination, gateway, , networkInterface] = parts;

      return (
        interfaces.has(networkInterface) &&
        isRelevantRoute(destination, gateway)
      );
    })
    .map((parts) => ({
      destination: parts[0],
      gateway: parts[1],
      flags: parts[2],
      interface: parts[3]
    }));
}

/**
 * Total bytes received and sent on the given interfaces, from `netstat -ibn`.
 * Only each interface's <Link#> line is counted (the others repeat it). Its
 * Address column is empty, so the counters are read from the end of the line:
 * ... Ibytes Opkts Oerrs Obytes Coll.
 */
function parseTraffic(output, interfaces) {
  const wanted = new Set(interfaces);
  const totals = { received: 0, sent: 0 };

  output.split('\n').forEach((line) => {
    const parts = line.trim().split(/\s+/);

    if (wanted.has(parts[0]) && parts[2]?.startsWith('<Link#')) {
      totals.received += Number(parts[parts.length - 5]) || 0;
      totals.sent += Number(parts[parts.length - 2]) || 0;
    }
  });

  return totals;
}

class NetworkInspector {
  /** Byte totals of the VPN interfaces, for the speed graph. */
  async readTraffic(interfaces) {
    const { stdout } = await execute('/usr/sbin/netstat', ['-ibn']);
    return parseTraffic(stdout, interfaces);
  }

  async inspect() {
    const [interfaceResult, ipv4Result, ipv6Result] = await Promise.all([
      execute('/sbin/ifconfig', ['-l']),
      execute('/usr/sbin/netstat', ['-rn', '-f', 'inet']),
      execute('/usr/sbin/netstat', ['-rn', '-f', 'inet6'])
    ]);

    const tunnelInterfaces = parseTunnelInterfaces(interfaceResult.stdout);

    const routes = [
      ...parseRoutes(ipv4Result.stdout, tunnelInterfaces),
      ...parseRoutes(ipv6Result.stdout, tunnelInterfaces)
    ];

    const activeInterfaces = [
      ...new Set(routes.map((route) => route.interface))
    ];

    return {
      inspectedAt: new Date().toISOString(),
      tunnelInterfaces,
      activeInterfaces,
      routes,
      hasVPNRoutes: routes.length > 0
    };
  }
}

module.exports = NetworkInspector;
module.exports.parseTraffic = parseTraffic;
