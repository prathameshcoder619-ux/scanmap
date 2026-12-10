import dns from 'node:dns/promises';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import { promisify } from 'node:util';
import { COMMON_PORTS, PROFILE_PORTS, lookupVendor } from './oui.ts';

const execFileAsync = promisify(execFile);

export type ScanProfile = 'quick' | 'standard' | 'deep' | 'custom';

export interface OpenPortResult {
  port: number;
  protocol: 'tcp';
  state: 'open';
  service: string;
  description: string;
  category: string;
  banner?: string;
  rttMs: number;
}

export interface DiscoveredHost {
  ip: string;
  hostname?: string;
  mac?: string;
  vendor?: string;
  osGuess: string;
  deviceType: 'router' | 'server' | 'workstation' | 'phone' | 'iot' | 'printer' | 'unknown';
  latencyMs: number;
  openPorts: OpenPortResult[];
  scannedPortCount: number;
  state: 'up';
  source: 'tcp-probe' | 'arp-cache' | 'local-interface';
}

export interface NetworkInterfaceSummary {
  name: string;
  address: string;
  netmask: string;
  cidr: string;
  mac: string;
  internal: boolean;
}

export interface ArpNeighbor {
  ip: string;
  mac: string;
  iface: string;
  vendor?: string;
  state: string;
}

export interface WifiNetwork {
  ssid: string;
  bssid: string;
  channel?: number;
  frequencyMhz?: number;
  band: '2.4 GHz' | '5 GHz' | '6 GHz' | 'Unknown';
  signalDbm?: number;
  signalPercent: number;
  security: string;
  inUse?: boolean;
}

export interface NearbyWifiResponse {
  supported: boolean;
  source: 'termux' | 'nmcli' | 'iwlist' | 'cloud-container';
  reason?: string;
  networks: WifiNetwork[];
  scannedAt: string;
}

export interface NetworkContextInfo {
  hostname: string;
  platform: string;
  interfaces: NetworkInterfaceSummary[];
  suggestedTarget: string;
  dnsServers: string[];
  hasNativeNmap: boolean;
  arpNeighbors: ArpNeighbor[];
}

function ipToLong(ip: string): number {
  const parts = ip.split('.').map(Number);
  return (((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]) >>> 0;
}

function longToIp(num: number): string {
  return [
    (num >>> 24) & 255,
    (num >>> 16) & 255,
    (num >>> 8) & 255,
    num & 255,
  ].join('.');
}

function isValidIPv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => {
    if (!/^\d{1,3}$/.test(part)) return false;
    const n = Number(part);
    return n >= 0 && n <= 255;
  });
}

function netmaskToPrefix(netmask: string): number {
  if (!isValidIPv4(netmask)) return 24;
  const num = ipToLong(netmask);
  let bits = 0;
  for (let i = 31; i >= 0; i--) {
    if ((num & (1 << i)) !== 0) bits++;
    else break;
  }
  return bits;
}

function computeCidrNetwork(ip: string, netmask: string): string {
  const prefix = Math.max(24, netmaskToPrefix(netmask));
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  const netAddr = (ipToLong(ip) & mask) >>> 0;
  return `${longToIp(netAddr)}/${prefix}`;
}

export async function checkBinary(cmd: string): Promise<boolean> {
  try {
    await execFileAsync('which', [cmd], { timeout: 1500 });
    return true;
  } catch {
    return false;
  }
}

