/**
 * Client-side intelligence helpers for the 5 expanded Satan Overdrive modules:
 * 1) Live Global Earthquake Radar (USGS M2.5+ GeoJSON feed)
 * 2) Website & Server Location Finder (Google DNS-over-HTTPS + IP geolocation)
 * 3) Chennai Undersea Internet Fiber-Optic Cable Map
 * 4) Pure-TS JPEG EXIF binary parser (0xFFE1 APP1 + TIFF/IFD0/Exif/GPS tags)
 */

export interface EarthquakeEvent {
  id: string;
  title: string;
  place: string;
  magnitude: number;
  depthKm: number;
  latitude: number;
  longitude: number;
  timeMs: number;
  url: string;
  tsunami: boolean;
  isLiveApi: boolean;
}

export interface DomainReconResult {
  domain: string;
  ip: string;
  dnsRecords: string[];
  org: string;
  asn: string;
  city: string;
  region: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone: string;
  isLiveApi: boolean;
  note?: string;
}

export interface SubmarineCable {
  id: string;
  name: string;
  capacityTbps: string;
  totalLengthKm: string;
  rfsYear: string;
  landingStation: string;
  landingLat: number;
  landingLon: number;
  routeSummary: string;
  operators: string;
}

export interface ExifGpsData {
  lat: number;
  lon: number;
  altitudeM: number | null;
}

export interface ExifPhotoReport {
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  width: number | null;
  height: number | null;
  make: string | null;
  model: string | null;
  dateTime: string | null;
  software: string | null;
  orientation: number | null;
  exposureTime: string | null;
  fNumber: string | null;
  iso: number | null;
  gps: ExifGpsData | null;
  hasExifHeader: boolean;
  parseNote: string;
}

// ============================================================================
// 1. LIVE GLOBAL EARTHQUAKE RADAR (USGS M2.5+ API)
// ============================================================================

const FALLBACK_QUAKES: Omit<EarthquakeEvent, 'timeMs' | 'isLiveApi'>[] = [
  {
    id: 'sim-andaman',
    title: 'M 4.6 - 142 km ESE of Port Blair, Andaman Islands',
    place: '142 km ESE of Port Blair, Andaman Islands',
    magnitude: 4.6,
    depthKm: 35.0,
    latitude: 11.2421,
    longitude: 93.9614,
    url: 'https://earthquake.usgs.gov/earthquakes/map/',
    tsunami: false,
  },
  {
    id: 'sim-sumatra',
    title: 'M 5.1 - 88 km WSW of Banda Aceh, Indonesia',
    place: '88 km WSW of Banda Aceh, Indonesia',
    magnitude: 5.1,
    depthKm: 48.2,
    latitude: 5.2134,
    longitude: 94.5812,
    url: 'https://earthquake.usgs.gov/earthquakes/map/',
    tsunami: false,
  },
  {
    id: 'sim-honshu',
    title: 'M 4.9 - 64 km E of Sendai, Japan',
    place: '64 km E of Sendai, Japan',
    magnitude: 4.9,
    depthKm: 41.5,
    latitude: 38.2611,
    longitude: 141.6305,
    url: 'https://earthquake.usgs.gov/earthquakes/map/',
    tsunami: false,
  },
  {
    id: 'sim-hindukush',
    title: 'M 4.4 - 45 km SSW of Jurm, Afghanistan',
    place: '45 km SSW of Jurm, Afghanistan',
    magnitude: 4.4,
    depthKm: 196.4,
    latitude: 36.491,
    longitude: 70.642,
    url: 'https://earthquake.usgs.gov/earthquakes/map/',
    tsunami: false,
  },
];

