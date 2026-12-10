import React, { useState } from 'react';
import { Check, Copy, Play, Search, Terminal } from 'lucide-react';
import type { DiscoveredHost, DnsDiagnosticsResult } from '../types/network';

interface PortToolsViewProps {
  onSelectHost: (host: DiscoveredHost) => void;
  onRunInRadar: (target: string) => void;
}

const PORT_PRESETS = [
  { label: 'Web', ports: '80, 443, 3000, 8000, 8080, 8443' },
  { label: 'Remote', ports: '22, 23, 3389, 5900' },
  { label: 'Databases', ports: '3306, 5432, 6379, 9200, 27017' },
  { label: 'IoT & Media', ports: '554, 631, 1883, 5000, 8008, 9000, 32400' },
];

export const PortToolsView: React.FC<PortToolsViewProps> = ({
  onSelectHost,
  onRunInRadar,
}) => {
  // Single-host port probe state
  const [probeTarget, setProbeTarget] = useState('scanme.nmap.org');
  const [probePorts, setProbePorts] = useState('22, 80, 443, 8080, 9929, 31337');
  const [probing, setProbing] = useState(false);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [probeResult, setProbeResult] = useState<DiscoveredHost | null>(null);

  // DNS tool state
  const [dnsQuery, setDnsQuery] = useState('cloudflare.com');
  const [dnsLoading, setDnsLoading] = useState(false);
  const [dnsError, setDnsError] = useState<string | null>(null);
  const [dnsResult, setDnsResult] = useState<DnsDiagnosticsResult | null>(null);

  // Nmap CLI builder state
  const [cliTarget, setCliTarget] = useState('192.168.1.0/24');
  const [flags, setFlags] = useState({
    serviceVersion: true,
    skipPing: false,
    fastTiming: true,
    osDetect: false,
    fastPorts: false,
  });
  const [copiedCmd, setCopiedCmd] = useState(false);

  const handlePortProbe = async (e: React.FormEvent) => {
    e.preventDefault();
    setProbing(true);
    setProbeError(null);
    try {
      const res = await fetch('/api/tools/probe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target: probeTarget, ports: probePorts }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Probe failed');
      setProbeResult(data.host);
    } catch (err) {
      setProbeError(err instanceof Error ? err.message : 'Probe failed');
    } finally {
      setProbing(false);
    }
  };

  const handleDnsLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setDnsLoading(true);
    setDnsError(null);
    try {
      const res = await fetch(`/api/tools/dns?query=${encodeURIComponent(dnsQuery.trim())}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'DNS lookup failed');
      setDnsResult(data);
    } catch (err) {
      setDnsError(err instanceof Error ? err.message : 'DNS lookup failed');
    } finally {
      setDnsLoading(false);
    }
  };

  const builtNmapCommand = [
    'nmap',
    flags.serviceVersion ? '-sV' : '',
    flags.osDetect ? '-O' : '',
    flags.skipPing ? '-Pn' : '',
    flags.fastTiming ? '-T4' : '',
    flags.fastPorts ? '-F' : '',
    cliTarget.trim() || '192.168.1.0/24',
  ]
    .filter(Boolean)
    .join(' ');

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(builtNmapCommand);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Custom TCP Port Probe */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Targeted port probe
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Inspect specific TCP ports and grab live service banners on any host.
          </p>
        </div>

        <form onSubmit={handlePortProbe} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Target IP or hostname
            </label>
            <input
              type="text"
              value={probeTarget}
              onChange={(e) => setProbeTarget(e.target.value)}
              placeholder="e.g. scanme.nmap.org or 1.1.1.1"
              className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 font-mono text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                TCP ports
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {PORT_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setProbePorts(preset.ports)}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={probePorts}
              onChange={(e) => setProbePorts(e.target.value)}
              placeholder="22, 80, 443"
              className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 font-mono text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <button
            type="submit"
            disabled={probing}
            className="w-full min-h-[48px] rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Play className="w-4 h-4" />
            {probing ? 'Probing ports...' : 'Run port probe'}
          </button>
        </form>

        {probeError && (
          <p className="text-sm text-rose-600 dark:text-rose-400">{probeError}</p>
        )}

        {probeResult && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                {probeResult.ip}
              </div>
              <button
                type="button"
                onClick={() => onSelectHost(probeResult)}
                className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
              >
                Full report
              </button>
            </div>
            {probeResult.openPorts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No open TCP ports responded in the selected list.
              </p>
            ) : (
              <div className="space-y-1.5">
                {probeResult.openPorts.map((p) => (
                  <div
                    key={p.port}
                    className="flex items-center justify-between text-xs font-mono py-1 border-b last:border-b-0 border-slate-200/70 dark:border-slate-800"
                  >
                    <span className="text-slate-900 dark:text-slate-100">
                      {p.port}/tcp · {p.service}
                    </span>
                    <span className="text-emerald-600 dark:text-emerald-400">
                      open · {p.rttMs} ms
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* DNS / Reverse PTR & Nmap Builder Column */}
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              DNS &amp; reverse PTR lookup
            </h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Resolve A, AAAA, MX, NS, TXT records or reverse IP hostnames.
            </p>
          </div>

          <form onSubmit={handleDnsLookup} className="flex gap-2">
            <input
              type="text"
              value={dnsQuery}
              onChange={(e) => setDnsQuery(e.target.value)}
              placeholder="domain.com or 8.8.8.8"
              aria-label="DNS query"
              className="flex-1 h-12 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 font-mono text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            <button
              type="submit"
              disabled={dnsLoading}
              className="min-h-[48px] px-4 rounded-xl bg-slate-900 dark:bg-sky-600 text-white text-sm font-medium inline-flex items-center gap-1.5 hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-4 h-4" />
              {dnsLoading ? 'Resolving' : 'Lookup'}
            </button>
          </form>

          {dnsError && (
            <p className="text-sm text-rose-600 dark:text-rose-400">{dnsError}</p>
          )}

          {dnsResult && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-2 text-xs font-mono">
              <div className="flex justify-between text-slate-500 dark:text-slate-400">
                <span>{dnsResult.query}</span>
                <span>{dnsResult.durationMs} ms</span>
              </div>
              {dnsResult.records.ptr && dnsResult.records.ptr.length > 0 && (
                <div>
                  <span className="text-slate-500">PTR: </span>
                  <span className="text-slate-900 dark:text-slate-100">
                    {dnsResult.records.ptr.join(', ')}
                  </span>
                </div>
              )}
              {dnsResult.records.a && dnsResult.records.a.length > 0 && (
                <div>
                  <span className="text-slate-500">A: </span>
                  <span className="text-slate-900 dark:text-slate-100">
                    {dnsResult.records.a.join(', ')}
                  </span>
                </div>
              )}
              {dnsResult.records.aaaa && dnsResult.records.aaaa.length > 0 && (
                <div className="break-all">
                  <span className="text-slate-500">AAAA: </span>
                  <span className="text-slate-900 dark:text-slate-100">
                    {dnsResult.records.aaaa.join(', ')}
                  </span>
                </div>
              )}
              {dnsResult.records.ns && dnsResult.records.ns.length > 0 && (
                <div>
                  <span className="text-slate-500">NS: </span>
                  <span className="text-slate-900 dark:text-slate-100">
                    {dnsResult.records.ns.join(', ')}
                  </span>
                </div>
              )}
              {dnsResult.records.mx && dnsResult.records.mx.length > 0 && (
                <div>
                  <span className="text-slate-500">MX: </span>
                  <span className="text-slate-900 dark:text-slate-100">
                    {dnsResult.records.mx.map((m) => `${m.priority} ${m.exchange}`).join(', ')}
                  </span>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Nmap Command Builder */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Terminal className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Nmap command builder
            </h2>
          </div>

          <input
            type="text"
            value={cliTarget}
            onChange={(e) => setCliTarget(e.target.value)}
            aria-label="Nmap CLI target"
            className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 font-mono text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />

          <div className="flex flex-wrap gap-2">
            {[
              { key: 'serviceVersion', label: '-sV Service versions' },
              { key: 'fastTiming', label: '-T4 Fast timing' },
              { key: 'skipPing', label: '-Pn Skip ping' },
              { key: 'osDetect', label: '-O OS detect' },
              { key: 'fastPorts', label: '-F Top 100 ports' },
            ].map((item) => {
              const k = item.key as keyof typeof flags;
              const active = flags[k];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setFlags((prev) => ({ ...prev, [k]: !prev[k] }))}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white dark:bg-sky-600'
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="rounded-xl bg-slate-950 text-slate-100 p-3.5 font-mono text-xs flex items-center justify-between gap-3">
            <span className="truncate">{builtNmapCommand}</span>
            <button
              type="button"
              onClick={copyCommand}
              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center gap-1.5 shrink-0"
            >
              {copiedCmd ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCmd ? 'Copied' : 'Copy'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => onRunInRadar(cliTarget.trim() || 'scanme.nmap.org')}
            className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            Run target in Radar scanner
          </button>
        </section>
      </div>
    </div>
  );
};