export async function readArpNeighbors(): Promise<ArpNeighbor[]> {
  const neighbors: ArpNeighbor[] = [];
  // Linux /proc/net/arp first
  try {
    const raw = await fs.readFile('/proc/net/arp', 'utf8');
    const lines = raw.trim().split('\n').slice(1);
    for (const line of lines) {
      const cols = line.trim().split(/\s+/);
      if (cols.length >= 6) {
        const ip = cols[0];
        const flags = cols[2];
        const mac = cols[3];
        const iface = cols[5];
        if (mac && mac !== '00:00:00:00:00:00') {
          neighbors.push({
            ip,
            mac: mac.toUpperCase(),
            iface,
            vendor: lookupVendor(mac),
            state: flags === '0x2' ? 'REACHABLE' : 'STALE',
          });
        }
      }
    }
    if (neighbors.length > 0) return neighbors;
  } catch {
    // Fallback below
  }

  try {
    const { stdout } = await execFileAsync('ip', ['neigh', 'show'], { timeout: 1500 });
    for (const line of stdout.trim().split('\n')) {
      const m = line.match(/^(\d+\.\d+\.\d+\.\d+)\s+dev\s+(\S+)\s+lladdr\s+([0-9a-fA-F:]+)\s+(\S+)/);
      if (m) {
        neighbors.push({
          ip: m[1],
          iface: m[2],
          mac: m[3].toUpperCase(),
          vendor: lookupVendor(m[3]),
          state: m[4],
        });
      }
    }
  } catch {
    // No ip neigh available
  }

  return neighbors;
}

export async function getNetworkContext(): Promise<NetworkContextInfo> {
  const rawIfaces = os.networkInterfaces();
  const interfaces: NetworkInterfaceSummary[] = [];

  for (const [name, addrs] of Object.entries(rawIfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family === 'IPv4') {
        interfaces.push({
          name,
          address: addr.address,
          netmask: addr.netmask,
          cidr: addr.internal ? '127.0.0.1/32' : computeCidrNetwork(addr.address, addr.netmask),
          mac: addr.mac ? addr.mac.toUpperCase() : '00:00:00:00:00:00',
          internal: addr.internal,
        });
      }
    }
  }

  const externalIface = interfaces.find(
    (i) => !i.internal && !i.address.startsWith('169.254.')
  );
  const suggestedTarget = externalIface ? externalIface.cidr : 'scanme.nmap.org';
  const [hasNativeNmap, arpNeighbors] = await Promise.all([
    checkBinary('nmap'),
    readArpNeighbors(),
  ]);

  return {
    hostname: os.hostname(),
    platform: `${os.platform()} ${os.arch()}`,
    interfaces,
    suggestedTarget,
    dnsServers: dns.getServers(),
    hasNativeNmap,
    arpNeighbors,
  };
}

export async function scanNearbyWifi(): Promise<NearbyWifiResponse> {
  const now = new Date().toISOString();

  // 1. Termux Android API (`termux-wifi-scaninfo`)
  if (await checkBinary('termux-wifi-scaninfo')) {
    try {
      const { stdout } = await execFileAsync('termux-wifi-scaninfo', [], { timeout: 6000 });
      const parsed = JSON.parse(stdout) as Array<{
        bssid?: string;
        ssid?: string;
        capabilities?: string;
        frequency_mhz?: number;
        rssi?: number;
      }>;
      const networks: WifiNetwork[] = parsed
        .map((item) => {
          const rssi = typeof item.rssi === 'number' ? item.rssi : -80;
          const freq = item.frequency_mhz ?? 2412;
          const band: WifiNetwork['band'] =
            freq >= 5925 ? '6 GHz' : freq >= 4900 ? '5 GHz' : '2.4 GHz';
          const channel =
            freq >= 5000
              ? Math.round((freq - 5000) / 5)
              : freq === 2484
                ? 14
                : Math.round((freq - 2407) / 5);
          const pct = Math.max(0, Math.min(100, 2 * (rssi + 100)));
          const caps = item.capabilities || '';
          const security = caps.includes('SAE')
            ? 'WPA3'
            : caps.includes('WPA2')
              ? 'WPA2'
              : caps.includes('WPA')
                ? 'WPA'
                : caps.includes('WEP')
                  ? 'WEP'
                  : 'Open';
          return {
            ssid: item.ssid || '(Hidden Network)',
            bssid: (item.bssid || '00:00:00:00:00:00').toUpperCase(),
            channel,
            frequencyMhz: freq,
            band,
            signalDbm: rssi,
            signalPercent: pct,
            security,
          };
        })
        .sort((a, b) => (b.signalDbm ?? -100) - (a.signalDbm ?? -100));

      return { supported: true, source: 'termux', networks, scannedAt: now };
    } catch {
      // Continue to next probe
    }
  }

  // 2. Linux NetworkManager (`nmcli`)
  if (await checkBinary('nmcli')) {
    try {
      const { stdout } = await execFileAsync(
        'nmcli',
        ['-t', '-f', 'IN-USE,SSID,BSSID,CHAN,FREQ,SIGNAL,SECURITY', 'dev', 'wifi', 'list'],
        { timeout: 6000 }
      );
      const networks: WifiNetwork[] = [];
      for (const line of stdout.trim().split('\n')) {
        if (!line) continue;
        // BSSID contains escaped colons `\:` in nmcli terse output
        const normalized = line.replace(/\\:/g, '::COLON::');
        const parts = normalized.split(':').map((p) => p.replace(/::COLON::/g, ':'));
        if (parts.length >= 7) {
          const [inUse, ssid, bssid, chanStr, freqStr, sigStr, security] = parts;
          const freq = parseInt(freqStr, 10) || 2412;
          const pct = Math.max(0, Math.min(100, parseInt(sigStr, 10) || 0));
          const rssi = Math.round(pct / 2 - 100);
          networks.push({
            ssid: ssid || '(Hidden Network)',
            bssid: bssid.toUpperCase(),
            channel: parseInt(chanStr, 10) || undefined,
            frequencyMhz: freq,
            band: freq >= 5925 ? '6 GHz' : freq >= 4900 ? '5 GHz' : '2.4 GHz',
            signalDbm: rssi,
            signalPercent: pct,
            security: security || 'Open',
            inUse: inUse === '*',
          });
        }
      }
      if (networks.length > 0) {
        return {
          supported: true,
          source: 'nmcli',
          networks: networks.sort((a, b) => b.signalPercent - a.signalPercent),
          scannedAt: now,
        };
      }
    } catch {
      // No wireless device managed by nmcli
    }
  }

  return {
    supported: false,
    source: 'cloud-container',
    reason:
      'Raw 802.11 Wi-Fi radio scanning requires hardware access not exposed inside cloud containers or browser sandboxes. Run NetSweep locally via Termux on Android or on a Linux device to view live nearby SSIDs, BSSIDs, channels, and signal dBm.',
    networks: [],
    scannedAt: now,
  };
}

