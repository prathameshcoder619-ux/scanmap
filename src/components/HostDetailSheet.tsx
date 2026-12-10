import React, { useState } from 'react';
import { Check, Copy, Globe, Server, ShieldCheck, Smartphone, Wifi, X } from 'lucide-react';
import type { DiscoveredHost } from '../types/network';

interface HostDetailSheetProps {
  host: DiscoveredHost | null;
  onClose: () => void;
}

export const HostDetailSheet: React.FC<HostDetailSheetProps> = ({ host, onClose }) => {
  const [copied, setCopied] = useState(false);

  if (!host) return null;

  const formatNmapText = () => {
    const lines = [
      `Nmap scan report for ${host.hostname ? `${host.hostname} (${host.ip})` : host.ip}`,
      `Host is up (${(host.latencyMs / 1000).toFixed(3)}s latency).`,
    ];
    if (host.mac) {
      lines.push(`MAC Address: ${host.mac}${host.vendor ? ` (${host.vendor})` : ''}`);
    }
    lines.push(`OS / Device Guess: ${host.osGuess}`);
    if (host.openPorts.length > 0) {
      lines.push('PORT      STATE  SERVICE         VERSION/BANNER');
      for (const p of host.openPorts) {
        const portCol = `${p.port}/tcp`.padEnd(10, ' ');
        const svcCol = p.service.padEnd(16, ' ');
        lines.push(`${portCol}open   ${svcCol}${p.banner || p.description}`);
      }
    } else {
      lines.push(`All ${host.scannedPortCount} scanned TCP ports were closed or filtered.`);
    }
    return lines.join('\n');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatNmapText());
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const DeviceIcon =
    host.deviceType === 'phone'
      ? Smartphone
      : host.deviceType === 'router'
        ? Wifi
        : host.deviceType === 'server'
          ? Server
          : Globe;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-950/55 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Details for ${host.ip}`}
    >
      <div
        className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-t-3xl md:rounded-2xl bg-white dark:bg-slate-900 border-t md:border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="md:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <DeviceIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold font-mono text-slate-900 dark:text-slate-100 truncate">
                {host.ip}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 truncate">
                {host.hostname || host.osGuess}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close host details"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {/* Key Metadata Grid */}
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3 border border-slate-100 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">OS / Device</div>
              <div className="mt-1 font-medium text-slate-900 dark:text-slate-100 truncate">
                {host.osGuess}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3 border border-slate-100 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">Round-Trip Time</div>
              <div className="mt-1 font-mono font-medium text-slate-900 dark:text-slate-100">
                {host.latencyMs} ms
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3 border border-slate-100 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">MAC Address</div>
              <div className="mt-1 font-mono font-medium text-slate-900 dark:text-slate-100 truncate">
                {host.mac || 'Not on local L2 segment'}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3 border border-slate-100 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400">Hardware Vendor</div>
              <div className="mt-1 font-medium text-slate-900 dark:text-slate-100 truncate">
                {host.vendor || 'Unavailable'}
              </div>
            </div>
          </div>

          {/* Open Ports */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Open TCP Ports ({host.openPorts.length} of {host.scannedPortCount} probed)
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                {host.source}
              </span>
            </div>

            {host.openPorts.length === 0 ? (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-sm text-slate-600 dark:text-slate-400 flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Host responded via ARP/ICMP cache, with no open TCP ports in this profile.</span>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                {host.openPorts.map((p) => (
                  <div
                    key={p.port}
                    className="px-4 py-3 bg-white dark:bg-slate-900 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-sm font-semibold text-sky-700 dark:text-sky-400">
                          {p.port}/{p.protocol}
                        </span>
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {p.service}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          · {p.description}
                        </span>
                      </div>
                      <span className="font-mono text-xs text-emerald-700 dark:text-emerald-400 shrink-0">
                        open · {p.rttMs}ms
                      </span>
                    </div>
                    {p.banner && (
                      <div className="font-mono text-xs text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-950 rounded-lg px-2.5 py-1.5 break-all">
                        {p.banner}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Nmap Report Output */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Scan Report
              </h3>
              <button
                onClick={handleCopy}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy report'}
              </button>
            </div>
            <pre className="rounded-xl bg-slate-950 text-slate-200 p-3.5 text-xs font-mono overflow-x-auto leading-relaxed">
              {formatNmapText()}
            </pre>
          </div>
        </div>

        {/* Sticky Sheet Footer */}
        <div className="p-4 pb-safe border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900">
          <button
            onClick={onClose}
            className="w-full h-12 rounded-xl bg-slate-900 dark:bg-sky-600 text-white font-medium text-sm hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
