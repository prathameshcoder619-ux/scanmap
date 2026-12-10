import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getNetworkContext,
  getPortsForProfile,
  readArpNeighbors,
  resolveTargets,
  runDnsDiagnostics,
  scanNearbyWifi,
  scanSingleHost,
} from './server/scanner.ts';
import type { ScanProfile } from './server/scanner.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());

// Local network interfaces, ARP neighbor cache, and scanner capabilities
app.get('/api/network/info', async (_req: Request, res: Response) => {
  try {
    const info = await getNetworkContext();
    res.json(info);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to inspect network' });
  }
});

// Nearby Wi-Fi scan (Termux / Linux nmcli when available, honest fallback in cloud container)
app.get('/api/wifi/nearby', async (_req: Request, res: Response) => {
  try {
    const wifi = await scanNearbyWifi();
    res.json(wifi);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Wi-Fi scan failed' });
  }
});

// Public WAN IP, ISP, ASN lookup for the client's request
app.get('/api/network/wan', async (req: Request, res: Response) => {
  try {
    const forwarded = req.headers['x-forwarded-for'];
    const rawIp = Array.isArray(forwarded)
      ? forwarded[0]
      : typeof forwarded === 'string'
        ? forwarded.split(',')[0].trim()
        : '';

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const targetPath =
      rawIp && !rawIp.startsWith('127.') && !rawIp.startsWith('::1')
        ? `https://ipwho.is/${encodeURIComponent(rawIp)}`
        : 'https://ipwho.is/';

    const resp = await fetch(targetPath, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) {
      throw new Error(`WAN lookup returned ${resp.status}`);
    }
    const data = (await resp.json()) as {
      success?: boolean;
      ip?: string;
      city?: string;
      region?: string;
      country?: string;
      connection?: { asn?: number; org?: string; isp?: string };
    };
    res.json({
      ip: data.ip || rawIp || 'Unknown',
      city: data.city,
      region: data.region,
      country: data.country,
      isp: data.connection?.isp || data.connection?.org,
      asn: data.connection?.asn ? `AS${data.connection.asn}` : undefined,
    });
  } catch (err) {
    res.json({
      ip: 'Unavailable',
      error: err instanceof Error ? err.message : 'Could not fetch WAN metadata',
    });
  }
});

// Streaming Server-Sent Events Nmap-style scan endpoint
app.get('/api/scan/stream', async (req: Request, res: Response) => {
  const target = String(req.query.target || '').trim();
  const profileParam = String(req.query.profile || 'quick') as ScanProfile;
  const customPorts = String(req.query.ports || '');
  const timeoutMs = Math.min(2000, Math.max(250, Number(req.query.timeoutMs) || 650));

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let aborted = false;
  req.on('close', () => {
    aborted = true;
  });

  const sendEvent = (event: string, data: unknown) => {
    if (aborted) return;
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const resolved = await resolveTargets(target);
    const ports = getPortsForProfile(profileParam, customPorts);
    const arpList = await readArpNeighbors();
    const arpMap = new Map(arpList.map((n) => [n.ip, n]));

    const total = resolved.ips.length;
    const startedAt = Date.now();
    sendEvent('start', {
      label: resolved.label,
      totalHosts: total,
      portCount: ports.length,
      ports,
      startedAt,
    });

    // For multi-host CIDR scans, probe hosts concurrently in batches of 16
    const batchSize = total > 1 ? 16 : 1;
    let completed = 0;
    let discoveredCount = 0;

    for (let i = 0; i < resolved.ips.length; i += batchSize) {
      if (aborted) break;
      const batch = resolved.ips.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (ip) => {
          if (aborted) return;
          const host = await scanSingleHost(
            ip,
            ports,
            resolved.hostnameMap[ip],
            arpMap,
            total > 16 ? Math.min(timeoutMs, 550) : timeoutMs,
            total <= 32 || profileParam !== 'quick'
          );
          completed++;
          if (host) {
            discoveredCount++;
            sendEvent('host', host);
          }
          sendEvent('progress', {
            completed,
            total,
            discoveredCount,
            currentIp: ip,
          });
        })
      );
    }

    sendEvent('done', {
      label: resolved.label,
      totalHosts: total,
      discoveredCount,
      durationMs: Date.now() - startedAt,
      aborted,
    });
  } catch (err) {
    sendEvent('scan-error', {
      message: err instanceof Error ? err.message : 'Scan failed',
    });
  } finally {
    res.end();
  }
});

// Single-host port & DNS utilities
app.post('/api/tools/probe', async (req: Request, res: Response) => {
  try {
    const target = String(req.body?.target || '').trim();
    const customPorts = String(req.body?.ports || '');
    const resolved = await resolveTargets(target);
    const ip = resolved.ips[0];
    const ports = getPortsForProfile(customPorts ? 'custom' : 'standard', customPorts);
    const arpList = await readArpNeighbors();
    const arpMap = new Map(arpList.map((n) => [n.ip, n]));
    const result = await scanSingleHost(ip, ports, resolved.hostnameMap[ip], arpMap, 850, true);
    res.json({
      target: resolved.label,
      ip,
      host: result || {
        ip,
        hostname: resolved.hostnameMap[ip],
        osGuess: 'Filtered / No Open TCP Ports',
        deviceType: 'unknown',
        latencyMs: 0,
        openPorts: [],
        scannedPortCount: ports.length,
        state: 'up',
        source: 'tcp-probe',
      },
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Probe failed' });
  }
});

app.get('/api/tools/dns', async (req: Request, res: Response) => {
  try {
    const query = String(req.query.query || '').trim();
    const result = await runDnsDiagnostics(query);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'DNS lookup failed' });
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist'));

  if (isProd) {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NetSweep server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