export async function resolveTargets(rawTarget: string): Promise<{
  label: string;
  ips: string[];
  hostnameMap: Record<string, string>;
}> {
  const target = rawTarget.trim();
  if (!target || target.length > 120) {
    throw new Error('Enter a valid IPv4 address, hostname, or /24–/30 CIDR range.');
  }
  if (!/^[a-zA-Z0-9._-]+(\/\d{1,2})?$/.test(target)) {
    throw new Error('Target contains invalid characters.');
  }

  // CIDR expansion (supports /24 through /32)
  if (target.includes('/')) {
    const [ipPart, prefixStr] = target.split('/');
    const prefix = Number(prefixStr);
    if (!isValidIPv4(ipPart) || Number.isNaN(prefix) || prefix < 24 || prefix > 32) {
      throw new Error('CIDR range must be a valid IPv4 subnet between /24 and /32 (max 256 hosts).');
    }
    const hostBits = 32 - prefix;
    const count = 1 << hostBits;
    const mask = prefix === 0 ? 0 : (~0 << hostBits) >>> 0;
    const base = (ipToLong(ipPart) & mask) >>> 0;
    const ips: string[] = [];
    if (prefix === 32) {
      ips.push(ipPart);
    } else if (prefix === 31) {
      ips.push(longToIp(base), longToIp(base + 1));
    } else {
      for (let i = 1; i < count - 1; i++) {
        ips.push(longToIp(base + i));
      }
    }
    return { label: `${longToIp(base)}/${prefix}`, ips, hostnameMap: {} };
  }

  // Single IPv4
  if (isValidIPv4(target)) {
    return { label: target, ips: [target], hostnameMap: {} };
  }

  // Hostname resolution
  const lookupResult = await dns.lookup(target, { family: 4 });
  return {
    label: target,
    ips: [lookupResult.address],
    hostnameMap: { [lookupResult.address]: target },
  };
}

