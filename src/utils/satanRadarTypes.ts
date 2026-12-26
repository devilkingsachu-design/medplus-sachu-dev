/**
 * Shared types & helpers for the Satan Overdrive Hacker Terminal:
 * live OpenSky ADS-B flight radar, Indian Railways route intel,
 * and direct Google Earth 3D coordinate launcher URLs.
 */

export type SatanTerminalTheme = 'green' | 'red';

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
 * Builds a direct Google Earth 3D web URL anchored at exact coordinates and altitude.
 */
export function buildGoogleEarth3dUrl(lat: number, lon: number, altMeters = 500): string {
  const safeLat = Number.isFinite(lat) ? lat.toFixed(6) : DEFAULT_CHENNAI_COORDS.lat.toFixed(6);
  const safeLon = Number.isFinite(lon) ? lon.toFixed(6) : DEFAULT_CHENNAI_COORDS.lon.toFixed(6);
  const safeAlt = Math.max(10, Math.round(Number.isFinite(altMeters) ? altMeters : 500));
  return `https://earth.google.com/web/@${safeLat},${safeLon},${safeAlt}a,1500d,35y,0h,60t,0r`;
}

export function headingToCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}
