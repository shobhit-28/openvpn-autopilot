
const EventEmitter = require('events');
const dns = require('dns');
const fs = require('fs');
const path = require('path');
const PRESETS = require('../../config/exclusion-presets');
const DNSProxy = require('./dns-proxy');
const { JSONStore } = require('../utils/storage');
const { createLogger } = require('../utils/logger');
const { execute } = require('../utils/exec');

const log = createLogger('exclusions');

const DNS_PORT = 53535;
const CHECK_TIMEOUT = 10000;
const MAX_ROUTES = 4000;
const MAX_CUSTOM = 200;
const ROUTE_BATCH = 400;
const DOMAIN_PATTERN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$/;

/** True if a looked-up hostname belongs to an excluded domain (or a subdomain). */
function matchesDomain(name, domain) {
  return name === domain || name.endsWith(`.${domain}`);
}

/**
 * Turns what a user types ("https://www.Example.com/watch", "*.example.com")
 * into a domain such as "example.com". Throws with a readable message.
 */
function normalizeDomain(input) {
  let value = String(input || '').trim().toLowerCase();

  if (!value) {
    throw new Error('Enter a website, e.g. netflix.com');
  }

  if (/^[a-z][a-z0-9+.-]*:\/\//.test(value)) {
    try {
      value = new URL(value).hostname;
    } catch {
      throw new Error('That address could not be read.');
    }
  }

  value = value
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/^\*\./, '')
    .replace(/^www\./, '')
    .replace(/\.$/, '');

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(value)) {
    throw new Error('Enter a website name, not an IP address.');
  }

  if (!DOMAIN_PATTERN.test(value)) {
    throw new Error(`"${input}" is not a valid website name.`);
  }

  return value;
}

/**
 * Sends chosen websites outside the VPN.
 *
 *  - /etc/resolver files (written by the root helper) send DNS lookups for the
 *    excluded domains, subdomains included, to a local DNS proxy.
 *  - The proxy asks the Wi-Fi network's own DNS server and, before answering,
 *    routes each returned IPv4 address via the Wi-Fi gateway, outside the VPN.
 *  - When the Wi-Fi gateway changes, existing routes are moved to the new one.
 *  - On quit, everything is removed again. Routes left behind by a crash are
 *    cleaned up at the next start.
 *
 * Settings (exclusions.json): { enabled, presets: { [id]: boolean }, custom: [domain], paused: [domain] }
 * Websites in paused stay in the list but are not excluded.
 * Presets the user never touched follow their enabledByDefault value.
 */
class ExclusionManager extends EventEmitter {
  constructor({ helper, wifiMonitor, directory }) {
    super();

    this.helper = helper;
    this.wifiMonitor = wifiMonitor;
    this.store = new JSONStore(path.join(directory, 'exclusions.json'), {
      enabled: true,
      presets: {},
      custom: [],
      paused: []
    });
    this.routesFile = path.join(directory, 'exclusion-routes.json');

    this.helperStatus = 'checking';
    this.active = false;
    this.error = null;
    this.routes = new Map(); // ip -> gateway
    this.routeNames = new Map(); // ip -> hostname it was looked up for
    this.gateway = null;
    this.checks = new Map(); // service id or website -> { state, id }
    this.checkId = 0;
    this.queue = Promise.resolve();
    this.persistTimer = null;

    this.proxy = new DNSProxy({
      port: DNS_PORT,
      getUpstreams: () => this.upstreams(),
      onAddresses: (addresses, name) => this.routeAddresses(addresses, name)
    });

    this.proxy.on('error', (error) => log.warn('DNS proxy error', { error: error.message }));
    this.state = this.buildState();
  }

  // ---------------------------------------------------------------------------
  // Settings
  // ---------------------------------------------------------------------------

  get enabled() {
    return this.store.get('enabled') !== false;
  }

  /** A preset is on if the user switched it on, or by default if never touched. */
  isPresetEnabled(preset) {
    const choice = (this.store.get('presets') || {})[preset.id];
    return typeof choice === 'boolean' ? choice : Boolean(preset.enabledByDefault);
  }

  domains() {
    const domains = new Set();

    for (const preset of PRESETS) {
      if (this.isPresetEnabled(preset)) {
        preset.domains.forEach((domain) => domains.add(domain));
      }
    }

    this.activeCustom().forEach((domain) => domains.add(domain));

    return [...domains].sort();
  }

  /** The user's websites that are switched on. */
  activeCustom() {
    const paused = this.store.get('paused') || [];
    return (this.store.get('custom') || []).filter((domain) => !paused.includes(domain));
  }

