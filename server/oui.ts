export interface PortInfo {
  port: number;
  service: string;
  description: string;
  category: 'web' | 'remote' | 'file' | 'db' | 'iot' | 'mail' | 'infra';
}

export const COMMON_PORTS: Record<number, PortInfo> = {
  21: { port: 21, service: 'ftp', description: 'File Transfer Protocol', category: 'file' },
  22: { port: 22, service: 'ssh', description: 'Secure Shell Remote Access', category: 'remote' },
  23: { port: 23, service: 'telnet', description: 'Unencrypted Telnet Shell', category: 'remote' },
  25: { port: 25, service: 'smtp', description: 'Mail Transfer Agent', category: 'mail' },
  53: { port: 53, service: 'domain', description: 'DNS Resolver', category: 'infra' },
  80: { port: 80, service: 'http', description: 'Web Server / Admin UI', category: 'web' },
  110: { port: 110, service: 'pop3', description: 'POP3 Mail Retrieval', category: 'mail' },
  135: { port: 135, service: 'msrpc', description: 'Microsoft RPC Endpoint', category: 'infra' },
  139: { port: 139, service: 'netbios-ssn', description: 'NetBIOS File Sharing', category: 'file' },
  143: { port: 143, service: 'imap', description: 'IMAP Mail Access', category: 'mail' },
  161: { port: 161, service: 'snmp', description: 'Network Management', category: 'infra' },
  389: { port: 389, service: 'ldap', description: 'Directory Services', category: 'infra' },
  443: { port: 443, service: 'https', description: 'TLS Encrypted Web / API', category: 'web' },
  445: { port: 445, service: 'microsoft-ds', description: 'SMB File Share', category: 'file' },
  465: { port: 465, service: 'smtps', description: 'Secure SMTP', category: 'mail' },
  548: { port: 548, service: 'afp', description: 'Apple Filing Protocol', category: 'file' },
  554: { port: 554, service: 'rtsp', description: 'IP Camera / Media Stream', category: 'iot' },
  587: { port: 587, service: 'submission', description: 'Mail Submission', category: 'mail' },
  631: { port: 631, service: 'ipp', description: 'Network Printer / CUPS', category: 'iot' },
  636: { port: 636, service: 'ldaps', description: 'Secure Directory Services', category: 'infra' },
  993: { port: 993, service: 'imaps', description: 'Secure IMAP', category: 'mail' },
  995: { port: 995, service: 'pop3s', description: 'Secure POP3', category: 'mail' },
  1433: { port: 1433, service: 'ms-sql-s', description: 'Microsoft SQL Server', category: 'db' },
  1883: { port: 1883, service: 'mqtt', description: 'IoT Telemetry Broker', category: 'iot' },
  2049: { port: 2049, service: 'nfs', description: 'Network File System', category: 'file' },
  2375: { port: 2375, service: 'docker', description: 'Docker Daemon API', category: 'infra' },
  3000: { port: 3000, service: 'http-alt', description: 'Dev / Node Web Service', category: 'web' },
  3128: { port: 3128, service: 'squid-http', description: 'HTTP Proxy Server', category: 'infra' },
  3306: { port: 3306, service: 'mysql', description: 'MySQL / MariaDB', category: 'db' },
  3389: { port: 3389, service: 'ms-wbt-server', description: 'Windows Remote Desktop', category: 'remote' },
  4000: { port: 4000, service: 'remoteanything', description: 'Web / App Service', category: 'web' },
  5000: { port: 5000, service: 'upnp', description: 'Synology / AirPlay / Flask', category: 'iot' },
  5001: { port: 5001, service: 'commplex-link', description: 'Synology HTTPS / Service', category: 'web' },
  5353: { port: 5353, service: 'mdns', description: 'Bonjour / mDNS Discovery', category: 'iot' },
  5432: { port: 5432, service: 'postgresql', description: 'PostgreSQL Database', category: 'db' },
  5900: { port: 5900, service: 'vnc', description: 'VNC Screen Sharing', category: 'remote' },
  6379: { port: 6379, service: 'redis', description: 'Redis Key-Value Store', category: 'db' },
  7000: { port: 7000, service: 'afs3-fileserver', description: 'AirPlay / Control Service', category: 'iot' },
  8000: { port: 8000, service: 'http-alt', description: 'Alternate Web / Media', category: 'web' },
  8008: { port: 8008, service: 'http', description: 'Chromecast / Smart TV API', category: 'iot' },
  8080: { port: 8080, service: 'http-proxy', description: 'Router / Web Console', category: 'web' },
  8081: { port: 8081, service: 'blackice-icecap', description: 'Alternate Admin Web UI', category: 'web' },
  8443: { port: 8443, service: 'https-alt', description: 'Secure Admin Console', category: 'web' },
  8888: { port: 8888, service: 'sun-answerbook', description: 'Notebook / Local Portal', category: 'web' },
  9000: { port: 9000, service: 'cslistener', description: 'Sonos / Portainer / App', category: 'iot' },
  9090: { port: 9090, service: 'zeus-admin', description: 'Cockpit / Metrics Console', category: 'infra' },
  9100: { port: 9100, service: 'jetdirect', description: 'Raw Network Printer', category: 'iot' },
  9200: { port: 9200, service: 'wap-wsp', description: 'Elasticsearch HTTP', category: 'db' },
  10000: { port: 10000, service: 'snet-sensor-mgmt', description: 'Webmin / Backup Agent', category: 'infra' },
  27017: { port: 27017, service: 'mongod', description: 'MongoDB Database', category: 'db' },
  32400: { port: 32400, service: 'plex', description: 'Plex Media Server', category: 'iot' },
};

