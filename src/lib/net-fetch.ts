let configured = false;

/**
 * Configures Node.js networking so fetch() prefers IPv4 and avoids Happy Eyeballs
 * 250ms multi-family connect timeouts on networks where IPv6 is unreachable.
 */
export function ensureIpv4FastFetch(): void {
  if (configured) return;
  configured = true;

  if (typeof process === 'undefined' || !process.versions?.node) {
    return;
  }

  try {
    // Dynamic require avoids bundling Node built-ins into client bundles
    const dns = eval('require')('node:dns') as typeof import('node:dns');
    const net = eval('require')('node:net') as typeof import('node:net');
    if (typeof dns.setDefaultResultOrder === 'function') {
      dns.setDefaultResultOrder('ipv4first');
    }
    if (typeof net.setDefaultAutoSelectFamily === 'function') {
      net.setDefaultAutoSelectFamily(false);
    }
  } catch {
    // Ignore in restricted runtimes
  }
}
