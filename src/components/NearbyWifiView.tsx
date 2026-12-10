import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Globe, Lock, Radar, RefreshCw, Router, ShieldAlert, Smartphone, Wifi } from 'lucide-react';
import type { DiscoveredHost, NearbyWifiResponse, WanInfo } from '../types/network';
import { probeBrowserLan } from '../utils/browserLanProbe';

interface NearbyWifiViewProps {
  onSelectHost: (host: DiscoveredHost) => void;
  onGoToSetup: () => void;
}

interface NetworkInformationLike {
  effectiveType?: string;
  downlink?: number;
  rtt?: number;
  type?: string;
  saveData?: boolean;
}

export const NearbyWifiView: React.FC<NearbyWifiViewProps> = ({
  onSelectHost,
  onGoToSetup,
}) => {
  const [wifiData, setWifiData] = useState<NearbyWifiResponse | null>(null);
  const [loadingWifi, setLoadingWifi] = useState(true);
  const [wanInfo, setWanInfo] = useState<WanInfo | null>(null);
  const [connInfo, setConnInfo] = useState<NetworkInformationLike | null>(null);

  // Browser-side LAN probe state
  const [lanPrefix, setLanPrefix] = useState('192.168.1');
  const [probingLan, setProbingLan] = useState(false);
  const [lanProgress, setLanProgress] = useState({ done: 0, total: 0 });
  const [lanHosts, setLanHosts] = useState<DiscoveredHost[]>([]);
  const [lanBlocked, setLanBlocked] = useState(false);
  const [lanDuration, setLanDuration] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const loadDiagnostics = useCallback(async () => {
    setLoadingWifi(true);
    try {
      const [wifiRes, wanRes] = await Promise.all([
        fetch('/api/wifi/nearby'),
        fetch('/api/network/wan'),
      ]);
      if (wifiRes.ok) {
        setWifiData(await wifiRes.json());
      }
      if (wanRes.ok) {
        setWanInfo(await wanRes.json());
      }
    } catch {
      // Handled by null states
    } finally {
      setLoadingWifi(false);
    }
  }, []);

  useEffect(() => {
    loadDiagnostics();
    const navConn = (navigator as unknown as { connection?: NetworkInformationLike }).connection;
    if (navConn) {
      setConnInfo({
        effectiveType: navConn.effectiveType,
        downlink: navConn.downlink,
        rtt: navConn.rtt,
        type: navConn.type,
        saveData: navConn.saveData,
      });
    }
  }, [loadDiagnostics]);

  const handleBrowserLanProbe = async () => {
    if (probingLan) {
      abortRef.current?.abort();
      setProbingLan(false);
      return;
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setProbingLan(true);
    setLanHosts([]);
    setLanBlocked(false);
    setLanDuration(null);
    setLanProgress({ done: 0, total: 10 });

    const report = await probeBrowserLan(
      lanPrefix.trim() || '192.168.1',
      (done, total) => setLanProgress({ done, total }),
      ctrl.signal
    );

    setLanHosts(report.hosts);
    setLanBlocked(report.blockedByMixedContent);
    setLanDuration(report.durationMs);
    setProbingLan(false);
  };

  const signalBars = (pct: number) => {
    const active = pct >= 75 ? 4 : pct >= 50 ? 3 : pct >= 28 ? 2 : 1;
    return (
      <div className="flex items-end gap-0.5 h-4" aria-label={`Signal ${pct}%`}>
        {[1, 2, 3, 4].map((bar) => (
          <span
            key={bar}
            className={`w-1 rounded-xs ${
              bar <= active ? 'bg-sky-600 dark:bg-sky-400' : 'bg-slate-200 dark:bg-slate-700'
            }`}
            style={{ height: `${bar * 4}px` }}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top 2-column Diagnostics: Phone Connection & Public WAN */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Smartphone className="w-5 h-5 text-sky-600 dark:text-sky-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Phone link telemetry
              </h2>
            </div>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {navigator.onLine ? 'Online' : 'Offline'}
            </span>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Connection type</dt>
              <dd className="mt-1 font-mono font-medium text-slate-900 dark:text-slate-100">
                {connInfo?.type || connInfo?.effectiveType || 'Browser Standard'}
              </dd>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Estimated downlink</dt>
              <dd className="mt-1 font-mono font-medium text-slate-900 dark:text-slate-100">
                {connInfo?.downlink !== undefined ? `${connInfo.downlink} Mbps` : 'Not exposed'}
              </dd>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Link RTT estimate</dt>
              <dd className="mt-1 font-mono font-medium text-slate-900 dark:text-slate-100">
                {connInfo?.rtt !== undefined ? `${connInfo.rtt} ms` : 'Not exposed'}
              </dd>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Effective profile</dt>
              <dd className="mt-1 font-mono font-medium text-slate-900 dark:text-slate-100">
                {connInfo?.effectiveType ? connInfo.effectiveType.toUpperCase() : 'IPv4 / Dual'}
              </dd>
            </div>
          </dl>
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Globe className="w-5 h-5 text-sky-600 dark:text-sky-400" />
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Public network &amp; ISP
              </h2>
            </div>
            <button
              onClick={loadDiagnostics}
              disabled={loadingWifi}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingWifi ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Public IP</dt>
              <dd className="mt-1 font-mono font-medium text-slate-900 dark:text-slate-100 truncate">
                {wanInfo?.ip || 'Resolving...'}
              </dd>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3">
              <dt className="text-xs text-slate-500 dark:text-slate-400">ASN</dt>
              <dd className="mt-1 font-mono font-medium text-slate-900 dark:text-slate-100 truncate">
                {wanInfo?.asn || 'Unavailable'}
              </dd>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3 col-span-2">
              <dt className="text-xs text-slate-500 dark:text-slate-400">Carrier / Location</dt>
              <dd className="mt-1 font-medium text-slate-900 dark:text-slate-100 truncate">
                {wanInfo?.isp
                  ? `${wanInfo.isp}${wanInfo.city ? ` · ${wanInfo.city}, ${wanInfo.country || ''}` : ''}`
                  : wanInfo?.error || 'Checking upstream gateway...'}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      {/* Browser-Side Local Wi-Fi Gateway & Device Probe */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Phone browser LAN probe
            </h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Probes common router and local HTTP device addresses directly from your phone.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {['192.168.1', '192.168.0', '10.0.0'].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setLanPrefix(preset)}
                className={`min-h-[36px] px-2.5 py-1 rounded-lg font-mono text-xs transition-colors whitespace-nowrap shrink-0 ${
                  lanPrefix === preset
                    ? 'bg-slate-900 text-white dark:bg-sky-600'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {preset}.x
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 flex flex-col sm:flex-row gap-3">
          <div className="flex-1 flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 h-12">
            <span className="text-xs text-slate-400 mr-2 font-mono">Subnet</span>
            <input
              type="text"
              value={lanPrefix}
              onChange={(e) => setLanPrefix(e.target.value)}
              placeholder="192.168.1"
              aria-label="Local subnet prefix"
              className="w-full bg-transparent font-mono text-sm text-slate-900 dark:text-slate-100 focus:outline-none"
            />
            <span className="text-xs text-slate-400 font-mono">.1–254</span>
          </div>
          <button
            type="button"
            onClick={handleBrowserLanProbe}
            className="min-h-[48px] px-5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Radar className={`w-4 h-4 ${probingLan ? 'animate-spin' : ''}`} />
            {probingLan ? `Probing (${lanProgress.done}/${lanProgress.total})` : 'Probe local Wi-Fi'}
          </button>
        </div>

        {lanBlocked && (
          <div className="mt-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-medium">Blocked by browser Private Network Access policy</p>
              <p className="mt-1 text-xs text-amber-800 dark:text-amber-300/90">
                Modern browsers block HTTPS pages from probing local HTTP <span className="font-mono">192.168.x.x</span> addresses. To scan your local Wi-Fi freely without browser restrictions, run NetSweep locally on your phone with Termux.
              </p>
            </div>
          </div>
        )}

        {lanDuration !== null && !lanBlocked && (
          <div className="mt-4">
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-2 font-mono">
              Completed in {lanDuration} ms · {lanHosts.length} responsive HTTP host{lanHosts.length === 1 ? '' : 's'}
            </div>
            {lanHosts.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
                No common gateway or HTTP admin ports responded on {lanPrefix}.x.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                {lanHosts.map((h) => (
                  <button
                    key={h.ip}
                    onClick={() => onSelectHost(h)}
                    className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Router className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {h.ip}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {h.osGuess} · port 80
                        </div>
                      </div>
                    </div>
                    <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400 shrink-0">
                      {h.latencyMs} ms
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Nearby 802.11 Wi-Fi SSIDs Scanner */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Wifi className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Nearby 802.11 Wi-Fi networks
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {wifiData?.source || 'checking'}
          </span>
        </div>

        {loadingWifi ? (
          <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Checking wireless interface...
          </div>
        ) : wifiData?.supported && wifiData.networks.length > 0 ? (
          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
            {wifiData.networks.map((net) => (
              <div
                key={`${net.bssid}-${net.channel}`}
                className="px-4 py-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm text-slate-900 dark:text-slate-100 truncate">
                      {net.ssid}
                    </span>
                    {net.inUse && (
                      <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                        · Connected
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                    {net.bssid} · Ch {net.channel ?? '?'} ({net.band}) · {net.security}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {net.security !== 'Open' && (
                    <Lock className="w-3.5 h-3.5 text-slate-400" aria-label={net.security} />
                  )}
                  <span className="font-mono text-xs text-slate-600 dark:text-slate-300 w-14 text-right">
                    {net.signalDbm ? `${net.signalDbm} dBm` : `${net.signalPercent}%`}
                  </span>
                  {signalBars(net.signalPercent)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-4 space-y-3">
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {wifiData?.reason ||
                'No local Wi-Fi radio adapter is available from this environment.'}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onGoToSetup}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-sky-600 text-white text-sm font-medium hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors whitespace-nowrap shrink-0"
              >
                View Android Termux setup
              </button>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Unlocks live SSIDs, RSSI dBm, ARP MAC vendors, and full Nmap flags on your phone.
              </span>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