  async setPreset(id, enabled) {
    if (!PRESETS.some((preset) => preset.id === id)) {
      throw new Error('Unknown service.');
    }

    this.store.set('presets', { ...this.store.get('presets'), [id]: Boolean(enabled) });
    await this.applyDomains();
    return this.publish();
  }

  async addCustom(input) {
    const domain = normalizeDomain(input);
    const custom = this.store.get('custom') || [];

    if (custom.includes(domain)) {
      throw new Error(`${domain} is already excluded.`);
    }

    if (custom.length >= MAX_CUSTOM) {
      throw new Error(`You can exclude at most ${MAX_CUSTOM} websites.`);
    }

    this.store.set('custom', [...custom, domain].sort());
    await this.applyDomains();
    return this.publish();
  }

  async setCustomEnabled(domain, enabled) {
    if (!(this.store.get('custom') || []).includes(domain)) {
      throw new Error(`${domain} is not in your websites.`);
    }

    const paused = (this.store.get('paused') || []).filter((item) => item !== domain);
    this.store.set('paused', enabled ? paused : [...paused, domain]);
    await this.applyDomains();
    return this.publish();
  }

  async removeCustom(domain) {
    this.store.set('custom', (this.store.get('custom') || []).filter((item) => item !== domain));
    this.store.set('paused', (this.store.get('paused') || []).filter((item) => item !== domain));
    await this.applyDomains();
    return this.publish();
  }

  async setEnabled(enabled) {
    this.store.set('enabled', Boolean(enabled));

    if (enabled) {
      await this.activate();
    } else {
      await this.deactivate();
    }

    return this.publish();
  }

  // ---------------------------------------------------------------------------
  // Helper setup
  // ---------------------------------------------------------------------------

  async installHelper() {
    await this.helper.install();
    this.helperStatus = 'installed';

    if (this.enabled) {
      await this.activate();
    }

    return this.publish();
  }

  async uninstallHelper() {
    await this.deactivate();
    await this.helper.uninstall();
    this.helperStatus = 'missing';
    return this.publish();
  }

  // ---------------------------------------------------------------------------
  // Lifecycle
  // ---------------------------------------------------------------------------

  async start() {
    this.wifiMonitor.on('state-changed', (state) => {
      this.handleWiFi(state).catch((error) => log.warn('Gateway update failed', { error: error.message }));
    });

    this.helperStatus = await this.helper.status();

    if (this.helperStatus === 'installed') {
      await this.cleanupLeftoverRoutes();

      if (this.enabled) {
        await this.activate();
      }
    }

    return this.publish();
  }

  /** Removes everything from the system (called on quit). */
  async shutdown() {
    if (this.helperStatus !== 'installed') {
      return;
    }

    log.info('Quitting: removing exclusions', { routes: this.routes.size });
    await this.deactivate();

    // The app exits right after this, before the delayed save in
    // persistRoutes would run; the routes are gone, so drop the list now.
    clearTimeout(this.persistTimer);

    if (!this.routes.size) {
      fs.rmSync(this.routesFile, { force: true });
    }

    log.info('Cleaned up on quit', { routesLeft: this.routes.size });
  }

  async activate() {
    if (this.helperStatus !== 'installed') {
      this.publish();
      return;
    }

    try {
      await this.proxy.start();
      this.active = true;
      this.error = null;
      this.gateway = this.wifiMonitor.getState().routerIP || null;
      await this.routeUpstreams();
      await this.applyDomains();
      log.info('Exclusions active', { domains: this.domains().length });
    } catch (error) {
      this.error = error.message;
      log.error('Could not activate exclusions', { error: error.message });
    }

    this.publish();
  }

  async deactivate() {
    this.active = false;
    this.checks.clear();

    if (this.helperStatus === 'installed') {
      try {
        await this.helperRun(['resolver-sync', String(DNS_PORT)]);
        await this.removeAllRoutes();
        await this.helperRun(['flush-dns']);
      } catch (error) {
        log.warn('Cleanup failed', { error: error.message });
      }
    }

    this.proxy.stop();
    this.publish();
  }

  /** Points macOS DNS for the current domain list at the proxy. */
  async applyDomains() {
    if (!this.active) {
      return;
    }

    const domains = this.domains();
    await this.helperRun(['resolver-sync', String(DNS_PORT), ...domains]);
    await this.removeStaleRoutes(domains);
    // Forget cached answers that went through the VPN's DNS.
    await this.helperRun(['flush-dns']);
    log.info('Resolver files updated', { count: domains.length });
    this.checkEntries();
  }

  // ---------------------------------------------------------------------------
  // Self-check
  // ---------------------------------------------------------------------------

