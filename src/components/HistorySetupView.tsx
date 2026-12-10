import React, { useState } from 'react';
import { Check, Copy, Download, History, Smartphone, Terminal, Trash2 } from 'lucide-react';
import type { ScanSnapshot } from '../types/network';
import { PWAInstallButton } from './PWAInstallButton';

interface HistorySetupViewProps {
  history: ScanSnapshot[];
  onLoadSnapshot: (snapshot: ScanSnapshot) => void;
  onClearHistory: () => void;
}

export const HistorySetupView: React.FC<HistorySetupViewProps> = ({
  history,
  onLoadSnapshot,
  onClearHistory,
}) => {
  const [copiedTermux, setCopiedTermux] = useState(false);

  const termuxScript = `pkg update && pkg install -y nodejs nmap termux-api
npx tsx server.ts`;

  const handleCopyTermux = async () => {
    try {
      await navigator.clipboard.writeText(termuxScript);
      setCopiedTermux(true);
      setTimeout(() => setCopiedTermux(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const handleExportSnapshot = (snap: ScanSnapshot) => {
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `netsweep-${snap.target.replace(/[^a-zA-Z0-9.-]/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Saved Scan History */}
      <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <History className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Saved scan snapshots ({history.length})
            </h2>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear all
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Completed scans are automatically saved locally on your phone so you can compare hosts or export reports offline.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            {history.map((snap) => (
              <div
                key={snap.id}
                className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onLoadSnapshot(snap)}
                  className="flex-1 text-left min-w-0"
                >
                  <div className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {snap.target}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono truncate">
                    {snap.hosts.length} host{snap.hosts.length === 1 ? '' : 's'} up · {snap.profile} ·{' '}
                    {(snap.durationMs / 1000).toFixed(1)}s ·{' '}
                    {new Date(snap.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => handleExportSnapshot(snap)}
                  aria-label={`Export JSON for ${snap.target}`}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors shrink-0"
                >
                  <Download className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Phone Install & Native Termux Runner */}
      <div className="lg:col-span-5 space-y-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Install as phone app
            </h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Add NetSweep to your iPhone or Android home screen for full-screen thumb navigation and offline scan history access.
          </p>
          <PWAInstallButton />
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <Terminal className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Run natively on Android (Termux)
            </h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            For raw local Wi-Fi SSID discovery (<span className="font-mono">termux-wifi-scaninfo</span>), ARP MAC tables, and full <span className="font-mono">nmap</span> scanning on your home router, run this server directly on your phone:
          </p>
          <div className="rounded-xl bg-slate-950 text-slate-200 p-3.5 font-mono text-xs leading-relaxed relative">
            <pre className="overflow-x-auto pr-12">{termuxScript}</pre>
            <button
              type="button"
              onClick={handleCopyTermux}
              aria-label="Copy Termux commands"
              className="absolute top-2.5 right-2.5 min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center gap-1"
            >
              {copiedTermux ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Then open <span className="font-mono">http://localhost:3000</span> in your phone browser.
          </p>
        </section>
      </div>
    </div>
  );
};
