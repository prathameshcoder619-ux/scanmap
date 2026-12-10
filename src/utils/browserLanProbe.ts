import type { DiscoveredHost } from '../types/network';

export interface BrowserProbeReport {
  hosts: DiscoveredHost[];
  probedCount: number;
  blockedByMixedContent: boolean;
  durationMs: number;
}

const COMMON_GATEWAYS_AND_SUBNET_OFFSETS = [1, 2, 10, 20, 50, 100, 101, 150, 200, 254];

/**
 * Probes local IPv4 addresses directly from the user's phone browser using
 * HTTP timing side-channel. On HTTPS origins, browsers may block private HTTP
 * requests (mixed-content / Private Network Access), which we detect cleanly
 * and surface honestly rather than fabricating results.
 */
export async function probeBrowserLan(
  subnetPrefix: string,
  onProgress?: (done: number, total: number) => void,
  signal?: AbortSignal
): Promise<BrowserProbeReport> {
  const start = performance.now();
  const cleanPrefix = subnetPrefix.replace(/\.$/, '');
  const targets = COMMON_GATEWAYS_AND_SUBNET_OFFSETS.map((last) => `${cleanPrefix}.${last}`);
  const hosts: DiscoveredHost[] = [];
  let blockedCount = 0;
  let completed = 0;

  // Test up to 5 targets concurrently
  const concurrency = 5;
  let idx = 0;

  async function probeIp(ip: string) {
    if (signal?.aborted) return;
    const t0 = performance.now();
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 900);

    const onAbort = () => ctrl.abort();
    signal?.addEventListener('abort', onAbort, { once: true });

    try {
      await fetch(`http://${ip}:80/favicon.ico`, {
        mode: 'no-cors',
        cache: 'no-store',
        signal: ctrl.signal,
      });
      const rtt = Math.max(1, Math.round(performance.now() - t0));
      hosts.push({
        ip,
        osGuess: ip.endsWith('.1') || ip.endsWith('.254') ? 'Router / Gateway HTTP' : 'Local LAN Web Host',
        deviceType: ip.endsWith('.1') || ip.endsWith('.254') ? 'router' : 'iot',
        latencyMs: rtt,
        openPorts: [
          {
            port: 80,
            protocol: 'tcp',
            state: 'open',
            service: 'http',
            description: 'Local HTTP Endpoint (Browser Probe)',
            category: 'web',
            rttMs: rtt,
          },
        ],
        scannedPortCount: 1,
        state: 'up',
        source: 'browser-lan',
      });
    } catch (err) {
      const elapsed = performance.now() - t0;
      const isTimeout = err instanceof DOMException && err.name === 'AbortError';
      // In Chromium, an instant (<35ms) TypeError when hosted on https:// usually indicates
      // Mixed Content / Private Network Access policy blocking before leaving the NIC,
      // whereas a LAN RST takes ~10-120ms depending on Wi-Fi. Track rapid rejections.
      if (!isTimeout && elapsed < 12 && window.location.protocol === 'https:') {
        blockedCount++;
      }
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      completed++;
      onProgress?.(completed, targets.length);
    }
  }

  async function worker() {
    while (idx < targets.length) {
      if (signal?.aborted) break;
      const ip = targets[idx++];
      await probeIp(ip);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  return {
    hosts: hosts.sort((a, b) => a.latencyMs - b.latencyMs),
    probedCount: completed,
    blockedByMixedContent: blockedCount >= targets.length - 1 && hosts.length === 0,
    durationMs: Math.round(performance.now() - start),
  };
}