  /** Enabled services and websites, each with the domain used to check it. */
  entries() {
    const presets = PRESETS
      .filter((preset) => this.isPresetEnabled(preset))
      .map((preset) => ({ key: preset.id, domain: preset.domains[0] }));
    const custom = this.activeCustom().map((domain) => ({ key: domain, domain }));
    return [...presets, ...custom];
  }

  /** Checks each newly enabled entry; forgets checks for removed ones. */
  checkEntries() {
    const entries = this.entries();
    const keys = new Set(entries.map((entry) => entry.key));

    [...this.checks.keys()].filter((key) => !keys.has(key)).forEach((key) => this.checks.delete(key));

    entries
      .filter((entry) => !this.checks.has(entry.key))
      .forEach((entry) => {
        this.verify(entry).catch((error) => log.warn('Check failed', { domain: entry.domain, error: error.message }));
      });
  }

  /**
   * Looks the site up the way a browser would (through macOS, so through the
   * proxy, which adds the route) and confirms macOS now sends it via Wi-Fi.
   */
  async verify({ key, domain }) {
    const id = ++this.checkId;
    this.checks.set(key, { state: 'checking', id });
    this.publish();

    let ok = false;

    for (const name of [domain, `www.${domain}`]) {
      const addresses = await this.resolve(name).catch(() => []);

      if (addresses.length) {
        const wifiInterface = this.wifiMonitor.getState().interface;
        ok = Boolean(wifiInterface) && await this.routeInterface(addresses[0]) === wifiInterface;
        break;
      }
    }

    // Ignore the result if the entry was switched off (or re-checked) meanwhile.
    if (this.checks.get(key)?.id !== id) {
      return;
    }

    this.checks.set(key, { state: ok ? 'ok' : 'failed', id });
    log.info('Checked excluded site', { domain, ok });
    this.publish();
  }

