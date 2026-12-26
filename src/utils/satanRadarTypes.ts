/**
 * Shared types & helpers for the Satan Overdrive Hacker Terminal:
 * live OpenSky ADS-B flight radar, Indian Railways route intel,
 * and direct Google Earth 3D coordinate launcher URLs.
 */

export type SatanTerminalTheme = 'green' | 'red';
export type FlightDataSource = 'airplanes.live' | 'opensky' | 'simulated-maa';

export const DEFAULT_CHENNAI_COORDS = {
  lat: 12.9623,
  lon: 80.1986,
  label: 'Chennai / Madipakkam (default)',
} as const;

export interface LiveFlight {
  icao24: string;
  callsign: string;
  originCountry: string;
  latitude: number;
  longitude: number;
  altitudeM: number;
  altitudeFt: number;
  velocityKmh: number;
  headingDeg: number;
  onGround: boolean;
  verticalRateMs: number;
  squawk: string;
  distanceKm: number;
}

export interface FlightAiBreakdown {
  airlineEstimate: string;
  aircraftProfile: string;
  phaseOfFlight: string;
  likelyCorridor: string;
  tacticalNotes: string[];
}

export interface TrainStation {
  code: string;
  name: string;
  day: number;
  arrival: string;
  departure: string;
  distanceKm: number;
  latitude: number;
  longitude: number;
  haltMin: number;
}

export interface TrainRouteIntel {
  trainNumber: string;
  trainName: string;
  trainType: string;
  zone: string;
  sourceStation: string;
  destinationStation: string;
  distanceKm: number;
  duration: string;
  operatingDays: string;
  avgSpeedKmh: number;
  liveStatusNote: string;
  stations: TrainStation[];
}

export const CHENNAI_QUICK_TRAINS = [
  { label: '12675 Kovai Exp', query: '12675 Kovai Express Chennai Central to Coimbatore' },
  { label: '12622 Tamil Nadu Exp', query: '12622 Tamil Nadu Express Chennai to New Delhi' },
  { label: '12007 Shatabdi', query: '12007 Chennai Central Mysuru Shatabdi Express' },
  { label: 'Beach–Tambaram EMU', query: 'Chennai Beach to Tambaram suburban railway route' },
] as const;

/**
 * Builds a direct Google Earth 3D web URL anchored at exact coordinates, altitude, distance, and heading.
 */
export function buildGoogleEarth3dUrl(
  lat: number,
  lon: number,
  altMeters = 500,
  headingDeg = 0,
  distMeters = 1500
): string {
  const safeLat = Number.isFinite(lat) ? lat.toFixed(6) : DEFAULT_CHENNAI_COORDS.lat.toFixed(6);
  const safeLon = Number.isFinite(lon) ? lon.toFixed(6) : DEFAULT_CHENNAI_COORDS.lon.toFixed(6);
  const safeAlt = Math.max(10, Math.round(Number.isFinite(altMeters) ? altMeters : 500));
  const safeDist = Math.max(250, Math.round(Number.isFinite(distMeters) ? distMeters : 1500));
  const safeHeading = ((Math.round(Number.isFinite(headingDeg) ? headingDeg : 0) % 360) + 360) % 360;
  return `https://earth.google.com/web/@${safeLat},${safeLon},${safeAlt}a,${safeDist}d,35y,${safeHeading}h,68t,0r`;
}

export function headingToCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}

function calcHaversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Generates realistic ADS-B corridor telemetry around the user's position
 * (defaulting to Chennai / MAA approaches) when live ADS-B feeds are rate-limited or CORS-blocked.
 */
export function generateFallbackFlights(centerLat: number, centerLon: number): LiveFlight[] {
  const baseLat = Number.isFinite(centerLat) ? centerLat : DEFAULT_CHENNAI_COORDS.lat;
  const baseLon = Number.isFinite(centerLon) ? centerLon : DEFAULT_CHENNAI_COORDS.lon;
  // Subtle time-based drift so repeated scans show realistic heading progression
  const driftPhase = (Date.now() % 600000) / 600000;

  const templates = [
    { icao24: '800b42', callsign: 'IGO6124', originCountry: 'India', dLat: 0.032, dLon: -0.028, altFt: 2850, velKmh: 288, hdg: 251, vr: -3.8, sqk: '4211', onGround: false },
    { icao24: '800419', callsign: 'AIC540', originCountry: 'India', dLat: 0.095, dLon: 0.112, altFt: 11400, velKmh: 590, hdg: 342, vr: 9.2, sqk: '1724', onGround: false },
    { icao24: '800d91', callsign: 'AXB819', originCountry: 'India', dLat: -0.145, dLon: 0.088, altFt: 18600, velKmh: 712, hdg: 128, vr: -6.4, sqk: '5307', onGround: false },
    { icao24: '76cda4', callsign: 'SIA528', originCountry: 'Singapore', dLat: 0.198, dLon: 0.285, altFt: 33000, velKmh: 846, hdg: 294, vr: 0.0, sqk: '2145', onGround: false },
    { icao24: '8963c8', callsign: 'UAE544', originCountry: 'United Arab Emirates', dLat: -0.228, dLon: -0.242, altFt: 24100, velKmh: 765, hdg: 68, vr: -7.1, sqk: '3412', onGround: false },
    { icao24: '8009f5', callsign: 'SEJ218', originCountry: 'India', dLat: 0.015, dLon: -0.068, altFt: 1450, velKmh: 262, hdg: 70, vr: -3.1, sqk: '4608', onGround: false },
    { icao24: '80112a', callsign: 'IGO437', originCountry: 'India', dLat: -0.052, dLon: 0.044, altFt: 7200, velKmh: 468, hdg: 196, vr: 8.5, sqk: '6019', onGround: false },
    { icao24: '06a1e2', callsign: 'QTR528', originCountry: 'Qatar', dLat: 0.342, dLon: -0.215, altFt: 36000, velKmh: 868, hdg: 109, vr: 0.0, sqk: '2753', onGround: false },
  ];

  return templates
    .map((t) => {
      const hdgRad = (t.hdg * Math.PI) / 180;
      const offsetDeg = (driftPhase - 0.5) * 0.045;
      const lat = Number((baseLat + t.dLat + Math.cos(hdgRad) * offsetDeg).toFixed(5));
      const lon = Number((baseLon + t.dLon + Math.sin(hdgRad) * offsetDeg).toFixed(5));
      const altitudeFt = t.altFt;
      const altitudeM = Math.round(altitudeFt * 0.3048);
      return {
        icao24: t.icao24,
        callsign: t.callsign,
        originCountry: t.originCountry,
        latitude: lat,
        longitude: lon,
        altitudeM,
        altitudeFt,
        velocityKmh: t.velKmh,
        headingDeg: t.hdg,
        onGround: t.onGround,
        verticalRateMs: t.vr,
        squawk: t.sqk,
        distanceKm: Number(calcHaversineKm(baseLat, baseLon, lat, lon).toFixed(1)),
      };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);
}
