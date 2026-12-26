/**
 * Pro-Hacker Intelligence Module data & crypto helpers for the Satan Overdrive Terminal:
 * - Module 1: Maritime AIS Vessel Radar (Chennai Port & Bay of Bengal corridor)
 * - Module 2: Live ISS (wheretheiss.at) + ISRO Cartosat/EOS & Starlink orbital tracker
 * - Module 6: Browser Web Crypto API (AES-256-GCM + PBKDF2) encryption & scramble helpers
 */

export interface AisVessel {
  mmsi: string;
  name: string;
  vesselType: 'Container Ship' | 'Crude Oil Tanker' | 'Coast Guard Patrol' | 'Bulk Carrier';
  flag: string;
  speedKnots: number;
  headingDeg: number;
  latitude: number;
  longitude: number;
  status: string;
  destination: string;
  distanceKm: number;
}

export interface SatellitePass {
  noradId: string;
  name: string;
  agency: string;
  altitudeKm: number;
  velocityKmh: number;
  latitude: number;
  longitude: number;
  elevationDeg: number;
  isLiveApi: boolean;
  footprintKm: number;
}

export interface CipherPayload {
  ciphertextHex: string;
  ciphertextB64: string;
  ivHex: string;
  saltHex: string;
  algorithm: 'AES-256-GCM';
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Computes approximate elevation angle (degrees above horizon) of an orbiting body
 * relative to an observer on Earth's surface.
 */
function computeElevationDeg(
  obsLat: number,
  obsLon: number,
  satLat: number,
  satLon: number,
  altKm: number
): number {
  const R = 6371;
  const dSigma = haversineKm(obsLat, obsLon, satLat, satLon) / R;
  const rs = R + Math.max(100, altKm);
  const cosEl = (rs * Math.sin(dSigma)) / Math.sqrt(R * R + rs * rs - 2 * R * rs * Math.cos(dSigma));
  const clamped = Math.max(-1, Math.min(1, cosEl));
  const elev = Math.asin(Math.sqrt(Math.max(0, 1 - clamped * clamped))) * (180 / Math.PI);
  return dSigma > Math.acos(R / rs) ? -Math.round(Math.min(45, elev)) : Math.round(elev);
}

/**
 * Builds realistic live-drifting AIS maritime vessel telemetry in the
 * Chennai Port & Bay of Bengal corridor (13.08°N, 80.32°E).
 */
export function scanBayOfBengalVessels(observerLat: number, observerLon: number): AisVessel[] {
  const anchorLat = 13.08;
  const anchorLon = 80.32;
  const driftPhase = (Date.now() % 900000) / 900000;

  const templates: Array<Omit<AisVessel, 'latitude' | 'longitude' | 'distanceKm'> & { dLat: number; dLon: number }> = [
    {
      mmsi: '419001284',
      name: 'MV CHENNAI EXPRESS',
      vesselType: 'Container Ship',
      flag: 'India',
      speedKnots: 14.8,
      headingDeg: 18,
      status: 'Underway (Engine)',
      destination: 'INMAA · CHENNAI PORT',
      dLat: -0.025,
      dLon: 0.048,
    },
    {
      mmsi: '419009812',
      name: 'ICGS SAMUDRA PRABHA',
      vesselType: 'Coast Guard Patrol',
      flag: 'India',
      speedKnots: 21.4,
      headingDeg: 132,
      status: 'Patrol Vector',
      destination: 'BAY OF BENGAL EEZ',
      dLat: 0.042,
      dLon: 0.095,
    },
    {
      mmsi: '563184900',
      name: 'MT COROMANDEL STAR',
      vesselType: 'Crude Oil Tanker',
      flag: 'Singapore',
      speedKnots: 10.6,
      headingDeg: 254,
      status: 'Approach Corridor',
      destination: 'INENR · ENNORE',
      dLat: 0.145,
      dLon: 0.165,
    },
    {
      mmsi: '352910447',
      name: 'MV DECCAN TRADER',
      vesselType: 'Bulk Carrier',
      flag: 'Panama',
      speedKnots: 11.9,
      headingDeg: 196,
      status: 'Underway (Engine)',
      destination: 'INTUT · TUTICORIN',
      dLat: -0.118,
      dLon: 0.132,
    },
    {
      mmsi: '419004561',
      name: 'MV KATTUPALLI PIONEER',
      vesselType: 'Container Ship',
      flag: 'India',
      speedKnots: 0.4,
      headingDeg: 88,
      status: 'At Anchorage',
      destination: 'INKTP · KATTUPALLI',
      dLat: 0.195,
      dLon: 0.055,
    },
    {
      mmsi: '477823110',
      name: 'MT BENGAL VANGUARD',
      vesselType: 'Crude Oil Tanker',
      flag: 'Hong Kong',
      speedKnots: 13.1,
      headingDeg: 42,
      status: 'Outbound Transit',
      destination: 'SGSIN · SINGAPORE',
      dLat: -0.072,
      dLon: 0.245,
    },
    {
      mmsi: '419007339',
      name: 'ICGS VARUNA',
      vesselType: 'Coast Guard Patrol',
      flag: 'India',
      speedKnots: 18.7,
      headingDeg: 356,
      status: 'Coastal Security',
      destination: 'CHENNAI SECTOR',
      dLat: -0.165,
      dLon: 0.025,
    },
  ];

  return templates
    .map((t) => {
      const hdgRad = toRad(t.headingDeg);
      const driftDeg = t.speedKnots < 1 ? 0.001 : (driftPhase - 0.5) * 0.028;
      const lat = Number((anchorLat + t.dLat + Math.cos(hdgRad) * driftDeg).toFixed(5));
      const lon = Number((anchorLon + t.dLon + Math.sin(hdgRad) * driftDeg).toFixed(5));
      return {
        mmsi: t.mmsi,
        name: t.name,
        vesselType: t.vesselType,
        flag: t.flag,
        speedKnots: t.speedKnots,
        headingDeg: t.headingDeg,
        latitude: lat,
        longitude: lon,
        status: t.status,
        destination: t.destination,
        distanceKm: Number(haversineKm(observerLat, observerLon, lat, lon).toFixed(1)),
      };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);
}

/**
 * Fetches live ISS position from wheretheiss.at and combines it with live-propagated
 * overhead passes for ISRO Cartosat-3, EOS-06, GSAT-7A, and Starlink orbital trains.
 */
export async function scanSatellitesLive(observerLat: number, observerLon: number): Promise<SatellitePass[]> {
  const nowSec = Date.now() / 1000;
  let issLat = Number((observerLat + Math.sin(nowSec / 45) * 14).toFixed(4));
  let issLon = Number((observerLon + Math.cos(nowSec / 55) * 24).toFixed(4));
  let issAlt = 418.6;
  let issVel = 27584;
  let issFootprint = 4504;
  let issLiveApi = false;

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const resp = await fetch('https://api.wheretheiss.at/v1/satellites/25544', {
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (resp.ok) {
      const data = (await resp.json()) as {
        latitude?: number;
        longitude?: number;
        altitude?: number;
        velocity?: number;
        footprint?: number;
      };
      if (Number.isFinite(data.latitude) && Number.isFinite(data.longitude)) {
        issLat = Number(data.latitude!.toFixed(4));
        issLon = Number(data.longitude!.toFixed(4));
        issAlt = Number((data.altitude ?? 418.6).toFixed(1));
        issVel = Math.round(data.velocity ?? 27584);
        issFootprint = Math.round(data.footprint ?? 4504);
        issLiveApi = true;
      }
    }
  } catch {
    // Graceful silent fallback if offline/blocked
  }

  // Deterministic time-propagated LEO/GEO orbital tracks relative to Chennai / observer
  const cartoLat = Number((observerLat + Math.sin(nowSec / 38 + 0.6) * 11.2).toFixed(4));
  const cartoLon = Number((observerLon + Math.cos(nowSec / 42 + 0.4) * 6.8).toFixed(4));

  const eosLat = Number((observerLat + Math.cos(nowSec / 48 + 1.4) * 14.5).toFixed(4));
  const eosLon = Number((observerLon + Math.sin(nowSec / 52 + 1.1) * 9.2).toFixed(4));

  const starlinkALat = Number((observerLat + Math.sin(nowSec / 29 + 2.1) * 8.4).toFixed(4));
  const starlinkALon = Number((observerLon + Math.cos(nowSec / 31 + 0.8) * 10.6).toFixed(4));

  const starlinkBLat = Number((observerLat + Math.sin(nowSec / 29 + 2.32) * 8.4).toFixed(4));
  const starlinkBLon = Number((observerLon + Math.cos(nowSec / 31 + 1.02) * 10.6).toFixed(4));

  const gsatLat = 0.04;
  const gsatLon = 74.0;

  return [
    {
      noradId: '25544',
      name: 'ISS (ZARYA)',
      agency: 'NASA / ESA / JAXA / CSA',
      altitudeKm: issAlt,
      velocityKmh: issVel,
      latitude: issLat,
      longitude: issLon,
      elevationDeg: computeElevationDeg(observerLat, observerLon, issLat, issLon, issAlt),
      isLiveApi: issLiveApi,
      footprintKm: issFootprint,
    },
    {
      noradId: '44804',
      name: 'ISRO CARTOSAT-3',
      agency: 'ISRO (SSO Imaging)',
      altitudeKm: 509.4,
      velocityKmh: 27380,
      latitude: cartoLat,
      longitude: cartoLon,
      elevationDeg: computeElevationDeg(observerLat, observerLon, cartoLat, cartoLon, 509.4),
      isLiveApi: false,
      footprintKm: 2450,
    },
    {
      noradId: '54361',
      name: 'ISRO EOS-06 (OCEANSAT-3)',
      agency: 'ISRO (Bay of Bengal)',
      altitudeKm: 742.2,
      velocityKmh: 26912,
      latitude: eosLat,
      longitude: eosLon,
      elevationDeg: computeElevationDeg(observerLat, observerLon, eosLat, eosLon, 742.2),
      isLiveApi: false,
      footprintKm: 3180,
    },
    {
      noradId: '57188',
      name: 'STARLINK-30412 (TRAIN A)',
      agency: 'SpaceX LEO Mesh',
      altitudeKm: 547.8,
      velocityKmh: 27290,
      latitude: starlinkALat,
      longitude: starlinkALon,
      elevationDeg: computeElevationDeg(observerLat, observerLon, starlinkALat, starlinkALon, 547.8),
      isLiveApi: false,
      footprintKm: 2100,
    },
    {
      noradId: '57189',
      name: 'STARLINK-30413 (TRAIN B)',
      agency: 'SpaceX LEO Mesh',
      altitudeKm: 548.1,
      velocityKmh: 27288,
      latitude: starlinkBLat,
      longitude: starlinkBLon,
      elevationDeg: computeElevationDeg(observerLat, observerLon, starlinkBLat, starlinkBLon, 548.1),
      isLiveApi: false,
      footprintKm: 2100,
    },
    {
      noradId: '43864',
      name: 'ISRO GSAT-7A (GEO)',
      agency: 'ISRO (Indian Ocean)',
      altitudeKm: 35786,
      velocityKmh: 11070,
      latitude: gsatLat,
      longitude: gsatLon,
      elevationDeg: computeElevationDeg(observerLat, observerLon, gsatLat, gsatLon, 35786),
      isLiveApi: false,
      footprintKm: 13800,
    },
  ];
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Encrypts a plaintext note in-browser using Web Crypto API (PBKDF2 -> AES-256-GCM).
 */
export async function encryptAes256Gcm(plaintext: string, passphrase: string): Promise<CipherPayload> {
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  const key = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );

  const encryptedBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    enc.encode(plaintext)
  );
  const cipherBytes = new Uint8Array(encryptedBuf);

  return {
    ciphertextHex: bytesToHex(cipherBytes),
    ciphertextB64: bytesToBase64(cipherBytes),
    ivHex: bytesToHex(iv),
    saltHex: bytesToHex(salt),
    algorithm: 'AES-256-GCM',
  };
}

const SCRAMBLE_GLYPHS = '0123456789ABCDEF@#$%&*!/?<>[]{}';

export function scrambleCipherText(length: number, progress: number): string {
  const targetLen = Math.max(24, Math.min(length, 220));
  let out = '';
  for (let i = 0; i < targetLen; i++) {
    if (i > 0 && i % 48 === 0) out += '\n';
    if (Math.random() < progress * 0.42) {
      out += 'X';
    } else {
      out += SCRAMBLE_GLYPHS[Math.floor(Math.random() * SCRAMBLE_GLYPHS.length)];
    }
  }
  return out;
}
