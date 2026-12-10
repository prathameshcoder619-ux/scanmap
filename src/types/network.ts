export type ScanProfile = 'quick' | 'standard' | 'deep' | 'custom';

export type DeviceType =
  | 'router'
  | 'server'
  | 'workstation'
  | 'phone'
  | 'iot'
  | 'printer'
  | 'unknown';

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
  deviceType: DeviceType;
  latencyMs: number;
  openPorts: OpenPortResult[];
  scannedPortCount: number;
  state: 'up';
  source: 'tcp-probe' | 'arp-cache' | 'local-interface' | 'browser-lan';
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

export interface NetworkContextInfo {
  hostname: string;
  platform: string;
  interfaces: NetworkInterfaceSummary[];
  suggestedTarget: string;
  dnsServers: string[];
  hasNativeNmap: boolean;
  arpNeighbors: ArpNeighbor[];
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

export interface WanInfo {
  ip: string;
  city?: string;
  region?: string;
  country?: string;
  isp?: string;
  asn?: string;
  error?: string;
}

export interface ScanSnapshot {
  id: string;
  target: string;
  profile: ScanProfile;
  timestamp: string;
  durationMs: number;
  totalProbed: number;
  hosts: DiscoveredHost[];
}

export interface DnsDiagnosticsResult {
  query: string;
  type: 'ip' | 'domain';
  durationMs: number;
  records: {
    ptr?: string[];
    a?: string[];
    aaaa?: string[];
    mx?: Array<{ exchange: string; priority: number }>;
    txt?: string[];
    ns?: string[];
  };
}
