import React, { useMemo } from 'react';
import type { DiscoveredHost } from '../types/network';

interface RadarTopologyProps {
  hosts: DiscoveredHost[];
  scanning: boolean;
  selectedIp?: string | null;
  onSelectHost: (host: DiscoveredHost) => void;
  targetLabel: string;
}

export const RadarTopology: React.FC<RadarTopologyProps> = ({
  hosts,
  scanning,
  selectedIp,
  onSelectHost,
  targetLabel,
}) => {
  const plottedNodes = useMemo(() => {
    const maxLatency = Math.max(40, ...hosts.map((h) => h.latencyMs));
    return hosts.slice(0, 28).map((host, idx) => {
      // Deterministic angle from IP octets or index so nodes don't jump as new ones stream in
      const octets = host.ip.split('.').map(Number);
      const seed = octets.length === 4 ? octets[3] * 137.5 : idx * 137.5;
      const angle = ((seed % 360) * Math.PI) / 180;
      const norm = Math.min(1, Math.max(0.18, host.latencyMs / maxLatency));
      const radius = 26 + norm * 84; // Within 120px radar radius
      const cx = 140 + Math.cos(angle) * radius;
      const cy = 140 + Math.sin(angle) * radius;
      return { host, cx, cy };
    });
  }, [hosts]);

  return (
    <div className="relative flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex w-full items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span className="font-medium text-slate-700 dark:text-slate-200">
          Topology map
        </span>
        <span className="font-mono truncate max-w-[180px]" title={targetLabel}>
          {targetLabel || 'Ready'}
        </span>
      </div>

      <div className="relative mt-2 w-full max-w-[260px] aspect-square flex items-center justify-center">
        <svg
          viewBox="0 0 280 280"
          className="w-full h-full select-none"
          role="img"
          aria-label="Network host latency radar"
        >
          {/* Concentric range rings */}
          <circle
            cx="140"
            cy="140"
            r="116"
            className="fill-slate-50/70 stroke-slate-200 dark:fill-slate-950/60 dark:stroke-slate-800"
            strokeWidth="1"
          />
          <circle
            cx="140"
            cy="140"
            r="78"
            fill="none"
            className="stroke-slate-200/80 dark:stroke-slate-800/80"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <circle
            cx="140"
            cy="140"
            r="40"
            fill="none"
            className="stroke-slate-200/80 dark:stroke-slate-800/80"
            strokeWidth="1"
            strokeDasharray="3 3"
          />

          {/* Crosshairs */}
          <line
            x1="24"
            y1="140"
            x2="256"
            y2="140"
            className="stroke-slate-200/70 dark:stroke-slate-800/70"
            strokeWidth="1"
          />
          <line
            x1="140"
            y1="24"
            x2="140"
            y2="256"
            className="stroke-slate-200/70 dark:stroke-slate-800/70"
            strokeWidth="1"
          />

          {/* Active sweep beam when scanning */}
          {scanning && (
            <g className="origin-[140px_140px] animate-[spin_2.4s_linear_infinite]">
              <path
                d="M140 140 L140 24 A116 116 0 0 1 222 58 Z"
                fill="url(#sweepGrad)"
              />
              <line
                x1="140"
                y1="140"
                x2="140"
                y2="24"
                stroke="#0284c7"
                strokeWidth="1.5"
              />
            </g>
          )}

          <defs>
            <linearGradient id="sweepGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0284c7" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Connection spokes to discovered hosts */}
          {plottedNodes.map(({ host, cx, cy }) => (
            <line
              key={`line-${host.ip}`}
              x1="140"
              y1="140"
              x2={cx}
              y2={cy}
              className={
                selectedIp === host.ip
                  ? 'stroke-sky-500/80'
                  : 'stroke-slate-300/70 dark:stroke-slate-700/70'
              }
              strokeWidth={selectedIp === host.ip ? 1.5 : 1}
            />
          ))}

          {/* Center Scanner Origin */}
          <circle cx="140" cy="140" r="6" className="fill-sky-600 dark:fill-sky-400" />
          <circle
            cx="140"
            cy="140"
            r="10"
            fill="none"
            className="stroke-sky-600/35 dark:stroke-sky-400/35"
            strokeWidth="1.5"
          />

          {/* Discovered host nodes */}
          {plottedNodes.map(({ host, cx, cy }) => {
            const isSelected = selectedIp === host.ip;
            const hasPorts = host.openPorts.length > 0;
            const shortIp = host.ip.split('.').slice(-2).join('.');
            return (
              <g
                key={host.ip}
                onClick={() => onSelectHost(host)}
                className="cursor-pointer group"
                role="button"
                tabIndex={0}
                aria-label={`Inspect host ${host.ip}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectHost(host);
                  }
                }}
              >
                {/* Invisible 22px radius hit target for touch */}
                <circle cx={cx} cy={cy} r="18" fill="transparent" />
                {isSelected && (
                  <circle
                    cx={cx}
                    cy={cy}
                    r="11"
                    fill="none"
                    className="stroke-sky-500"
                    strokeWidth="1.5"
                  />
                )}
                <circle
                  cx={cx}
                  cy={cy}
                  r={isSelected ? 7 : 5.5}
                  className={
                    hasPorts
                      ? 'fill-emerald-500 stroke-white dark:stroke-slate-900'
                      : 'fill-sky-500 stroke-white dark:stroke-slate-900'
                  }
                  strokeWidth="1.5"
                />
                <text
                  x={cx}
                  y={cy + 16}
                  textAnchor="middle"
                  className="fill-slate-600 dark:fill-slate-300 text-[9px] font-mono pointer-events-none"
                >
                  .{shortIp}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-1 flex w-full items-center justify-between text-[12px] text-slate-500 dark:text-slate-400">
        <span>Center = Scanner</span>
        <span>Ring = RTT latency</span>
      </div>
    </div>
  );
};