export async function fetchGlobalEarthquakes(limit = 10): Promise<{
  events: EarthquakeEvent[];
  isLiveApi: boolean;
}> {
  try {
    const resp = await fetch(
      'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson',
      { headers: { Accept: 'application/json' } }
    );
    if (resp.ok) {
      const json = (await resp.json()) as {
        features?: Array<{
          id?: string;
          properties?: {
            mag?: number | null;
            place?: string | null;
            title?: string | null;
            time?: number | null;
            url?: string | null;
            tsunami?: number | null;
          };
          geometry?: {
            coordinates?: [number, number, number];
          };
        }>;
      };
      const features = Array.isArray(json?.features) ? json.features : [];
      const parsed: EarthquakeEvent[] = features
        .map((f) => {
          const coords = f.geometry?.coordinates;
          if (!coords || coords.length < 2) return null;
          const lon = Number(coords[0]);
          const lat = Number(coords[1]);
          const depthKm = Number.isFinite(Number(coords[2])) ? Number(coords[2]) : 10;
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
          const mag = Number.isFinite(Number(f.properties?.mag)) ? Number(f.properties?.mag) : 0;
          const place = String(f.properties?.place ?? 'Unknown Epicenter').trim();
          const title = String(f.properties?.title ?? `M ${mag.toFixed(1)} - ${place}`).trim();
          return {
            id: String(f.id ?? `${lat}-${lon}-${f.properties?.time ?? 0}`),
            title,
            place,
            magnitude: Number(mag.toFixed(1)),
            depthKm: Number(depthKm.toFixed(1)),
            latitude: Number(lat.toFixed(4)),
            longitude: Number(lon.toFixed(4)),
            timeMs: Number(f.properties?.time ?? Date.now()),
            url: String(f.properties?.url ?? 'https://earthquake.usgs.gov/earthquakes/map/'),
            tsunami: Boolean(f.properties?.tsunami),
            isLiveApi: true,
          };
        })
        .filter((e): e is EarthquakeEvent => e !== null)
        .sort((a, b) => b.timeMs - a.timeMs)
        .slice(0, limit);

      if (parsed.length > 0) {
        return { events: parsed, isLiveApi: true };
      }
    }
  } catch {
    // Graceful offline fallback below
  }

  const now = Date.now();
  return {
    events: FALLBACK_QUAKES.map((q, idx) => ({
      ...q,
      timeMs: now - (idx + 1) * 42 * 60 * 1000,
      isLiveApi: false,
    })),
    isLiveApi: false,
  };
}

// ============================================================================
// 2. WEBSITE & SERVER LOCATION FINDER (Google DoH + IP Geolocation)
// ============================================================================

export function normalizeDomainInput(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .split(':')[0]
    .replace(/\.+$/, '');
  return cleaned;
}

function isValidHostname(host: string): boolean {
  if (!host || host.length > 253) return false;
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(host);
}

