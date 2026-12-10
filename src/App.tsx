import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronRight,
  Globe,
  History,
  Moon,
  Network,
  Play,
  Radar,
  Search,
  Server,
  Smartphone,
  Square,
  Sun,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { HistorySetupView } from './components/HistorySetupView';
import { HostDetailSheet } from './components/HostDetailSheet';
import { NearbyWifiView } from './components/NearbyWifiView';
import { PortToolsView } from './components/PortToolsView';
import { RadarTopology } from './components/RadarTopology';
import { useOnlineStatus } from './hooks/usePWAInstall';
import type {
  DiscoveredHost,
  NetworkContextInfo,
  ScanProfile,
  ScanSnapshot,
} from './types/network';

type AppTab = 'radar' | 'nearby' | 'tools' | 'history';

const HISTORY_STORAGE_KEY = 'netsweep_history_v1';
const THEME_STORAGE_KEY = 'netsweep_theme_v1';

export default function App() {
  const isOnline = useOnlineStatus();

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved) return saved === 'dark';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
  }, [darkMode]);

  const [activeTab, setActiveTab] = useState<AppTab>('radar');
  const [netInfo, setNetInfo] = useState<NetworkContextInfo | null>(null);
  const [target, setTarget] = useState('scanme.nmap.org');
  const [profile, setProfile] = useState<ScanProfile>('quick');

  // Active scan state
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [hosts, setHosts] = useState<DiscoveredHost[]>([]);
  const [progress, setProgress] = useState({
    completed: 0,
    total: 0,
    currentIp: '',
    label: '',
    durationMs: 0,
  });
  const [hostFilter, setHostFilter] = useState('');
  const [selectedHost, setSelectedHost] = useState<DiscoveredHost | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  // Local history
  const [history, setHistory] = useState<ScanSnapshot[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as ScanSnapshot[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, 20)));
    } catch {
      // Storage quota ignored
    }
  }, [history]);

  // Fetch local network context on mount
  useEffect(() => {
    fetch('/api/network/info')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: NetworkContextInfo | null) => {
        if (data) {
          setNetInfo(data);
        }
      })
      .catch(() => {
        // Offline or server unreachable
      });
  }, []);

  const stopScan = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    setScanning(false);
  }, []);

  const startScan = useCallback(
    (overrideTarget?: string) => {
      const scanTarget = (overrideTarget ?? target).trim();
      if (!scanTarget) {
        setScanError('Enter an IP address, hostname, or /24 subnet to scan.');
        return;
      }

      if (overrideTarget) {
        setTarget(overrideTarget);
      }

      stopScan();
      setScanError(null);
      setHosts([]);
      setScanning(true);
      setProgress({
        completed: 0,
        total: 1,
        currentIp: scanTarget,
        label: scanTarget,
        durationMs: 0,
      });

      const params = new URLSearchParams({
        target: scanTarget,
        profile,
      });
      const es = new EventSource(`/api/scan/stream?${params.toString()}`);
      eventSourceRef.current = es;

      const foundHosts: DiscoveredHost[] = [];
      let label = scanTarget;
      let totalHosts = 1;

      es.addEventListener('start', (evt) => {
        const payload = JSON.parse((evt as MessageEvent).data) as {
          label: string;
          totalHosts: number;
        };
        label = payload.label;
        totalHosts = payload.totalHosts;
        setProgress((prev) => ({
          ...prev,
          label: payload.label,
          total: payload.totalHosts,
        }));
      });

      es.addEventListener('host', (evt) => {
        const host = JSON.parse((evt as MessageEvent).data) as DiscoveredHost;
        foundHosts.push(host);
        setHosts((prev) => {
          const filtered = prev.filter((h) => h.ip !== host.ip);
          return [...filtered, host];
        });
      });

      es.addEventListener('progress', (evt) => {
        const payload = JSON.parse((evt as MessageEvent).data) as {
          completed: number;
          total: number;
          currentIp: string;
        };
        setProgress((prev) => ({
          ...prev,
          completed: payload.completed,
          total: payload.total,
          currentIp: payload.currentIp,
        }));
      });

      es.addEventListener('done', (evt) => {
        const payload = JSON.parse((evt as MessageEvent).data) as {
          durationMs: number;
          totalHosts: number;
        };
        setProgress((prev) => ({
          ...prev,
          completed: payload.totalHosts,
          total: payload.totalHosts,
          durationMs: payload.durationMs,
        }));
        setScanning(false);
        es.close();
        eventSourceRef.current = null;

        if (foundHosts.length > 0) {
          const snapshot: ScanSnapshot = {
            id: `${Date.now()}`,
            target: label,
            profile,
            timestamp: new Date().toISOString(),
            durationMs: payload.durationMs,
            totalProbed: totalHosts,
            hosts: [...foundHosts],
          };
          setHistory((prev) => [snapshot, ...prev].slice(0, 20));
        }
      });

      es.addEventListener('scan-error', (evt) => {
        const payload = JSON.parse((evt as MessageEvent).data) as { message: string };
        setScanError(payload.message);
        setScanning(false);
        es.close();
        eventSourceRef.current = null;
      });

      es.onerror = () => {
        setScanning((currentlyScanning) => {
          if (currentlyScanning) {
            setScanError('Scan stream interrupted. Check connectivity and try again.');
          }
          return false;
        });
        es.close();
        eventSourceRef.current = null;
      };
    },
    [profile, stopScan, target]
  );

  useEffect(() => {
    return () => {
      eventSourceRef.current?.close();
    };
  }, []);

  const filteredHosts = useMemo(() => {
    const q = hostFilter.trim().toLowerCase();
    if (!q) return hosts;
    return hosts.filter(
      (h) =>
        h.ip.toLowerCase().includes(q) ||
        (h.hostname || '').toLowerCase().includes(q) ||
        (h.vendor || '').toLowerCase().includes(q) ||
        h.osGuess.toLowerCase().includes(q) ||
        h.openPorts.some(
          (p) => String(p.port).includes(q) || p.service.toLowerCase().includes(q)
        )
    );
  }, [hostFilter, hosts]);

  const totalOpenPorts = useMemo(
    () => hosts.reduce((sum, h) => sum + h.openPorts.length, 0),
    [hosts]
  );

  const avgLatency = useMemo(() => {
    if (hosts.length === 0) return 0;
    return Math.round(hosts.reduce((sum, h) => sum + h.latencyMs, 0) / hosts.length);
  }, [hosts]);

  const quickTargets = useMemo(() => {
    const list: Array<{ label: string; value: string }> = [];
    if (netInfo?.suggestedTarget && netInfo.suggestedTarget !== 'scanme.nmap.org') {
      list.push({
        label: `Host subnet (${netInfo.suggestedTarget})`,
        value: netInfo.suggestedTarget,
      });
    }
    const defaults = [
      { label: 'scanme.nmap.org', value: 'scanme.nmap.org' },
      { label: '1.1.1.1', value: '1.1.1.1' },
    ];
    for (const item of defaults) {
      if (!list.some((existing) => existing.value === item.value)) {
        list.push(item);
      }
    }
    return list;
  }, [netInfo]);

  const navItems: Array<{ id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'radar', label: 'Radar Scan', icon: Radar },
    { id: 'nearby', label: 'Nearby Wi-Fi', icon: Wifi },
    { id: 'tools', label: 'Port Tools', icon: Wrench },
    { id: 'history', label: 'Saved & Setup', icon: History },
  ];

  const getHostIcon = (deviceType: DiscoveredHost['deviceType']) => {
    if (deviceType === 'phone') return Smartphone;
    if (deviceType === 'router') return Wifi;
    if (deviceType === 'server') return Server;
    return Globe;
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#090D16] dark:text-slate-100">
      {/* Top Bar: 52px mobile / clean 3-zone desktop contract */}
      <header className="sticky top-0 z-30 h-13 md:h-16 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto h-full px-4 md:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('radar')}
            className="text-lg font-display font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 text-left"
          >
            NetSweep
          </button>

          {/* Zone 2: Desktop Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6" aria-label="Main navigation">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? 'border-sky-600 text-slate-900 dark:border-sky-400 dark:text-white'
                      : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Contextual Action (Theme Toggle) */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors"
            >
              {darkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Offline Banner */}
      {!isOnline && (
        <div className="bg-amber-500 text-white px-4 py-2 text-xs font-medium flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4" />
          <span>Offline mode — viewing cached UI and saved scan history</span>
        </div>
      )}

      {/* Main Content Area (leaves bottom space for fixed mobile tab bar) */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 md:px-6 pt-5 pb-24 md:pb-12">
        {activeTab === 'radar' && (
          <div className="space-y-6">
            {/* Hero / Target Input & Profile Strip */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 md:p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                  <h1 className="text-xl md:text-2xl font-display font-bold text-slate-900 dark:text-slate-100 text-balance">
                    Network &amp; host discovery
                  </h1>
                  <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                    Scan any IPv4 host, domain, or /24 subnet for open TCP ports and service banners.
                  </p>
                </div>

                {/* Scan Profile Segmented Control */}
                <div
                  className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 self-start md:self-auto"
                  role="group"
                  aria-label="Scan profile"
                >
                  {(
                    [
                      { id: 'quick', label: 'Quick (8)' },
                      { id: 'standard', label: 'Service (22)' },
                      { id: 'deep', label: 'Deep (50)' },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setProfile(p.id)}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        profile === p.id
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Target Input + Primary CTA */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (scanning) stopScan();
                  else startScan();
                }}
                className="flex flex-col sm:flex-row gap-3"
              >
                <div className="flex-1 flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 h-12 focus-within:ring-2 focus-within:ring-sky-500">
                  <Network className="w-4 h-4 text-slate-400 mr-2.5 shrink-0" />
                  <input
                    type="text"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    placeholder="192.168.1.0/24 or scanme.nmap.org"
                    aria-label="Scan target IP, hostname, or CIDR"
                    className="w-full bg-transparent font-mono text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className={`min-h-[48px] px-6 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                    scanning
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-sky-600 hover:bg-sky-700 text-white'
                  }`}
                >
                  {scanning ? (
                    <>
                      <Square className="w-4 h-4 fill-current" />
                      Stop scan
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      Start scan
                    </>
                  )}
                </button>
              </form>

              {/* Quick target presets */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Presets:</span>
                {quickTargets.map((qt) => (
                  <button
                    key={qt.value}
                    type="button"
                    onClick={() => startScan(qt.value)}
                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-mono text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                  >
                    {qt.label}
                  </button>
                ))}
              </div>

              {/* Progress Bar */}
              {(scanning || progress.total > 0) && (
                <div className="pt-1 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono text-slate-500 dark:text-slate-400">
                    <span className="truncate">
                      {scanning
                        ? `Probing ${progress.currentIp || progress.label}...`
                        : `Scanned ${progress.total} host${progress.total === 1 ? '' : 's'} in ${(progress.durationMs / 1000).toFixed(2)}s`}
                    </span>
                    <span className="shrink-0">
                      {progress.completed}/{progress.total}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-sky-600 dark:bg-sky-400 transition-[width] duration-150"
                      style={{
                        width: `${
                          progress.total > 0
                            ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
                            : 0
                        }%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {scanError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300">
                  {scanError}
                </div>
              )}
            </section>

            {/* Primary 2-Column Workspace: Hosts List (7 cols) + Radar & Context (5 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Right Column on Mobile First? No, Radar summary first on desktop right, or top summary strip */}
              <div className="lg:col-span-5 lg:order-2 space-y-4">
                <RadarTopology
                  hosts={hosts}
                  scanning={scanning}
                  selectedIp={selectedHost?.ip}
                  onSelectHost={(h) => setSelectedHost(h)}
                  targetLabel={progress.label || target}
                />

                {/* Compact Metrics Strip */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Hosts up</div>
                    <div className="mt-1 text-xl font-display font-bold font-mono text-slate-900 dark:text-slate-100">
                      {hosts.length}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Open ports</div>
                    <div className="mt-1 text-xl font-display font-bold font-mono text-slate-900 dark:text-slate-100">
                      {totalOpenPorts}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5">
                    <div className="text-xs text-slate-500 dark:text-slate-400">Avg RTT</div>
                    <div className="mt-1 text-xl font-display font-bold font-mono text-slate-900 dark:text-slate-100">
                      {avgLatency} ms
                    </div>
                  </div>
                </div>

                {/* Detected Server Host Interfaces */}
                {netInfo && (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Scanner host interfaces
                      </h2>
                      <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {netInfo.hasNativeNmap ? 'nmap binary' : 'Node TCP engine'}
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {netInfo.interfaces
                        .filter((i) => !i.internal)
                        .slice(0, 3)
                        .map((iface) => (
                          <div
                            key={`${iface.name}-${iface.address}`}
                            className="py-2 flex items-center justify-between text-xs font-mono"
                          >
                            <span className="text-slate-700 dark:text-slate-200">
                              {iface.name} · {iface.address}
                            </span>
                            <button
                              type="button"
                              onClick={() => startScan(iface.cidr)}
                              className="text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap shrink-0"
                            >
                              Scan {iface.cidr}
                            </button>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Discovered Hosts List (7 cols) */}
              <section className="lg:col-span-7 lg:order-1 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Discovered hosts ({filteredHosts.length})
                  </h2>
                  {hosts.length > 0 && (
                    <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 h-10 sm:w-56">
                      <Search className="w-3.5 h-3.5 text-slate-400 mr-2 shrink-0" />
                      <input
                        type="text"
                        value={hostFilter}
                        onChange={(e) => setHostFilter(e.target.value)}
                        placeholder="Filter IP, port, vendor..."
                        aria-label="Filter discovered hosts"
                        className="w-full bg-transparent text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                {hosts.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {scanning
                        ? 'Listening for TCP SYN-ACK and ARP neighbor responses...'
                        : 'Tap Start scan above to discover active hosts, open ports, and service banners.'}
                    </p>
                    {!scanning && (
                      <div className="flex justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => startScan('scanme.nmap.org')}
                          className="min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 transition-colors"
                        >
                          Try live test on scanme.nmap.org
                        </button>
                      </div>
                    )}
                  </div>
                ) : filteredHosts.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                    No discovered hosts match &ldquo;{hostFilter}&rdquo;.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredHosts.map((host) => {
                      const Icon = getHostIcon(host.deviceType);
                      const portSummary =
                        host.openPorts.length > 0
                          ? host.openPorts
                              .slice(0, 4)
                              .map((p) => `${p.port}/${p.service}`)
                              .join(' · ') +
                            (host.openPorts.length > 4
                              ? ` · +${host.openPorts.length - 4} more`
                              : '')
                          : 'No open TCP ports in profile';

                      return (
                        <button
                          key={host.ip}
                          type="button"
                          onClick={() => setSelectedHost(host)}
                          className="w-full min-h-[68px] px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 active:bg-slate-100 dark:active:bg-slate-800 transition-colors"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                              <Icon className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  {host.ip}
                                </span>
                                {host.hostname && (
                                  <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                    · {host.hostname}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                                {host.vendor || host.osGuess} ·{' '}
                                <span className="font-mono text-slate-600 dark:text-slate-300">
                                  {portSummary}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400">
                              {host.latencyMs} ms
                            </span>
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {activeTab === 'nearby' && (
          <NearbyWifiView
            onSelectHost={(h) => setSelectedHost(h)}
            onGoToSetup={() => setActiveTab('history')}
          />
        )}

        {activeTab === 'tools' && (
          <PortToolsView
            onSelectHost={(h) => setSelectedHost(h)}
            onRunInRadar={(t) => {
              setActiveTab('radar');
              startScan(t);
            }}
          />
        )}

        {activeTab === 'history' && (
          <HistorySetupView
            history={history}
            onLoadSnapshot={(snap) => {
              setTarget(snap.target);
              setProfile(snap.profile);
              setHosts(snap.hosts);
              setProgress({
                completed: snap.totalProbed,
                total: snap.totalProbed,
                currentIp: '',
                label: snap.target,
                durationMs: snap.durationMs,
              });
              setActiveTab('radar');
            }}
            onClearHistory={() => setHistory([])}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Thumb-Zone Navigation (56px + safe area) */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-4 h-14">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
                  active
                    ? 'text-sky-600 dark:text-sky-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium mt-0.5 whitespace-nowrap">
                  {item.id === 'radar'
                    ? 'Radar'
                    : item.id === 'nearby'
                      ? 'Nearby'
                      : item.id === 'tools'
                        ? 'Tools'
                        : 'Saved'}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Host Detail Bottom Sheet / Modal */}
      <HostDetailSheet host={selectedHost} onClose={() => setSelectedHost(null)} />
    </div>
  );
}