export async function probeTcpPort(
  ip: string,
  port: number,
  timeoutMs = 750,
  grabBanner = true
): Promise<{ open: boolean; rttMs: number; banner?: string }> {
  const start = performance.now();
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    let banner = '';
    let probeSent = false;

    const finish = (open: boolean) => {
      if (settled) return;
      settled = true;
      const rttMs = Math.max(1, Math.round(performance.now() - start));
      socket.destroy();
      resolve({
        open,
        rttMs,
        banner: banner.trim() ? banner.trim().slice(0, 140) : undefined,
      });
    };

    socket.setTimeout(timeoutMs);

    socket.once('connect', () => {
      if (!grabBanner) {
        finish(true);
        return;
      }
      // For HTTP-like ports send a minimal HEAD request to elicit Server header
      if ([80, 3000, 5000, 8000, 8008, 8080, 8081, 8888, 9000, 9090].includes(port)) {
        probeSent = true;
        socket.write(`HEAD / HTTP/1.0\r\nHost: ${ip}\r\nConnection: close\r\n\r\n`);
      }
      // Short banner collection window
      setTimeout(() => finish(true), 240);
    });

    socket.on('data', (chunk) => {
      const text = chunk.toString('utf8').replace(/[\r\n]+/g, ' | ');
      banner += text;
      if (probeSent && banner.length > 40) {
        const serverMatch = banner.match(/Server:\s*([^|]+)/i);
        if (serverMatch) {
          banner = `HTTP ${serverMatch[1].trim()}`;
        } else {
          const statusMatch = banner.match(/HTTP\/\d\.\d\s+\d+[^|]*/i);
          banner = statusMatch ? statusMatch[0].trim() : banner.slice(0, 90);
        }
        finish(true);
      }
    });

    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));

    socket.connect(port, ip);
  });
}

function inferDeviceProfile(
  openPorts: OpenPortResult[],
  vendor?: string,
  hostname?: string
): { osGuess: string; deviceType: DiscoveredHost['deviceType'] } {
  const ports = new Set(openPorts.map((p) => p.port));
  const banners = openPorts.map((p) => p.banner || '').join(' ').toLowerCase();
  const v = (vendor || '').toLowerCase();
  const h = (hostname || '').toLowerCase();

  if (ports.has(631) || ports.has(9100) || h.includes('printer') || h.includes('hp') || h.includes('epson')) {
    return { osGuess: 'Embedded Print Server', deviceType: 'printer' };
  }
  if (ports.has(554) || ports.has(1883) || ports.has(8008) || v.includes('espressif') || v.includes('sonos') || v.includes('roku') || v.includes('philips')) {
    return { osGuess: 'Embedded / IoT Firmware', deviceType: 'iot' };
  }
  if ((ports.has(53) && (ports.has(80) || ports.has(443) || ports.has(8080))) || v.includes('ubiquiti') || v.includes('tp-link') || v.includes('netgear') || v.includes('linksys')) {
    return { osGuess: 'Router / Gateway OS', deviceType: 'router' };
  }
  if (ports.has(3389) || (ports.has(445) && ports.has(135))) {
    return { osGuess: 'Windows NT / Desktop', deviceType: 'workstation' };
  }
  if (ports.has(548) || v.includes('apple') || h.includes('iphone') || h.includes('macbook')) {
    if (h.includes('iphone') || h.includes('ipad')) {
      return { osGuess: 'Apple iOS / iPadOS', deviceType: 'phone' };
    }
    return { osGuess: 'Apple macOS / Darwin', deviceType: 'workstation' };
  }
  if (v.includes('samsung') || v.includes('xiaomi') || h.includes('android') || h.includes('galaxy') || h.includes('pixel')) {
    return { osGuess: 'Android Mobile OS', deviceType: 'phone' };
  }
  if (banners.includes('ubuntu') || banners.includes('debian') || banners.includes('openssh')) {
    return { osGuess: 'Linux (OpenSSH / Server)', deviceType: 'server' };
  }
  if (ports.has(22) || ports.has(3306) || ports.has(5432) || ports.has(6379) || ports.has(27017) || ports.has(443)) {
    return { osGuess: 'Linux / Unix Host', deviceType: 'server' };
  }
  if (ports.has(80) || ports.has(8080)) {
    return { osGuess: 'Web Appliance / HTTP Host', deviceType: 'iot' };
  }
  return { osGuess: 'Unknown OS', deviceType: 'unknown' };
}