export async function reconDomainServer(rawDomain: string): Promise<DomainReconResult> {
  const domain = normalizeDomainInput(rawDomain);
  if (!isValidHostname(domain)) {
    throw new Error('Enter a valid domain name (e.g. youtube.com or wikipedia.org).');
  }

  // 1) Resolve A records using public Google DNS-over-HTTPS
  let dnsRecords: string[] = [];
  try {
    const dnsResp = await fetch(
      `https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=A`,
      { headers: { Accept: 'application/json' } }
    );
    if (dnsResp.ok) {
      const dnsJson = (await dnsResp.json()) as {
        Answer?: Array<{ type?: number; data?: string }>;
      };
      const answers = Array.isArray(dnsJson?.Answer) ? dnsJson.Answer : [];
      dnsRecords = answers
        .filter((a) => a.type === 1 && typeof a.data === 'string' && a.data.length > 0)
        .map((a) => String(a.data));
    }
  } catch {
    // Continue gracefully to report failure/fallback
  }

  if (dnsRecords.length === 0) {
    throw new Error(`No public IPv4 A record returned for "${domain}".`);
  }

  const primaryIp = dnsRecords[0];

  // 2) Primary IP Geolocation: ipapi.co
  try {
    const geoResp = await fetch(`https://ipapi.co/${encodeURIComponent(primaryIp)}/json/`, {
      headers: { Accept: 'application/json' },
    });
    if (geoResp.ok) {
      const geo = (await geoResp.json()) as {
        error?: boolean;
        org?: string;
        asn?: string;
        city?: string;
        region?: string;
        country_name?: string;
        latitude?: number;
        longitude?: number;
        timezone?: string;
      };
      const lat = Number(geo.latitude);
      const lon = Number(geo.longitude);
      if (!geo.error && Number.isFinite(lat) && Number.isFinite(lon)) {
        return {
          domain,
          ip: primaryIp,
          dnsRecords,
          org: String(geo.org || 'Unknown ISP / ASN'),
          asn: String(geo.asn || 'N/A'),
          city: String(geo.city || 'Unknown City'),
          region: String(geo.region || ''),
          country: String(geo.country_name || 'Unknown Country'),
          latitude: Number(lat.toFixed(4)),
          longitude: Number(lon.toFixed(4)),
          timezone: String(geo.timezone || 'UTC'),
          isLiveApi: true,
        };
      }
    }
  } catch {
    // Fall through to secondary IP geolocation endpoint
  }

  // 3) Backup IP Geolocation: ipwho.is
  try {
    const backupResp = await fetch(`https://ipwho.is/${encodeURIComponent(primaryIp)}`, {
      headers: { Accept: 'application/json' },
    });
    if (backupResp.ok) {
      const b = (await backupResp.json()) as {
        success?: boolean;
        city?: string;
        region?: string;
        country?: string;
        latitude?: number;
        longitude?: number;
        connection?: { org?: string; isp?: string; asn?: number };
        timezone?: { id?: string };
      };
      const lat = Number(b.latitude);
      const lon = Number(b.longitude);
      if (b.success !== false && Number.isFinite(lat) && Number.isFinite(lon)) {
        return {
          domain,
          ip: primaryIp,
          dnsRecords,
          org: String(b.connection?.org || b.connection?.isp || 'Unknown ISP / ASN'),
          asn: b.connection?.asn ? `AS${b.connection.asn}` : 'N/A',
          city: String(b.city || 'Unknown City'),
          region: String(b.region || ''),
          country: String(b.country || 'Unknown Country'),
          latitude: Number(lat.toFixed(4)),
          longitude: Number(lon.toFixed(4)),
          timezone: String(b.timezone?.id || 'UTC'),
          isLiveApi: true,
        };
      }
    }
  } catch {
    // Return DNS-only response cleanly
  }

  return {
    domain,
    ip: primaryIp,
    dnsRecords,
    org: 'DNS resolved (GeoIP rate-limited)',
    asn: 'N/A',
    city: 'Unavailable',
    region: '',
    country: 'Unknown',
    latitude: 0,
    longitude: 0,
    timezone: 'UTC',
    isLiveApi: false,
    note: 'Live DNS A-record resolved via dns.google; IP geolocation provider temporarily rate-limited.',
  };
}

// ============================================================================
// 3. CHENNAI UNDERSEA INTERNET FIBER-OPTIC CABLE MAP
// ============================================================================