  /** IPv4 addresses for a name, via the macOS resolver. */
  resolve(name) {
    const lookup = dns.promises.lookup(name, { all: true, family: 4 })
      .then((results) => results.map((result) => result.address));
    const timeout = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Lookup timed out')), CHECK_TIMEOUT).unref?.();
    });
    return Promise.race([lookup, timeout]);
  }

  /** The network interface macOS uses to reach an address. */
  async routeInterface(ip) {
    const { stdout } = await execute('/sbin/route', ['-n', 'get', ip]);
    return stdout.match(/interface:\s*(\S+)/)?.[1] || null;
  }

  // ---------------------------------------------------------------------------
  // Routes
  // ---------------------------------------------------------------------------

  /** Runs helper commands one at a time. */
  helperRun(args) {
    const run = this.queue.then(() => this.helper.run(args));
    this.queue = run.catch(() => {});
    return run;
  }

  upstreams() {
    const wifi = this.wifiMonitor.getState();
    const servers = wifi.dnsServers?.length ? wifi.dnsServers : [wifi.routerIP].filter(Boolean);
    return servers.length ? servers : ['1.1.1.1'];
  }

  /** The DNS servers themselves must be reached outside the VPN too. */
  async routeUpstreams() {
    const wifi = this.wifiMonitor.getState();
    const external = (wifi.dnsServers || []).filter((ip) => ip !== wifi.routerIP);

    if (external.length) {
      await this.routeAddresses(external, 'dns');
    }
  }

  async routeAddresses(addresses, name) {
    const gateway = this.gateway;

    if (!this.active || !gateway) {
      return;
    }

    const pending = addresses.filter((ip) => this.routes.get(ip) !== gateway && ip !== gateway);

    if (!pending.length) {
      return;
    }

    await this.helperRun(['route-add', gateway, ...pending]);

    for (const ip of pending) {
      this.routes.delete(ip); // Re-insert so the Map stays oldest-first.
      this.routes.set(ip, gateway);
    }

    addresses.forEach((ip) => this.routeNames.set(ip, name));

    log.info('Routed outside the VPN', { name, count: pending.length });

    await this.evictOldRoutes();
    this.persistRoutes();
    this.publish();
  }

  async evictOldRoutes() {
    const excess = this.routes.size - MAX_ROUTES;

    if (excess <= 0) {
      return;
    }

    const oldest = [...this.routes.keys()].slice(0, excess);
    await this.deleteRoutes(oldest);
  }

  async deleteRoutes(addresses) {
    for (let i = 0; i < addresses.length; i += ROUTE_BATCH) {
      await this.helperRun(['route-delete', ...addresses.slice(i, i + ROUTE_BATCH)]);
    }

    addresses.forEach((ip) => {
      this.routes.delete(ip);
      this.routeNames.delete(ip);
    });
    this.persistRoutes();
  }

  /**
   * Removes routes for sites that are no longer excluded. An address shared
   * with a site that still is gets routed again on that site's next lookup.
   */
  async removeStaleRoutes(domains) {
    const covered = (name) => name === 'dns'
      || domains.some((domain) => matchesDomain(name, domain));
    const stale = [...this.routes.keys()].filter((ip) => !covered(this.routeNames.get(ip) || ''));

    if (stale.length) {
      await this.deleteRoutes(stale);
      log.info('Removed routes for sites no longer excluded', { count: stale.length });
    }
  }

  async removeAllRoutes() {
    await this.deleteRoutes([...this.routes.keys()]);
    this.publish();
  }

  async handleWiFi(state) {
    const gateway = state.status === 'connected' ? state.routerIP || null : null;

    if (gateway === this.gateway) {
      return;
    }

    const previous = this.gateway;
    this.gateway = gateway;

    if (!this.active || !this.routes.size) {
      if (this.active && gateway) {
        await this.routeUpstreams();
      }
      return;
    }

    const addresses = [...this.routes.keys()];
    log.info('Wi-Fi gateway changed; moving routes', { previous, gateway, count: addresses.length });

    if (!gateway) {
      // Off Wi-Fi: remove routes but remember the addresses for later.
      for (let i = 0; i < addresses.length; i += ROUTE_BATCH) {
        await this.helperRun(['route-delete', ...addresses.slice(i, i + ROUTE_BATCH)]);
      }
      addresses.forEach((ip) => this.routes.set(ip, null));
      return;
    }

    for (let i = 0; i < addresses.length; i += ROUTE_BATCH) {
      await this.helperRun(['route-add', gateway, ...addresses.slice(i, i + ROUTE_BATCH)]);
    }

    addresses.forEach((ip) => this.routes.set(ip, gateway));
    await this.routeUpstreams();
    this.persistRoutes();
  }

  /** Saves routed addresses so a crash does not leave them behind forever. */
  persistRoutes() {
    clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      try {
        fs.writeFileSync(this.routesFile, JSON.stringify([...this.routes.keys()]));
      } catch (error) {
        log.warn('Could not save routes', { error: error.message });
      }
    }, 1000);
    this.persistTimer.unref?.();
  }

  async cleanupLeftoverRoutes() {
    let leftovers = [];

    try {
      leftovers = JSON.parse(fs.readFileSync(this.routesFile, 'utf8'));
    } catch {
      return;
    }

    const valid = leftovers.filter((ip) => /^\d{1,3}(\.\d{1,3}){3}$/.test(ip));

    if (valid.length) {
      log.info('Removing routes left from a previous run', { count: valid.length });

      for (let i = 0; i < valid.length; i += ROUTE_BATCH) {
        await this.helperRun(['route-delete', ...valid.slice(i, i + ROUTE_BATCH)]).catch(() => {});
      }
    }

    fs.rmSync(this.routesFile, { force: true });
  }

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------

  getState() {
    return this.state;
  }

  buildState() {
    const domains = this.domains();
    const check = (key) => this.checks.get(key)?.state || null;

    let status;
    let message;

    if (this.helperStatus === 'checking') {
      status = 'checking';
      message = 'Checking setup...';
    } else if (this.helperStatus !== 'installed') {
      status = 'setup-required';
      message = this.helperStatus === 'outdated'
        ? 'The system helper needs an update. Click Set up to update it.'
        : 'One-time setup needed: Autopilot needs administrator access to send sites outside the VPN.';
    } else if (!this.enabled) {
      status = 'off';
      message = 'Exclusions are off. All traffic goes through the VPN.';
    } else if (this.error) {
      status = 'error';
      message = this.error;
    } else if (!domains.length) {
      status = 'active';
      message = 'Choose services or add websites to send them outside the VPN.';
    } else {
      status = 'active';
      message = `${domains.length} domain${domains.length === 1 ? '' : 's'} excluded. ${this.routes.size} address${this.routes.size === 1 ? '' : 'es'} currently routed outside the VPN.`;
    }

    return {
      status,
      message,
      enabled: this.enabled,
      helper: this.helperStatus,
      presets: PRESETS.map((preset) => ({
        id: preset.id,
        name: preset.name,
        enabled: this.isPresetEnabled(preset),
        domains: preset.domains,
        check: check(preset.id)
      })),
      custom: this.store.get('custom') || [],
      paused: this.store.get('paused') || [],
      customChecks: Object.fromEntries((this.store.get('custom') || []).map((domain) => [domain, check(domain)])),
      routedCount: this.routes.size
    };
  }

  publish() {
    const next = this.buildState();

    if (JSON.stringify(next) !== JSON.stringify(this.state)) {
      this.state = next;
      this.emit('state-changed', this.state);
    }

    return this.state;
  }
}

module.exports = ExclusionManager;
module.exports.normalizeDomain = normalizeDomain;