export async function scanSingleHost(
  ip: string,
  ports: number[],
  knownHostname?: string,
  arpMap?: Map<string, ArpNeighbor>,
  timeoutMs = 700,
  grabBanners = true
): Promise<DiscoveredHost | null> {
  const openPorts: OpenPortResult[] = [];
  const concurrency = 18;
  let index = 0;

  async function worker() {
    while (index < ports.length) {
      const port = ports[index++];
      const res = await probeTcpPort(ip, port, timeoutMs, grabBanners);
      if (res.open) {
        const meta = COMMON_PORTS[port] || {
          port,
          service: 'unknown',
          description: `TCP Port ${port}`,
          category: 'infra',
        };
        openPorts.push({
          port,
          protocol: 'tcp',
          state: 'open',
          service: meta.service,
          description: meta.description,
          category: meta.category,
          banner: res.banner,
          rttMs: res.rttMs,
        });
      }
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, ports.length) }, () => worker());
  await Promise.all(workers);

  const arp = arpMap?.get(ip);
  if (openPorts.length === 0 && !arp) {
    return null;
  }

  openPorts.sort((a, b) => a.port - b.port);

  let hostname = knownHostname;
  if (!hostname) {
    try {
      const ptr = await Promise.race([
        dns.reverse(ip),
        new Promise<string[]>((_, rej) => setTimeout(() => rej(new Error('timeout')), 450)),
      ]);
      if (ptr && ptr.length > 0) hostname = ptr[0];
    } catch {
      // No PTR record
    }
  }

  const avgLatency =
    openPorts.length > 0
      ? Math.round(openPorts.reduce((sum, p) => sum + p.rttMs, 0) / openPorts.length)
      : 1;
  const vendor = arp?.vendor || lookupVendor(arp?.mac);
  const { osGuess, deviceType } = inferDeviceProfile(openPorts, vendor, hostname);

  return {
    ip,
    hostname,
    mac: arp?.mac,
    vendor,
    osGuess,
    deviceType,
    latencyMs: avgLatency,
    openPorts,
    scannedPortCount: ports.length,
    state: 'up',
    source: openPorts.length > 0 ? 'tcp-probe' : 'arp-cache',
  };
}

export function getPortsForProfile(profile: ScanProfile, customPorts?: string): number[] {
  if (profile === 'custom' && customPorts) {
    const parsed = customPorts
      .split(/[,\s]+/)
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 65535);
    const unique = Array.from(new Set(parsed)).slice(0, 100);
    if (unique.length > 0) return unique.sort((a, b) => a - b);
  }
  if (profile === 'deep') return PROFILE_PORTS.deep;
  if (profile === 'standard') return PROFILE_PORTS.standard;
  return PROFILE_PORTS.quick;
}

export async function runDnsDiagnostics(query: string) {
  const clean = query.trim();
  if (!clean || !/^[a-zA-Z0-9._-]+$/.test(clean)) {
    throw new Error('Enter a valid domain name or IPv4 address.');
  }
  const start = performance.now();
  const isIp = isValidIPv4(clean);

  const settle = async <T>(fn: () => Promise<T>): Promise<T | null> => {
    try {
      return await fn();
    } catch {
      return null;
    }
  };

  if (isIp) {
    const ptr = await settle(() => dns.reverse(clean));
    return {
      query: clean,
      type: 'ip' as const,
      durationMs: Math.round(performance.now() - start),
      records: { ptr: ptr || [] },
    };
  }

  const [a, aaaa, mx, txt, ns] = await Promise.all([
    settle(() => dns.resolve4(clean)),
    settle(() => dns.resolve6(clean)),
    settle(() => dns.resolveMx(clean)),
    settle(() => dns.resolveTxt(clean)),
    settle(() => dns.resolveNs(clean)),
  ]);

  return {
    query: clean,
    type: 'domain' as const,
    durationMs: Math.round(performance.now() - start),
    records: {
      a: a || [],
      aaaa: aaaa || [],
      mx: mx || [],
      txt: (txt || []).map((chunks) => chunks.join('')),
      ns: ns || [],
    },
  };
}