export const CHENNAI_SUBMARINE_CABLES: SubmarineCable[] = [
  {
    id: 'seamewe-4',
    name: 'SEA-ME-WE 4',
    capacityTbps: '4.6 Tbps (design)',
    totalLengthKm: '20,000 km',
    rfsYear: '2005',
    landingStation: 'Santhome / Marina Beach CLS, Chennai',
    landingLat: 13.0338,
    landingLon: 80.2815,
    routeSummary: 'Singapore ↔ Chennai ↔ Mumbai ↔ Suez ↔ Marseille',
    operators: 'Bharti Airtel, Tata Communications, Singtel, Orange',
  },
  {
    id: 'i2i-cable',
    name: 'i2i Cable Network',
    capacityTbps: '8.4 Tbps (design)',
    totalLengthKm: '3,200 km',
    rfsYear: '2002',
    landingStation: 'Santhome / Mylapore CLS, Chennai',
    landingLat: 13.0402,
    landingLon: 80.2848,
    routeSummary: 'Chennai (India) ↔ Tuas (Singapore)',
    operators: 'Bharti Airtel, Singtel',
  },
  {
    id: 'tic-cable',
    name: 'TIC (Tata Indicom Cable)',
    capacityTbps: '5.12 Tbps (design)',
    totalLengthKm: '3,175 km',
    rfsYear: '2004',
    landingStation: 'Foreshore Estate CLS, Chennai',
    landingLat: 13.0246,
    landingLon: 80.2798,
    routeSummary: 'Chennai (India) ↔ Changi (Singapore)',
    operators: 'Tata Communications',
  },
  {
    id: 'bbg-cable',
    name: 'Bay of Bengal Gateway (BBG)',
    capacityTbps: '55 Tbps (design)',
    totalLengthKm: '8,100 km',
    rfsYear: '2016',
    landingStation: 'Marina / Foreshore CLS, Chennai',
    landingLat: 13.0289,
    landingLon: 80.2832,
    routeSummary: 'Penang (Malaysia) ↔ Chennai ↔ Colombo ↔ Mumbai ↔ Barka (Oman)',
    operators: 'Reliance Jio, Telekom Malaysia, Vodafone, Dialog, Omantel',
  },
];

// ============================================================================
// 4. LIGHTWEIGHT ZERO-DEPENDENCY JPEG EXIF & GPS BINARY PARSER (0xFFE1 APP1)
// ============================================================================

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  const end = Math.min(view.byteLength, offset + length);
  for (let i = offset; i < end; i++) {
    const ch = view.getUint8(i);
    if (ch === 0) break;
    if (ch >= 32 && ch <= 126) out += String.fromCharCode(ch);
  }
  return out.trim();
}

function readRational(view: DataView, offset: number, littleEndian: boolean): number | null {
  if (offset + 8 > view.byteLength) return null;
  const num = view.getUint32(offset, littleEndian);
  const den = view.getUint32(offset + 4, littleEndian);
  if (den === 0) return null;
  return num / den;
}

function readTagString(
  view: DataView,
  tiffStart: number,
  entryOffset: number,
  type: number,
  count: number,
  littleEndian: boolean
): string | null {
  if (type !== 2 || count === 0) return null;
  let dataOffset: number;
  if (count <= 4) {
    dataOffset = entryOffset + 8;
  } else {
    dataOffset = tiffStart + view.getUint32(entryOffset + 8, littleEndian);
  }
  if (dataOffset < 0 || dataOffset >= view.byteLength) return null;
  const str = readAscii(view, dataOffset, count);
  return str.length > 0 ? str : null;
}

function readTagUint(
  view: DataView,
  entryOffset: number,
  type: number,
  littleEndian: boolean
): number | null {
  if (type === 3) {
    return view.getUint16(entryOffset + 8, littleEndian);
  }
  if (type === 4) {
    return view.getUint32(entryOffset + 8, littleEndian);
  }
  return null;
}

function readGpsDms(
  view: DataView,
  tiffStart: number,
  entryOffset: number,
  count: number,
  littleEndian: boolean
): number | null {
  if (count < 3) return null;
  const ptr = tiffStart + view.getUint32(entryOffset + 8, littleEndian);
  const deg = readRational(view, ptr, littleEndian);
  const min = readRational(view, ptr + 8, littleEndian);
  const sec = readRational(view, ptr + 16, littleEndian);
  if (deg === null || min === null || sec === null) return null;
  return deg + min / 60 + sec / 3600;
}