export const PROFILE_PORTS: Record<'quick' | 'standard' | 'deep', number[]> = {
  quick: [22, 53, 80, 443, 445, 548, 8080, 8443],
  standard: [
    21, 22, 23, 25, 53, 80, 110, 139, 143, 443, 445, 548, 554, 631, 1883,
    3306, 3389, 5000, 5432, 5900, 8080, 8443,
  ],
  deep: Object.keys(COMMON_PORTS)
    .map(Number)
    .sort((a, b) => a - b),
};

// Curated IEEE OUI prefixes for common phone, laptop, router, and IoT manufacturers
const OUI_PREFIXES: Record<string, string> = {
  '00:03:93': 'Apple',
  '00:17:F2': 'Apple',
  '00:1C:B3': 'Apple',
  '00:25:00': 'Apple',
  '28:CF:E9': 'Apple',
  '3C:07:54': 'Apple',
  '58:55:CA': 'Apple',
  '70:56:81': 'Apple',
  'A4:83:E7': 'Apple',
  'AC:BC:32': 'Apple',
  'BC:52:B7': 'Apple',
  'D0:03:4B': 'Apple',
  'F0:18:98': 'Apple',
  '00:12:FB': 'Samsung Electronics',
  '00:16:32': 'Samsung Electronics',
  '18:3A:2D': 'Samsung Electronics',
  '34:23:BA': 'Samsung Electronics',
  '50:01:BB': 'Samsung Electronics',
  '78:47:1D': 'Samsung Electronics',
  '94:35:0A': 'Samsung Electronics',
  'CC:07:AB': 'Samsung Electronics',
  '00:1A:11': 'Google',
  '3C:5A:B4': 'Google',
  '54:60:09': 'Google Nest',
  '94:EB:2C': 'Google',
  'F4:F5:D8': 'Google',
  'F8:8F:CA': 'Google',
  '00:1B:21': 'Intel',
  '00:1E:64': 'Intel',
  '34:13:E8': 'Intel',
  '48:51:B7': 'Intel',
  '7C:7A:91': 'Intel',
  '8C:8D:28': 'Intel',
  'A0:A8:CD': 'Intel',
  'B8:27:EB': 'Raspberry Pi Foundation',
  'DC:A6:32': 'Raspberry Pi Trading',
  'E4:5F:01': 'Raspberry Pi Trading',
  '2C:CF:67': 'Raspberry Pi Trading',
  '24:0A:C4': 'Espressif (ESP32 IoT)',
  '30:AE:A4': 'Espressif (ESP32 IoT)',
  '7C:9E:BD': 'Espressif (ESP32 IoT)',
  'A4:CF:12': 'Espressif (ESP32 IoT)',
  'CC:50:E3': 'Espressif (ESP8266/32)',
  '18:FE:34': 'Espressif Systems',
  '00:14:BF': 'Linksys / Cisco',
  '00:18:F8': 'Cisco-Linksys',
  '00:24:B2': 'Netgear',
  '20:E5:2A': 'Netgear',
  'A0:40:A0': 'Netgear',
  'C0:3F:0E': 'Netgear',
  '00:1D:0F': 'TP-Link',
  '14:CC:20': 'TP-Link',
  '50:C7:BF': 'TP-Link',
  '98:DA:C4': 'TP-Link',
  'B0:4E:26': 'TP-Link',
  'C0:25:E9': 'TP-Link',
  'E8:DE:27': 'TP-Link',
  '04:18:D6': 'Ubiquiti Networks',
  '18:E8:29': 'Ubiquiti Networks',
  '24:A4:3C': 'Ubiquiti Networks',
  '68:72:51': 'Ubiquiti Networks',
  '74:83:C2': 'Ubiquiti Networks',
  '80:2A:A8': 'Ubiquiti Networks',
  'F0:9F:C2': 'Ubiquiti Networks',
  '00:0C:29': 'VMware Virtual NIC',
  '00:50:56': 'VMware Virtual NIC',
  '08:00:27': 'VirtualBox NIC',
  '52:54:00': 'QEMU / KVM Virtual NIC',
  '02:42:AC': 'Docker Container Bridge',
  '00:11:32': 'Synology NAS',
  '00:15:5D': 'Microsoft Hyper-V',
  '00:17:88': 'Philips Hue Lighting',
  '00:0E:58': 'Sonos',
  '48:A6:B8': 'Sonos',
  '78:28:CA': 'Sonos',
  '00:0D:4B': 'Roku',
  'B0:A7:37': 'Roku',
  'DC:3A:5E': 'Roku',
  '00:FC:8B': 'Amazon Technologies',
  '18:74:2E': 'Amazon Technologies',
  '44:65:0D': 'Amazon Echo / Fire',
  '68:37:E9': 'Amazon Technologies',
  '04:D9:F5': 'ASUSTek Computer',
  '1C:87:2C': 'ASUSTek Computer',
  '2C:56:DC': 'ASUSTek Computer',
  '00:EC:0A': 'Xiaomi Communications',
  '28:6C:07': 'Xiaomi Communications',
  '64:09:80': 'Xiaomi Communications',
  '7C:1D:D9': 'Xiaomi Communications',
  'D4:3D:7E': 'Micro-Star (MSI)',
  '00:1B:63': 'Apple',
  '10:DD:B1': 'Apple',
};

export function lookupVendor(mac?: string | null): string | undefined {
  if (!mac) return undefined;
  const clean = mac.trim().toUpperCase().replace(/-/g, ':');
  const prefix = clean.split(':').slice(0, 3).join(':');
  if (OUI_PREFIXES[prefix]) {
    return OUI_PREFIXES[prefix];
  }
  // Check locally administered MAC bit (randomized phone MAC addresses)
  const firstByteHex = clean.split(':')[0];
  if (firstByteHex && firstByteHex.length === 2) {
    const firstByte = parseInt(firstByteHex, 16);
    if (!Number.isNaN(firstByte) && (firstByte & 0x02) !== 0) {
      return 'Private / Randomized MAC';
    }
  }
  return undefined;
}