function parseIfdEntries(
  view: DataView,
  tiffStart: number,
  ifdOffset: number,
  littleEndian: boolean,
  onTag: (tag: number, type: number, count: number, entryOffset: number) => void
): void {
  const abs = tiffStart + ifdOffset;
  if (abs + 2 > view.byteLength) return;
  const count = view.getUint16(abs, littleEndian);
  const maxEntries = Math.min(count, 128);
  for (let i = 0; i < maxEntries; i++) {
    const entryOffset = abs + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;
    const tag = view.getUint16(entryOffset, littleEndian);
    const type = view.getUint16(entryOffset + 2, littleEndian);
    const valCount = view.getUint32(entryOffset + 4, littleEndian);
    onTag(tag, type, valCount, entryOffset);
  }
}

function probeImageDimensions(file: File): Promise<{ width: number | null; height: number | null }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || null;
      const h = img.naturalHeight || null;
      URL.revokeObjectURL(url);
      resolve({ width: w, height: h });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ width: null, height: null });
    };
    img.src = url;
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function parseImageExif(file: File): Promise<ExifPhotoReport> {
  const [buffer, dims] = await Promise.all([file.arrayBuffer(), probeImageDimensions(file)]);
  const view = new DataView(buffer);

  const report: ExifPhotoReport = {
    fileName: file.name,
    fileSizeBytes: file.size,
    mimeType: file.type || 'image/unknown',
    width: dims.width,
    height: dims.height,
    make: null,
    model: null,
    dateTime: null,
    software: null,
    orientation: null,
    exposureTime: null,
    fNumber: null,
    iso: null,
    gps: null,
    hasExifHeader: false,
    parseNote: 'No JPEG EXIF APP1 block found (file may be PNG/WebP or social-media stripped).',
  };

  if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) {
    return report;
  }

  let offset = 2;
  let tiffStart = -1;

  while (offset + 4 <= view.byteLength) {
    const marker = view.getUint16(offset, false);
    if (marker === 0xffda || marker === 0xffd9) break; // SOS or EOI
    if ((marker & 0xff00) !== 0xff00) break;
    const segLen = view.getUint16(offset + 2, false);
    if (segLen < 2 || offset + 2 + segLen > view.byteLength) break;

    if (marker === 0xffe1 && segLen >= 10) {
      const exifId = readAscii(view, offset + 4, 6);
      if (exifId === 'Exif') {
        tiffStart = offset + 10;
        report.hasExifHeader = true;
        break;
      }
    }
    offset += 2 + segLen;
  }

  if (tiffStart < 0 || tiffStart + 8 > view.byteLength) {
    return report;
  }

  const byteOrder = view.getUint16(tiffStart, false);
  const littleEndian = byteOrder === 0x4949;
  if (!littleEndian && byteOrder !== 0x4d4d) {
    report.parseNote = 'Invalid TIFF byte-order header inside EXIF block.';
    return report;
  }

  const ifd0Offset = view.getUint32(tiffStart + 4, littleEndian);
  let exifSubIfdOffset: number | null = null;
  let gpsIfdOffset: number | null = null;

  parseIfdEntries(view, tiffStart, ifd0Offset, littleEndian, (tag, type, count, entryOffset) => {
    switch (tag) {
      case 0x010f:
        report.make = readTagString(view, tiffStart, entryOffset, type, count, littleEndian);
        break;
      case 0x0110:
        report.model = readTagString(view, tiffStart, entryOffset, type, count, littleEndian);
        break;
      case 0x0112:
        report.orientation = readTagUint(view, entryOffset, type, littleEndian);
        break;
      case 0x0131:
        report.software = readTagString(view, tiffStart, entryOffset, type, count, littleEndian);
        break;
      case 0x0132:
        report.dateTime = readTagString(view, tiffStart, entryOffset, type, count, littleEndian);
        break;
      case 0x8769:
        exifSubIfdOffset = view.getUint32(entryOffset + 8, littleEndian);
        break;
      case 0x8825:
        gpsIfdOffset = view.getUint32(entryOffset + 8, littleEndian);
        break;
      default:
        break;
    }
  });

  if (exifSubIfdOffset !== null) {
    parseIfdEntries(view, tiffStart, exifSubIfdOffset, littleEndian, (tag, type, count, entryOffset) => {
      switch (tag) {
        case 0x9003: {
          const orig = readTagString(view, tiffStart, entryOffset, type, count, littleEndian);
          if (orig) report.dateTime = orig;
          break;
        }
        case 0x829a: {
          const ptr = tiffStart + view.getUint32(entryOffset + 8, littleEndian);
          if (ptr + 8 <= view.byteLength) {
            const num = view.getUint32(ptr, littleEndian);
            const den = view.getUint32(ptr + 4, littleEndian);
            if (den > 0) {
              report.exposureTime = num < den ? `1/${Math.round(den / num)}s` : `${(num / den).toFixed(2)}s`;
            }
          }
          break;
        }
        case 0x829d: {
          const ptr = tiffStart + view.getUint32(entryOffset + 8, littleEndian);
          const f = readRational(view, ptr, littleEndian);
          if (f !== null) report.fNumber = `f/${f.toFixed(1)}`;
          break;
        }
        case 0x8827:
          report.iso = readTagUint(view, entryOffset, type, littleEndian);
          break;
        case 0xa002: {
          const pxW = readTagUint(view, entryOffset, type, littleEndian);
          if (pxW && !report.width) report.width = pxW;
          break;
        }
        case 0xa003: {
          const pxH = readTagUint(view, entryOffset, type, littleEndian);
          if (pxH && !report.height) report.height = pxH;
          break;
        }
        default:
          break;
      }
    });
  }

  if (gpsIfdOffset !== null) {
    let latRef = 'N';
    let lonRef = 'E';
    let latVal: number | null = null;
    let lonVal: number | null = null;
    let altRef = 0;
    let altVal: number | null = null;

    parseIfdEntries(view, tiffStart, gpsIfdOffset, littleEndian, (tag, type, count, entryOffset) => {
      switch (tag) {
        case 0x0001:
          latRef = readTagString(view, tiffStart, entryOffset, type, count, littleEndian) || 'N';
          break;
        case 0x0002:
          latVal = readGpsDms(view, tiffStart, entryOffset, count, littleEndian);
          break;
        case 0x0003:
          lonRef = readTagString(view, tiffStart, entryOffset, type, count, littleEndian) || 'E';
          break;
        case 0x0004:
          lonVal = readGpsDms(view, tiffStart, entryOffset, count, littleEndian);
          break;
        case 0x0005:
          altRef = view.getUint8(entryOffset + 8);
          break;
        case 0x0006: {
          const ptr = tiffStart + view.getUint32(entryOffset + 8, littleEndian);
          altVal = readRational(view, ptr, littleEndian);
          break;
        }
        default:
          break;
      }
    });

    if (latVal !== null && lonVal !== null && Number.isFinite(latVal) && Number.isFinite(lonVal)) {
      const signedLat = latRef.toUpperCase().startsWith('S') ? -Math.abs(latVal) : Math.abs(latVal);
      const signedLon = lonRef.toUpperCase().startsWith('W') ? -Math.abs(lonVal) : Math.abs(lonVal);
      report.gps = {
        lat: Number(signedLat.toFixed(6)),
        lon: Number(signedLon.toFixed(6)),
        altitudeM:
          altVal !== null && Number.isFinite(altVal)
            ? Number((altRef === 1 ? -altVal : altVal).toFixed(1))
            : null,
      };
    }
  }

  if (report.gps) {
    report.parseNote = 'EXIF APP1 decoded — EMBEDDED GPS COORDINATES FOUND.';
  } else {
    report.parseNote = 'EXIF APP1 decoded — no GPS coordinate tags present in this file.';
  }

  return report;
}
