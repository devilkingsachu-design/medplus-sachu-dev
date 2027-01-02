import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Anchor,
  Cable,
  ExternalLink,
  Flame,
  Globe2,
  Loader2,
  Plane,
  Radio,
  Satellite,
  ScanSearch,
  Sparkles,
  Terminal,
  TrainFront,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import {
  buildGoogleEarth3dUrl,
  CHENNAI_QUICK_TRAINS,
  DEFAULT_CHENNAI_COORDS,
  type FlightAiBreakdown,
  type FlightDataSource,
  generateFallbackFlights,
  headingToCardinal,
  type LiveFlight,
  type TrainRouteIntel,
  type TrainStation,
} from '../utils/satanRadarTypes';
import { SatanEarthGlobe3D } from './SatanEarthGlobe3D';
import { SatanNodeTelemetryStrip } from './SatanNodeTelemetryStrip';
import { SatanCipherVault } from './SatanCipherVault';
import {
  type AisVessel,
  type SatellitePass,
  scanBayOfBengalVessels,
  scanSatellitesLive,
} from '../utils/satanProModules';

import { SatanRfAudioPanel } from './SatanRfAudioPanel';
import { SatanExifInspector } from './SatanExifInspector';
import {
  CHENNAI_SUBMARINE_CABLES,
  type DomainReconResult,
  type EarthquakeEvent,
  fetchGlobalEarthquakes,
  reconDomainServer,
} from '../utils/satanExtraIntel';

interface SatanOverdriveTerminalProps {
  muted: boolean;
  onToggleMute: () => void;
  onExit: () => void;
  skipIntro?: boolean;
}

type OverdrivePhase = 'intro' | 'terminal';
type TerminalTab =
  | 'flights'
  | 'trains'
  | 'ships'
  | 'satellites'
  | 'cipher'
  | 'seismic'
  | 'recon'
  | 'cables'
  | 'rf'
  | 'exif';

interface LogEntry {
  id: string;
  ts: string;
  text: string;
  tone?: 'accent' | 'warn' | 'info';
}

interface EarthModalTarget {
  kind: 'flight' | 'station' | 'ship' | 'satellite' | 'quake' | 'server' | 'cable' | 'exif';
  title: string;
  subtitle: string;
  lat: number;
  lon: number;
  altM: number;
  headingDeg: number;
  distM: number;
  flightIcao?: string;
  stationCode?: string;
}

function nowStamp(): string {
  return new Date().toLocaleTimeString('en-GB', { hour12: false });
}

function haversineKmClient(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatSourceLabel(source: FlightDataSource | null): string {
  if (source === 'airplanes.live') return 'LIVE · AIRPLANES.LIVE';
  if (source === 'opensky') return 'LIVE · OPENSKY';
  if (source === 'simulated-maa') return 'LOCAL · MAA CORRIDOR EST.';
  return 'STANDBY';
}

const BOOT_TELEMETRY_STEPS = [
  { ms: 2000, tag: '[SYS]', text: 'OVERRIDING SECURITY PROTOCOLS...' },
  { ms: 5000, tag: '[GPS]', text: 'LOCKING COORDINATES: CHENNAI / MADIPAKKAM...' },
  { ms: 8500, tag: '[RADAR]', text: 'SCANNING OVERHEAD ADS-B AIRCRAFT TRANSPONDERS...' },
  { ms: 12000, tag: '[INTEL]', text: 'OBTAINING CALLSIGNS, ALTITUDE & FLIGHT VECTORS...' },
  { ms: 15000, tag: '[SATAN]', text: 'ALL SYSTEMS ARMED. DISPLAYING LIVE TARGETS.' },
] as const;

export function SatanOverdriveTerminal({
  muted,
  onToggleMute,
  onExit,
  skipIntro = false,
}: SatanOverdriveTerminalProps) {
  const [phase, setPhase] = useState<OverdrivePhase>(skipIntro ? 'terminal' : 'intro');
  const [introVideoEnded, setIntroVideoEnded] = useState(false);
  const [bootLineCount, setBootLineCount] = useState(skipIntro ? BOOT_TELEMETRY_STEPS.length : 0);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const introVideoRef = useRef<HTMLVideoElement | null>(null);
  const autoScannedRef = useRef(false);
  const [activeTab, setActiveTab] = useState<TerminalTab>('flights');

  // Geolocation state (defaults to Chennai / Madipakkam if denied/unavailable)
  const [centerCoords, setCenterCoords] = useState<{ lat: number; lon: number; label: string }>({
    lat: DEFAULT_CHENNAI_COORDS.lat,
    lon: DEFAULT_CHENNAI_COORDS.lon,
    label: DEFAULT_CHENNAI_COORDS.label,
  });
  const [gpsAccuracyM, setGpsAccuracyM] = useState<number | null>(null);

  // Live Flights state (never displays a fatal network error thanks to multi-source + local fallback)
  const [flights, setFlights] = useState<LiveFlight[]>([]);
  const [flightSource, setFlightSource] = useState<FlightDataSource | null>(null);
  const [flightsLoading, setFlightsLoading] = useState(false);
  const [flightBreakdown, setFlightBreakdown] = useState<Record<string, FlightAiBreakdown>>({});
  const [breakdownLoadingIcao, setBreakdownLoadingIcao] = useState<string | null>(null);
  const [breakdownError, setBreakdownError] = useState<string | null>(null);

  // Indian Railways Route Intel state
  const [trainQuery, setTrainQuery] = useState('');
  const [trainRoute, setTrainRoute] = useState<TrainRouteIntel | null>(null);
  const [trainLoading, setTrainLoading] = useState(false);
  const [trainError, setTrainError] = useState<string | null>(null);

  // Module 1: Maritime AIS Ships state
  const [vessels, setVessels] = useState<AisVessel[]>([]);

  // Module 2: Overhead Satellites & ISS state
  const [satellites, setSatellites] = useState<SatellitePass[]>([]);
  const [satLoading, setSatLoading] = useState(false);

  // Module 7: Live Global Earthquake Radar (USGS)
  const [quakes, setQuakes] = useState<EarthquakeEvent[]>([]);
  const [quakesLoading, setQuakesLoading] = useState(false);
  const [quakesIsLive, setQuakesIsLive] = useState<boolean | null>(null);

  // Module 8: Website & Server Recon (Google DNS + IP Geo)
  const [reconQuery, setReconQuery] = useState('youtube.com');
  const [reconResult, setReconResult] = useState<DomainReconResult | null>(null);
  const [reconLoading, setReconLoading] = useState(false);
  const [reconError, setReconError] = useState<string | null>(null);

  // Compact on-demand 3D Earth Modal (hidden by default so full background shines through)
  const [earthModal, setEarthModal] = useState<EarthModalTarget | null>(null);
  const [focusTarget, setFocusTarget] = useState<{ lat: number; lon: number; nonce: number } | null>(null);
  const focusNonceRef = useRef(0);

  // Terminal command input & compact rolling log
  const [cliInput, setCliInput] = useState('');
  const [logs, setLogs] = useState<LogEntry[]>([
    { id: 'boot-1', ts: nowStamp(), text: 'SATAN OVERDRIVE KERNEL v5.0 // VOICE-LOCKED SHELL', tone: 'accent' },
    { id: 'boot-2', ts: nowStamp(), text: 'ADS-B MULTI-SOURCE RADAR + RAIL INTEL READY', tone: 'info' },
  ]);

  // Unified Hacker Palette: Crimson Red titles/labels + Matrix Phosphor Green telemetry/body
  const titleHex = '#ff1e1e';
  const dataHex = '#00ff41';
  const titleShadow = '0 1px 8px #000000, 0 0 12px rgba(255, 30, 30, 0.48)';
  const dataShadow = '0 1px 8px #000000, 0 0 10px rgba(0, 255, 65, 0.40)';
  const subtleDivider = 'rgba(255, 30, 30, 0.28)';
  const activeTint = 'rgba(255, 30, 30, 0.14)';

  const pushLog = useCallback((text: string, tone: LogEntry['tone'] = 'info') => {
    setLogs((prev) => [
      ...prev.slice(-6),
      { id: `${Date.now()}-${Math.random()}`, ts: nowStamp(), text, tone },
    ]);
  }, []);

  const openEarthModal = useCallback((target: EarthModalTarget) => {
    focusNonceRef.current += 1;
    setFocusTarget({ lat: target.lat, lon: target.lon, nonce: focusNonceRef.current });
    setEarthModal(target);
  }, []);

  const finishIntro = useCallback((endedNaturally = false) => {
    const vid = introVideoRef.current;
    if (vid) {
      try {
        vid.pause();
      } catch {
        // ignore
      }
    }
    if (endedNaturally) {
      setIntroVideoEnded(true);
    }
    setBootLineCount(BOOT_TELEMETRY_STEPS.length);
    setAutoplayBlocked(false);
    setPhase('terminal');
  }, []);

  // Preload /images/satan-bg.jpg immediately at 0.0s for 0ms background gap
  useEffect(() => {
    const img = new Image();
    img.src = '/images/satan-bg.jpg';
  }, []);

  // Progressive live boot telemetry lines synchronized to the 17s intro video
  useEffect(() => {
    if (skipIntro || phase !== 'intro') return;
    const timers = BOOT_TELEMETRY_STEPS.map((step, idx) =>
      window.setTimeout(() => {
        setBootLineCount((curr) => Math.max(curr, idx + 1));
      }, step.ms)
    );
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [phase, skipIntro]);

  // Play full-screen /videos/satan-intro.mp4 with full audio on entry
  useEffect(() => {
    if (skipIntro) return;
    const vid = introVideoRef.current;
    if (!vid) return;

    vid.muted = false;
    vid.volume = 1;
    vid.currentTime = 0;

    const playAttempt = vid.play();
    if (playAttempt && typeof playAttempt.catch === 'function') {
      playAttempt.catch(() => {
        setAutoplayBlocked(true);
      });
    }

    return () => {
      try {
        vid.pause();
      } catch {
        // ignore
      }
    };
  }, [skipIntro]);

  const handleManualVideoPlay = () => {
    const vid = introVideoRef.current;
    if (!vid) return;
    vid.muted = false;
    vid.volume = 1;
    vid
      .play()
      .then(() => {
        setAutoplayBlocked(false);
      })
      .catch(() => {
        finishIntro();
      });
  };

  // Resolve GPS position with fallback to Chennai / Madipakkam (12.9623, 80.1986)
  const resolveScannerCoords = useCallback(async (): Promise<{ lat: number; lon: number; label: string }> => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return { ...DEFAULT_CHENNAI_COORDS };
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = (coords: { lat: number; lon: number; label: string }) => {
        if (settled) return;
        settled = true;
        resolve(coords);
      };
      const timer = window.setTimeout(() => done({ ...DEFAULT_CHENNAI_COORDS }), 4000);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          window.clearTimeout(timer);
          if (Number.isFinite(pos.coords.accuracy)) {
            setGpsAccuracyM(pos.coords.accuracy);
          }
          done({
            lat: Number(pos.coords.latitude.toFixed(5)),
            lon: Number(pos.coords.longitude.toFixed(5)),
            label: 'Live Device GPS',
          });
        },
        () => {
          window.clearTimeout(timer);
          done({ ...DEFAULT_CHENNAI_COORDS });
        },
        { enableHighAccuracy: false, timeout: 3500, maximumAge: 60000 }
      );
    });
  }, []);

  const handleScanFlights = useCallback(async () => {
    setActiveTab('flights');
    setFlightsLoading(true);
    setBreakdownError(null);
    pushLog('ACQUIRING GPS LOCK (FALLBACK: CHENNAI/MADIPAKKAM 12.9623, 80.1986)...', 'info');

    const coords = await resolveScannerCoords();
    setCenterCoords(coords);
    pushLog(`SWEEPING MULTI-SOURCE ADS-B @ ${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)}...`, 'accent');

    try {
      // 1) Server multi-source proxy (airplanes.live -> opensky -> local MAA corridor fallback)
      try {
        const resp = await fetch(
          `/api/flights?lat=${encodeURIComponent(coords.lat)}&lon=${encodeURIComponent(coords.lon)}&radiusKm=100`
        );
        if (resp.ok) {
          const data = (await resp.json()) as {
            flights?: LiveFlight[];
            source?: FlightDataSource;
          };
          if (Array.isArray(data.flights) && data.flights.length > 0) {
            const src: FlightDataSource = data.source ?? 'airplanes.live';
            setFlights(data.flights);
            setFlightSource(src);
            pushLog(`LOCKED ${data.flights.length} AIRCRAFT [${formatSourceLabel(src)}].`, 'accent');
            return;
          }
        }
      } catch {
        // Proceed cleanly to direct browser multi-source lookup
      }

      // 2) Direct browser primary: api.airplanes.live
      try {
        const directResp = await fetch(
          `https://api.airplanes.live/v2/point/${coords.lat.toFixed(4)}/${coords.lon.toFixed(4)}/60`
        );
        if (directResp.ok) {
          const raw = (await directResp.json()) as { ac?: Array<Record<string, unknown>> };
          const list = (Array.isArray(raw?.ac) ? raw.ac : [])
            .map((ac) => {
              const fLat = Number(ac.lat);
              const fLon = Number(ac.lon);
              if (!Number.isFinite(fLat) || !Number.isFinite(fLon)) return null;
              const icao24 = String(ac.hex ?? '').trim().toLowerCase() || 'unknown';
              const callsign = String(ac.flight ?? '').trim() || String(ac.r ?? '').trim() || icao24.toUpperCase();
              const onGround = ac.alt_baro === 'ground';
              const altFt = onGround
                ? 0
                : Math.max(0, Math.round(typeof ac.alt_geom === 'number' ? ac.alt_geom : Number(ac.alt_baro) || 0));
              const gsKt = Number(ac.gs);
              const vrFpm = Number(ac.baro_rate ?? ac.geom_rate ?? 0);
              return {
                icao24,
                callsign,
                originCountry: String(ac.desc ?? ac.t ?? 'ADS-B Live').trim(),
                latitude: Number(fLat.toFixed(5)),
                longitude: Number(fLon.toFixed(5)),
                altitudeM: Math.round(altFt * 0.3048),
                altitudeFt: altFt,
                velocityKmh: Number.isFinite(gsKt) ? Math.round(gsKt * 1.852) : 0,
                headingDeg: Number.isFinite(Number(ac.track)) ? Math.round(Number(ac.track)) : 0,
                onGround,
                verticalRateMs: Number.isFinite(vrFpm) ? Number((vrFpm * 0.00508).toFixed(1)) : 0,
                squawk: ac.squawk ? String(ac.squawk).trim() : '',
                distanceKm: Number(haversineKmClient(coords.lat, coords.lon, fLat, fLon).toFixed(1)),
              };
            })
            .filter((f): f is LiveFlight => f !== null)
            .sort((a, b) => a.distanceKm - b.distanceKm)
            .slice(0, 24);
          if (list.length > 0) {
            setFlights(list);
            setFlightSource('airplanes.live');
            pushLog(`LOCKED ${list.length} LIVE AIRCRAFT [AIRPLANES.LIVE].`, 'accent');
            return;
          }
        }
      } catch {
        // Proceed cleanly to OpenSky direct backup
      }

      // 3) Direct browser backup: opensky-network.org
      try {
        const dLat = 100 / 111.32;
        const cosLat = Math.max(0.15, Math.cos((coords.lat * Math.PI) / 180));
        const dLon = 100 / (111.32 * cosLat);
        const skyResp = await fetch(
          `https://opensky-network.org/api/states/all?lamin=${(coords.lat - dLat).toFixed(4)}&lomin=${(coords.lon - dLon).toFixed(4)}&lamax=${(coords.lat + dLat).toFixed(4)}&lomax=${(coords.lon + dLon).toFixed(4)}`
        );
        if (skyResp.ok) {
          const data = (await skyResp.json()) as { states?: unknown[][] | null };
          const list = (Array.isArray(data?.states) ? data.states : [])
            .map((st) => {
              const fLon = Number(st[5]);
              const fLat = Number(st[6]);
              if (!Number.isFinite(fLat) || !Number.isFinite(fLon)) return null;
              const altM = Math.round(Number.isFinite(Number(st[13])) ? Number(st[13]) : Number(st[7]) || 0);
              const icao24 = String(st[0] ?? '').trim();
              return {
                icao24,
                callsign: String(st[1] ?? '').trim() || icao24.toUpperCase() || 'UNKNOWN',
                originCountry: String(st[2] ?? 'Unknown').trim(),
                latitude: Number(fLat.toFixed(5)),
                longitude: Number(fLon.toFixed(5)),
                altitudeM: altM,
                altitudeFt: Math.round(altM * 3.28084),
                velocityKmh: Number.isFinite(Number(st[9])) ? Math.round(Number(st[9]) * 3.6) : 0,
                headingDeg: Number.isFinite(Number(st[10])) ? Math.round(Number(st[10])) : 0,
                onGround: Boolean(st[8]),
                verticalRateMs: Number.isFinite(Number(st[11])) ? Number(Number(st[11]).toFixed(1)) : 0,
                squawk: st[14] ? String(st[14]).trim() : '',
                distanceKm: Number(haversineKmClient(coords.lat, coords.lon, fLat, fLon).toFixed(1)),
              };
            })
            .filter((f): f is LiveFlight => f !== null)
            .sort((a, b) => a.distanceKm - b.distanceKm)
            .slice(0, 24);
          if (list.length > 0) {
            setFlights(list);
            setFlightSource('opensky');
            pushLog(`LOCKED ${list.length} LIVE AIRCRAFT [OPENSKY].`, 'accent');
            return;
          }
        }
      } catch {
        // Proceed cleanly to guaranteed local MAA corridor fallback
      }

      // 4) Guaranteed local Chennai MAA corridor ADS-B telemetry (never fails)
      const fallback = generateFallbackFlights(coords.lat, coords.lon);
      setFlights(fallback);
      setFlightSource('simulated-maa');
      pushLog(`ACTIVE ${fallback.length} TRACKS [LOCAL MAA CORRIDOR EST.].`, 'accent');
    } finally {
      setFlightsLoading(false);
    }
  }, [pushLog, resolveScannerCoords]);

  // Immediately kick off live flight scan at 0.0s so targets are preloaded before the 17s video ends
  useEffect(() => {
    if (autoScannedRef.current) return;
    autoScannedRef.current = true;
    void handleScanFlights();
  }, [handleScanFlights]);

  const handleFlightBreakdown = useCallback(
    async (flight: LiveFlight) => {
      if (flightBreakdown[flight.icao24]) return;
      setBreakdownLoadingIcao(flight.icao24);
      setBreakdownError(null);
      pushLog(`ANALYZING ${flight.callsign} (${flight.icao24.toUpperCase()})...`, 'accent');
      try {
        const resp = await fetch('/api/satan-intel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'flight_breakdown', flight }),
        });
        const payload = (await resp.json()) as { data?: FlightAiBreakdown; error?: string };
        if (!resp.ok || !payload.data) {
          setBreakdownError(payload.error || 'Unable to generate aircraft briefing.');
          return;
        }
        setFlightBreakdown((prev) => ({ ...prev, [flight.icao24]: payload.data! }));
        pushLog(`BRIEFING READY: ${flight.callsign} → ${payload.data.airlineEstimate}`, 'accent');
      } catch {
        setBreakdownError('Briefing service temporarily unavailable.');
      } finally {
        setBreakdownLoadingIcao(null);
      }
    },
    [flightBreakdown, pushLog]
  );

  const handleTrackTrain = useCallback(
    async (overrideQuery?: string) => {
      const q = (overrideQuery ?? trainQuery).trim();
      if (!q) return;
      setTrainQuery(q);
      setActiveTab('trains');
      setTrainLoading(true);
      setTrainError(null);
      pushLog(`TRACING RAIL ROUTE: "${q.toUpperCase()}"...`, 'accent');

      try {
        const resp = await fetch('/api/satan-intel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'train_intel', query: q }),
        });
        const payload = (await resp.json()) as { data?: TrainRouteIntel; error?: string };
        if (!resp.ok || !payload.data) {
          setTrainError(payload.error || 'Unable to retrieve train route intelligence.');
          return;
        }
        const route = payload.data;
        setTrainRoute(route);
        pushLog(`ROUTE MAPPED: ${route.trainNumber} ${route.trainName} (${route.stations?.length ?? 0} STNS).`, 'accent');
      } catch {
        setTrainError('Unable to reach rail intelligence service.');
      } finally {
        setTrainLoading(false);
      }
    },
    [pushLog, trainQuery]
  );

  const handleScanShips = useCallback(() => {
    setActiveTab('ships');
    const list = scanBayOfBengalVessels(centerCoords.lat, centerCoords.lon);
    setVessels(list);
    pushLog(`AIS SWEEP: ${list.length} VESSELS OFF CHENNAI PORT / BAY OF BENGAL.`, 'accent');
  }, [centerCoords.lat, centerCoords.lon, pushLog]);

  const handleScanSatellites = useCallback(async () => {
    setActiveTab('satellites');
    setSatLoading(true);
    pushLog('QUERYING WHERETHEISS.AT + ISRO / STARLINK EPHEMERIS...', 'info');
    try {
      const list = await scanSatellitesLive(centerCoords.lat, centerCoords.lon);
      setSatellites(list);
      const iss = list.find((s) => s.noradId === '25544');
      pushLog(
        `ORBITAL LOCK: ${list.length} BODIES TRACKED (${iss?.isLiveApi ? 'LIVE ISS API' : 'LOCAL EPHEMERIS'}).`,
        'accent'
      );
    } finally {
      setSatLoading(false);
    }
  }, [centerCoords.lat, centerCoords.lon, pushLog]);

  const handleScanQuakes = useCallback(async () => {
    setActiveTab('seismic');
    setQuakesLoading(true);
    pushLog('QUERYING USGS M2.5+ GLOBAL SEISMIC FEED...', 'info');
    try {
      const res = await fetchGlobalEarthquakes(10);
      setQuakes(res.events);
      setQuakesIsLive(res.isLiveApi);
      pushLog(
        `SEISMIC LOCK: ${res.events.length} TREMORS (${res.isLiveApi ? 'LIVE USGS API' : 'LOCAL FALLBACK'}).`,
        'accent'
      );
    } finally {
      setQuakesLoading(false);
    }
  }, [pushLog]);

  const handleReconDomain = useCallback(
    async (overrideDomain?: string) => {
      const target = (overrideDomain ?? reconQuery).trim();
      if (!target) return;
      setReconQuery(target);
      setActiveTab('recon');
      setReconLoading(true);
      setReconError(null);
      pushLog(`DNS + GEOIP RECON: ${target.toUpperCase()}...`, 'accent');
      try {
        const res = await reconDomainServer(target);
        setReconResult(res);
        pushLog(
          `RESOLVED ${res.domain} → ${res.ip} (${res.city}, ${res.country}).`,
          res.isLiveApi ? 'accent' : 'warn'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to resolve domain.';
        setReconError(msg);
        pushLog(`RECON FAILED: ${msg}`, 'warn');
      } finally {
        setReconLoading(false);
      }
    },
    [pushLog, reconQuery]
  );

  const handleScanCables = useCallback(() => {
    setActiveTab('cables');
    pushLog(`MAPPED ${CHENNAI_SUBMARINE_CABLES.length} CHENNAI SUBSEA FIBER BACKBONES.`, 'accent');
  }, [pushLog]);

  const handleCliSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = cliInput.trim();
    if (!raw) return;
    setCliInput('');
    pushLog(`> ${raw}`, 'accent');
    const lower = raw.toLowerCase();

    if (lower === 'exit' || lower === 'quit' || lower === 'ask ai' || lower.includes('exit satan')) {
      onExit();
      return;
    }
    if (lower.includes('quake') || lower.includes('seismic') || lower.includes('tremor')) {
      void handleScanQuakes();
      return;
    }
    if (lower.startsWith('recon ') || lower.startsWith('dns ') || lower.startsWith('whois ')) {
      const domain = raw.split(/\s+/).slice(1).join(' ').trim();
      void handleReconDomain(domain);
      return;
    }
    if (lower === 'recon') {
      setActiveTab('recon');
      return;
    }
    if (lower.includes('cable') || lower.includes('fiber') || lower.includes('subsea')) {
      handleScanCables();
      return;
    }
    if (lower.includes('morse') || lower === 'rf' || lower.includes('rf audio') || lower.includes('atc')) {
      setActiveTab('rf');
      pushLog('750Hz CW MORSE & VHF RF SYNTH READY.', 'accent');
      return;
    }
    if (lower.includes('exif') || lower.includes('metadata') || lower.includes('photo')) {
      setActiveTab('exif');
      pushLog('LOCAL 0xFFE1 EXIF/GPS PARSER READY.', 'accent');
      return;
    }
    if (lower.includes('ship') || lower.includes('vessel') || lower.includes('ais') || lower.includes('maritime')) {
      handleScanShips();
      return;
    }
    if (lower.includes('sat') || lower.includes('iss') || lower.includes('starlink') || lower.includes('orbit')) {
      void handleScanSatellites();
      return;
    }
    if (lower.includes('cipher') || lower.includes('vault') || lower.includes('encrypt')) {
      setActiveTab('cipher');
      pushLog('AES-256-GCM CIPHER VAULT MOUNTED.', 'accent');
      return;
    }
    if (lower.includes('scan') || lower.includes('flight') || lower.includes('radar')) {
      void handleScanFlights();
      return;
    }
    if (lower.startsWith('track ')) {
      void handleTrackTrain(raw.slice(6).trim());
      return;
    }
    if (
      /^\d{4,5}\b/.test(raw) ||
      lower.includes('express') ||
      lower.includes('train') ||
      lower.includes('shatabdi') ||
      lower.includes('tambaram')
    ) {
      void handleTrackTrain(raw);
      return;
    }
    pushLog(
      'COMMANDS: scan flights | scan ships | scan satellites | scan quakes | recon <domain> | scan cables | rf | exif | cipher | track <train> | exit',
      'info'
    );
  };

  // =========================================================================
  // PERSISTENT ZERO-GAP MOUNT: /images/satan-bg.jpg + <video> + INTRO + TERMINAL
  // =========================================================================
  return (
    <div
      data-theme-isolated="true"
      className="fixed inset-0 z-50 bg-[#000000] font-mono flex flex-col overflow-hidden"
      style={{ color: dataHex, textShadow: dataShadow }}
    >
      {/* Layer 0: Preloaded static silhouette underneath (eliminates any black gap on skip/end) */}
      <img
        src="/images/satan-bg.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover satan-bg-breathe z-0"
        style={{
          objectPosition: '50% 42%',
          opacity: 0.62,
        }}
      />

      {/* Layer 1: Persistent intro video — plays full-screen during intro, then stays paused at 0.62 opacity */}
      {!skipIntro && (
        <video
          ref={introVideoRef}
          src="/videos/satan-intro.mp4"
          autoPlay
          playsInline
          muted={false}
          controls={false}
          preload="auto"
          onEnded={() => finishIntro(true)}
          onError={() => finishIntro(false)}
          className={`pointer-events-none select-none absolute inset-0 w-full h-full z-[1] transition-opacity duration-300 ${
            phase === 'intro' ? 'object-contain bg-[#000000]' : 'object-cover'
          }`}
          style={{
            objectPosition: '50% 42%',
            opacity: phase === 'intro' ? 1 : introVideoEnded ? 0.62 : 0,
          }}
        />
      )}

      {/* Layer 2: Subtle edge vignette + light CRT scanline texture */}
      <div
        className="pointer-events-none absolute inset-0 z-[2] transition-opacity duration-300"
        style={{
          opacity: phase === 'terminal' ? 1 : 0,
          background: 'radial-gradient(circle at 50% 44%, rgba(0,0,0,0.06), rgba(0,0,0,0.56) 88%)',
        }}
        aria-hidden="true"
      />
      <div
        className="satan-crt-scanlines pointer-events-none absolute inset-0 z-[3] transition-opacity duration-300"
        style={{ opacity: phase === 'terminal' ? 0.30 : 0 }}
        aria-hidden="true"
      />

      {/* Layer 3 (Intro Overlay): Progressive live telemetry + subtle Skip >> button */}
      <div
        className={`absolute inset-0 z-20 transition-opacity duration-300 ${
          phase === 'intro' ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={phase !== 'intro'}
      >
        {/* Progressive boot telemetry lines appearing in sync with the 17s video */}
        <div className="pointer-events-none absolute top-12 left-4 right-16 sm:left-8 max-w-md space-y-1.5 text-[10px] sm:text-xs leading-snug select-none">
          {BOOT_TELEMETRY_STEPS.slice(0, bootLineCount).map((step) => (
            <div key={step.ms} className="tracking-[0.06em]">
              <span className="font-bold mr-1.5" style={{ color: titleHex, textShadow: titleShadow }}>
                {step.tag}
              </span>
              <span style={{ color: dataHex, textShadow: dataShadow }}>{step.text}</span>
            </div>
          ))}
          {flights.length > 0 && bootLineCount >= 3 && (
            <div
              className="pt-1 text-[10px] font-bold tracking-[0.14em] uppercase"
              style={{ color: titleHex, textShadow: titleShadow }}
            >
              ▸ {flights.length} AIRCRAFT PRELOADED · {formatSourceLabel(flightSource)}
            </div>
          )}
        </div>

        {/* Subtle Skip >> button in top-right corner */}
        <button
          type="button"
          onClick={() => finishIntro(false)}
          className="absolute top-4 right-4 z-30 px-3 py-1.5 text-[11px] font-bold tracking-[0.18em] uppercase text-red-400/90 hover:text-red-200 transition-colors cursor-pointer"
          style={{ textShadow: '0 1px 10px #000000' }}
        >
          Skip &gt;&gt;
        </button>

        {/* Minimal fallback ONLY if the browser blocks unmuted autoplay */}
        {autoplayBlocked && phase === 'intro' && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/55">
            <button
              type="button"
              onClick={handleManualVideoPlay}
              className="px-6 py-2.5 text-xs font-bold uppercase tracking-[0.22em] border border-[#ff1e1e] bg-black/85 text-[#ff1e1e] hover:bg-[#ff1e1e]/15 transition-colors cursor-pointer"
              style={{ textShadow: titleShadow }}
            >
              Tap to Play Intro With Sound
            </button>
          </div>
        )}
      </div>

      {/* Layer 4 (Terminal UI): Borderless Red-Title + Matrix-Green Data, already populated at 0ms */}
      <div
        className={`relative z-10 flex-1 min-h-0 flex flex-col transition-opacity duration-300 ${
          phase === 'terminal' ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <>
          {/* Minimal Transparent Top HUD */}
          <header
            className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 border-b"
            style={{ borderColor: subtleDivider }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Terminal
                className="w-4 h-4 shrink-0"
                style={{ color: titleHex, filter: 'drop-shadow(0 0 8px rgba(255,30,30,0.65))' }}
              />
              <div className="min-w-0">
                <h2
                  className="text-xs sm:text-sm font-bold tracking-[0.22em] uppercase truncate"
                  style={{ color: titleHex, textShadow: titleShadow }}
                >
                  SATAN OVERDRIVE // TERMINAL
                </h2>
                <p className="text-[10px] truncate" style={{ color: dataHex, textShadow: dataShadow }}>
                  {centerCoords.lat.toFixed(4)}, {centerCoords.lon.toFixed(4)} · {centerCoords.label}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={onToggleMute}
                className="p-1.5 hover:opacity-75 transition-opacity cursor-pointer"
                style={{ color: titleHex }}
                title={muted ? 'Unmute audio' : 'Mute audio'}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              >
                {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  onExit();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em] border-b hover:opacity-75 transition-opacity cursor-pointer"
                style={{ color: titleHex, borderColor: titleHex, textShadow: titleShadow }}
                aria-label="Exit Satan Overdrive Terminal"
              >
                <X className="w-3.5 h-3.5" />
                EXIT
              </button>
            </div>

            {/* Module 5: Live Local Node Hardware & RF Signal Telemetry Strip */}
            <div className="w-full pt-1 border-t border-white/10">
              <SatanNodeTelemetryStrip gpsAccuracyM={gpsAccuracyM} />
            </div>
          </header>

          {/* Main Borderless Workspace — sits directly over full-bleed /images/satan-bg.jpg */}
          <main className="relative z-10 flex-1 min-h-0 flex flex-col px-4 sm:px-6 pt-3 pb-1 max-w-4xl w-full mx-auto overflow-hidden">
            {/* CENTER-MIDDLE COMMAND / SEARCH BAR + COMPACT MODULE SWITCHER PILLS */}
            <div
              className="py-2.5 border-b space-y-2.5 shrink-0"
              style={{ borderColor: subtleDivider }}
            >
              <form
                onSubmit={handleCliSubmit}
                className="flex items-center gap-2 bg-black/25 px-2.5 py-2 border-b transition-colors focus-within:bg-black/40"
                style={{ borderColor: titleHex }}
              >
                <span className="text-xs font-bold shrink-0" style={{ color: titleHex, textShadow: titleShadow }}>
                  root@satan:~$
                </span>
                <input
                  type="text"
                  value={cliInput}
                  onChange={(e) => setCliInput(e.target.value)}
                  placeholder="scan flights | scan quakes | recon youtube.com | scan cables | rf | exif"
                  className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm placeholder:text-white/45 focus:outline-none"
                  style={{ color: dataHex, textShadow: dataShadow }}
                  aria-label="Satan Overdrive terminal command input"
                />
                <button
                  type="submit"
                  className="px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] border-b hover:opacity-75 cursor-pointer shrink-0"
                  style={{ color: titleHex, borderColor: titleHex, textShadow: titleShadow }}
                >
                  RUN
                </button>
              </form>

              {/* Horizontally Scrollable Borderless Module Switcher Pills */}
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-x-3.5 text-[11px] font-bold uppercase tracking-[0.11em] overflow-x-auto flex-nowrap whitespace-nowrap pb-1 min-w-0 flex-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  <button
                    type="button"
                    onClick={() => setActiveTab('flights')}
                    className="inline-flex items-center gap-1 pb-0.5 border-b-2 transition-opacity hover:opacity-100 cursor-pointer shrink-0"
                    style={{
                      color: activeTab === 'flights' ? titleHex : dataHex,
                      textShadow: activeTab === 'flights' ? titleShadow : dataShadow,
                      borderColor: activeTab === 'flights' ? titleHex : 'transparent',
                      opacity: activeTab === 'flights' ? 1 : 0.75,
                    }}
                  >
                    <Plane className="w-3.5 h-3.5" /> FLIGHTS ({flights.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('trains')}
                    className="inline-flex items-center gap-1 pb-0.5 border-b-2 transition-opacity hover:opacity-100 cursor-pointer shrink-0"
                    style={{
                      color: activeTab === 'trains' ? titleHex : dataHex,
                      textShadow: activeTab === 'trains' ? titleShadow : dataShadow,
                      borderColor: activeTab === 'trains' ? titleHex : 'transparent',
                      opacity: activeTab === 'trains' ? 1 : 0.75,
                    }}
                  >
                    <TrainFront className="w-3.5 h-3.5" /> TRAINS
                  </button>
                  <button
                    type="button"
                    onClick={() => handleScanShips()}
                    className="inline-flex items-center gap-1 pb-0.5 border-b-2 transition-opacity hover:opacity-100 cursor-pointer shrink-0"
                    style={{
                      color: activeTab === 'ships' ? titleHex : dataHex,
                      textShadow: activeTab === 'ships' ? titleShadow : dataShadow,
                      borderColor: activeTab === 'ships' ? titleHex : 'transparent',
                      opacity: activeTab === 'ships' ? 1 : 0.75,
                    }}
                  >
                    <Anchor className="w-3.5 h-3.5" /> SHIPS
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleScanSatellites()}
                    className="inline-flex items-center gap-1 pb-0.5 border-b-2 transition-opacity hover:opacity-100 cursor-pointer shrink-0"
                    style={{
                      color: activeTab === 'satellites' ? titleHex : dataHex,
                      textShadow: activeTab === 'satellites' ? titleShadow : dataShadow,
                      borderColor: activeTab === 'satellites' ? titleHex : 'transparent',
                      opacity: activeTab === 'satellites' ? 1 : 0.75,
                    }}
                  >
                    <Satellite className="w-3.5 h-3.5" /> SATELLITES
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('cipher')}
                    className="inline-flex items-center gap-1 pb-0.5 border-b-2 transition-opacity hover:opacity-100 cursor-pointer shrink-0"
                    style={{
                      color: activeTab === 'cipher' ? titleHex : dataHex,
                      textShadow: activeTab === 'cipher' ? titleShadow : dataShadow,
                      borderColor: activeTab === 'cipher' ? titleHex : 'transparent',
                      opacity: activeTab === 'cipher' ? 1 : 0.75,
                    }}
                  >
                    <Flame className="w-3.5 h-3.5" /> CIPHER
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (quakes.length === 0) void handleScanQuakes();
                      else setActiveTab('seismic');
                    }}
                    className="inline-flex items-center gap-1 pb-0.5 border-b-2 transition-opacity hover:opacity-100 cursor-pointer shrink-0"
                    style={{
                      color: activeTab === 'seismic' ? titleHex : dataHex,
                      textShadow: activeTab === 'seismic' ? titleShadow : dataShadow,
                      borderColor: activeTab === 'seismic' ? titleHex : 'transparent',
                      opacity: activeTab === 'seismic' ? 1 : 0.75,
                    }}
                  >
                    <Activity className="w-3.5 h-3.5" /> SEISMIC
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('recon')}
                    className="inline-flex items-center gap-1 pb-0.5 border-b-2 transition-opacity hover:opacity-100 cursor-pointer shrink-0"
                    style={{
                      color: activeTab === 'recon' ? titleHex : dataHex,
                      textShadow: activeTab === 'recon' ? titleShadow : dataShadow,
                      borderColor: activeTab === 'recon' ? titleHex : 'transparent',
                      opacity: activeTab === 'recon' ? 1 : 0.75,
                    }}
                  >
                    <Globe2 className="w-3.5 h-3.5" /> RECON
                  </button>
                  <button
                    type="button"
                    onClick={() => handleScanCables()}
                    className="inline-flex items-center gap-1 pb-0.5 border-b-2 transition-opacity hover:opacity-100 cursor-pointer shrink-0"
                    style={{
                      color: activeTab === 'cables' ? titleHex : dataHex,
                      textShadow: activeTab === 'cables' ? titleShadow : dataShadow,
                      borderColor: activeTab === 'cables' ? titleHex : 'transparent',
                      opacity: activeTab === 'cables' ? 1 : 0.75,
                    }}
                  >
                    <Cable className="w-3.5 h-3.5" /> CABLES
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('rf')}
                    className="inline-flex items-center gap-1 pb-0.5 border-b-2 transition-opacity hover:opacity-100 cursor-pointer shrink-0"
                    style={{
                      color: activeTab === 'rf' ? titleHex : dataHex,
                      textShadow: activeTab === 'rf' ? titleShadow : dataShadow,
                      borderColor: activeTab === 'rf' ? titleHex : 'transparent',
                      opacity: activeTab === 'rf' ? 1 : 0.75,
                    }}
                  >
                    <Waves className="w-3.5 h-3.5" /> RF AUDIO
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('exif')}
                    className="inline-flex items-center gap-1 pb-0.5 border-b-2 transition-opacity hover:opacity-100 cursor-pointer shrink-0"
                    style={{
                      color: activeTab === 'exif' ? titleHex : dataHex,
                      textShadow: activeTab === 'exif' ? titleShadow : dataShadow,
                      borderColor: activeTab === 'exif' ? titleHex : 'transparent',
                      opacity: activeTab === 'exif' ? 1 : 0.75,
                    }}
                  >
                    <ScanSearch className="w-3.5 h-3.5" /> EXIF
                  </button>
                </div>

                <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.12em] shrink-0">
                  {activeTab === 'flights' && (
                    <button
                      type="button"
                      onClick={() => void handleScanFlights()}
                      disabled={flightsLoading}
                      className="inline-flex items-center gap-1 px-2 py-0.5 border-b hover:opacity-80 disabled:opacity-50 cursor-pointer"
                      style={{ color: titleHex, borderColor: titleHex, textShadow: titleShadow, backgroundColor: activeTint }}
                    >
                      {flightsLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Radio className="w-3 h-3" />}
                      {flightsLoading ? 'Scanning...' : 'Rescan'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onExit}
                    className="px-2 py-0.5 border-b border-[#ff1e1e]/70 text-[#ff1e1e] hover:bg-[#ff1e1e]/10 transition-colors cursor-pointer"
                    style={{ textShadow: titleShadow }}
                  >
                    ask AI
                  </button>
                </div>
              </div>
            </div>

            {/* Scrollable Borderless Telemetry Output */}
            <div className="flex-1 min-h-0 overflow-y-auto py-3 pr-1 space-y-2.5">
              {activeTab === 'flights' ? (
                <>
                  {flights.length === 0 && !flightsLoading && (
                    <div className="py-10 text-center space-y-3">
                      <p
                        className="text-xs sm:text-sm tracking-[0.06em] max-w-md mx-auto"
                        style={{ color: dataHex, textShadow: dataShadow }}
                      >
                        Sweep overhead ADS-B transponders using your GPS (fallback: Chennai / Madipakkam 12.9623, 80.1986).
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleScanFlights()}
                        className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.16em] border-b-2 transition-opacity hover:opacity-80 cursor-pointer"
                        style={{
                          color: titleHex,
                          textShadow: titleShadow,
                          borderColor: titleHex,
                          backgroundColor: activeTint,
                        }}
                      >
                        <Radio className="w-4 h-4" /> ✈️ Scan Nearby Flights
                      </button>
                    </div>
                  )}

                  {flights.length > 0 && (
                    <div className="divide-y" style={{ borderColor: subtleDivider }}>
                      {flights.map((flight) => {
                        const br = flightBreakdown[flight.icao24];
                        const earthUrl = buildGoogleEarth3dUrl(
                          flight.latitude,
                          flight.longitude,
                          Math.max(50, flight.altitudeM),
                          flight.headingDeg,
                          1800
                        );
                        return (
                          <article
                            key={flight.icao24 || flight.callsign}
                            className="py-3 space-y-1.5 transition-colors hover:bg-black/25 px-1.5"
                            style={{ borderColor: subtleDivider }}
                          >
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <div className="flex flex-wrap items-baseline gap-2.5">
                                <span
                                  className="text-sm sm:text-base font-bold tracking-[0.14em]"
                                  style={{ color: titleHex, textShadow: titleShadow }}
                                >
                                  {flight.callsign}
                                </span>
                                <span className="text-[10px] uppercase opacity-90">
                                  HEX {flight.icao24.toUpperCase()}
                                </span>
                                {flight.squawk && (
                                  <span className="text-[10px] uppercase opacity-90">
                                    SQK {flight.squawk}
                                  </span>
                                )}
                                <span className="text-[11px]">
                                  {flight.originCountry} · {flight.distanceKm} km
                                </span>
                              </div>
                              <span
                                className="text-[10px] font-bold uppercase tracking-[0.14em]"
                                style={{ color: titleHex, textShadow: titleShadow }}
                              >
                                {flight.onGround ? 'GROUND' : 'AIRBORNE'}
                              </span>
                            </div>

                            <div className="flex flex-wrap gap-x-5 gap-y-1 text-[11px]" style={{ color: dataHex, textShadow: dataShadow }}>
                              <span>
                                POS {flight.latitude.toFixed(4)}, {flight.longitude.toFixed(4)}
                              </span>
                              <span>
                                ALT {flight.altitudeFt.toLocaleString()} ft ({flight.altitudeM.toLocaleString()} m)
                              </span>
                              <span>SPD {flight.velocityKmh} km/h</span>
                              <span>
                                HDG {flight.headingDeg}° {headingToCardinal(flight.headingDeg)}
                              </span>
                            </div>

                            <div
                              className="flex flex-wrap items-center gap-4 pt-1 text-[11px] font-bold uppercase tracking-[0.08em]"
                              style={{ color: titleHex, textShadow: titleShadow }}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  openEarthModal({
                                    kind: 'flight',
                                    title: `${flight.callsign} · ${flight.originCountry}`,
                                    subtitle: `${flight.altitudeFt.toLocaleString()} ft · ${flight.velocityKmh} km/h · HDG ${flight.headingDeg}°`,
                                    lat: flight.latitude,
                                    lon: flight.longitude,
                                    altM: Math.max(50, flight.altitudeM),
                                    headingDeg: flight.headingDeg,
                                    distM: 1800,
                                    flightIcao: flight.icao24,
                                  })
                                }
                                className="inline-flex items-center gap-1 underline underline-offset-4 hover:opacity-75 cursor-pointer"
                              >
                                <Globe2 className="w-3.5 h-3.5" /> 🌍 3D Earth
                              </button>
                              <a
                                href={earthUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 opacity-90 hover:opacity-100 underline underline-offset-4"
                              >
                                Google Earth 3D <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                              <button
                                type="button"
                                onClick={() => void handleFlightBreakdown(flight)}
                                disabled={breakdownLoadingIcao === flight.icao24}
                                className="inline-flex items-center gap-1 opacity-90 hover:opacity-100 disabled:opacity-45 cursor-pointer"
                              >
                                {breakdownLoadingIcao === flight.icao24 ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Sparkles className="w-3 h-3" />
                                )}
                                AI Briefing
                              </button>
                            </div>

                            {br && (
                              <div
                                className="pt-2 pl-3 mt-1 border-l-2 text-[11px] space-y-0.5"
                                style={{ borderColor: titleHex, color: dataHex, textShadow: dataShadow }}
                              >
                                <div>
                                  <span className="font-bold" style={{ color: titleHex, textShadow: titleShadow }}>AIRLINE: </span>
                                  {br.airlineEstimate} · {br.aircraftProfile}
                                </div>
                                <div>
                                  <span className="font-bold" style={{ color: titleHex, textShadow: titleShadow }}>PHASE: </span>
                                  {br.phaseOfFlight} ·{' '}
                                  <span className="font-bold" style={{ color: titleHex, textShadow: titleShadow }}>CORRIDOR: </span>
                                  {br.likelyCorridor}
                                </div>
                                {br.tacticalNotes?.map((note, idx) => (
                                  <div key={idx}>— {note}</div>
                                ))}
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}

                  {breakdownError && (
                    <p className="text-xs opacity-85 text-amber-300">{breakdownError}</p>
                  )}
                </>
              ) : activeTab === 'trains' ? (
                /* BORDERLESS INDIAN RAILWAYS ROUTE INTEL */
                <div className="space-y-3">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleTrackTrain();
                    }}
                    className="flex flex-col sm:flex-row gap-2 pb-2 border-b"
                    style={{ borderColor: subtleDivider }}
                  >
                    <input
                      type="text"
                      value={trainQuery}
                      onChange={(e) => setTrainQuery(e.target.value)}
                      placeholder="Train # or route (e.g. 12675, Kovai Express, Chennai Beach–Tambaram)"
                      className="flex-1 bg-transparent px-1 py-1.5 text-xs placeholder:text-white/50 focus:outline-none"
                      style={{ color: dataHex, textShadow: dataShadow }}
                    />
                    <button
                      type="submit"
                      disabled={trainLoading}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] border-b disabled:opacity-50 cursor-pointer shrink-0"
                      style={{
                        color: titleHex,
                        textShadow: titleShadow,
                        borderColor: titleHex,
                        backgroundColor: activeTint,
                      }}
                    >
                      {trainLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <TrainFront className="w-3.5 h-3.5" />
                      )}
                      {trainLoading ? 'Tracing...' : '🚆 Track Train'}
                    </button>
                  </form>

                  <div
                    className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] font-bold uppercase tracking-[0.1em]"
                    style={{ color: titleHex, textShadow: titleShadow }}
                  >
                    {CHENNAI_QUICK_TRAINS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => void handleTrackTrain(preset.query)}
                        className="underline underline-offset-4 opacity-90 hover:opacity-100 cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  {trainError && <p className="text-xs text-amber-300">{trainError}</p>}

                  {trainRoute && (
                    <div className="space-y-2.5 pt-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1.5 border-b" style={{ borderColor: subtleDivider }}>
                        <div>
                          <div
                            className="text-sm sm:text-base font-bold tracking-[0.12em]"
                            style={{ color: titleHex, textShadow: titleShadow }}
                          >
                            {trainRoute.trainNumber} — {trainRoute.trainName}
                          </div>
                          <p className="text-[11px]" style={{ color: dataHex, textShadow: dataShadow }}>
                            {trainRoute.trainType} · {trainRoute.zone} · {trainRoute.sourceStation} → {trainRoute.destinationStation}
                          </p>
                        </div>
                        <span className="text-[10px] uppercase" style={{ color: dataHex, textShadow: dataShadow }}>
                          {trainRoute.distanceKm} km · {trainRoute.duration} · {trainRoute.avgSpeedKmh} km/h
                        </span>
                      </div>

                      <p className="text-[11px]" style={{ color: dataHex, textShadow: dataShadow }}>
                        <span className="font-bold" style={{ color: titleHex, textShadow: titleShadow }}>DAYS: </span>
                        {trainRoute.operatingDays} — {trainRoute.liveStatusNote}
                      </p>

                      <div className="divide-y" style={{ borderColor: subtleDivider }}>
                        {trainRoute.stations.map((st: TrainStation, idx: number) => {
                          const earthUrl = buildGoogleEarth3dUrl(st.latitude, st.longitude, 300, 0, 1200);
                          return (
                            <div
                              key={`${st.code}-${idx}`}
                              className="py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] hover:bg-black/25 px-1"
                              style={{ borderColor: subtleDivider }}
                            >
                              <div className="min-w-[200px]">
                                <div className="font-bold" style={{ color: titleHex, textShadow: titleShadow }}>
                                  [{st.code}] {st.name}{' '}
                                  <span className="font-normal" style={{ color: dataHex, textShadow: dataShadow }}>
                                    Day {st.day}
                                  </span>
                                </div>
                                <div className="text-[10px]" style={{ color: dataHex, textShadow: dataShadow }}>
                                  ARR {st.arrival} · DEP {st.departure} · {st.distanceKm} km · HALT {st.haltMin}m ·{' '}
                                  {st.latitude.toFixed(4)}, {st.longitude.toFixed(4)}
                                </div>
                              </div>
                              <div
                                className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.08em]"
                                style={{ color: titleHex, textShadow: titleShadow }}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    openEarthModal({
                                      kind: 'station',
                                      title: `[${st.code}] ${st.name}`,
                                      subtitle: `${trainRoute.trainNumber} ${trainRoute.trainName} · ${st.distanceKm} km`,
                                      lat: st.latitude,
                                      lon: st.longitude,
                                      altM: 300,
                                      headingDeg: 0,
                                      distM: 1200,
                                      stationCode: st.code,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 underline underline-offset-4 hover:opacity-75 cursor-pointer"
                                >
                                  <Globe2 className="w-3 h-3" /> 🌍 3D Earth
                                </button>
                                <a
                                  href={earthUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 opacity-90 hover:opacity-100 underline underline-offset-4"
                                >
                                  Earth <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : activeTab === 'ships' ? (
                /* MODULE 1: MARITIME SHIP & BAY OF BENGAL AIS VESSEL RADAR */
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b" style={{ borderColor: subtleDivider }}>
                    <span className="text-xs font-bold uppercase tracking-[0.14em]" style={{ color: titleHex, textShadow: titleShadow }}>
                      ⚓ Bay of Bengal / Chennai Port AIS ({vessels.length})
                    </span>
                    <button
                      type="button"
                      onClick={handleScanShips}
                      className="text-[10px] font-bold uppercase tracking-[0.12em] underline underline-offset-4 cursor-pointer"
                      style={{ color: titleHex, textShadow: titleShadow }}
                    >
                      Refresh AIS
                    </button>
                  </div>

                  <div className="divide-y" style={{ borderColor: subtleDivider }}>
                    {vessels.map((vessel) => {
                      const earthUrl = buildGoogleEarth3dUrl(vessel.latitude, vessel.longitude, 150, vessel.headingDeg, 1200);
                      return (
                        <article
                          key={vessel.mmsi}
                          className="py-2.5 space-y-1 hover:bg-black/25 px-1"
                          style={{ borderColor: subtleDivider }}
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <div className="flex flex-wrap items-baseline gap-2.5">
                              <span className="text-sm font-bold tracking-[0.12em]" style={{ color: titleHex, textShadow: titleShadow }}>
                                {vessel.name}
                              </span>
                              <span className="text-[10px] uppercase opacity-90">
                                MMSI {vessel.mmsi}
                              </span>
                              <span className="text-[11px]">{vessel.vesselType}</span>
                            </div>
                            <span className="text-[10px] font-bold uppercase" style={{ color: titleHex, textShadow: titleShadow }}>
                              {vessel.flag}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px]" style={{ color: dataHex, textShadow: dataShadow }}>
                            <span>SPD {vessel.speedKnots} kn</span>
                            <span>HDG {vessel.headingDeg}° {headingToCardinal(vessel.headingDeg)}</span>
                            <span>POS {vessel.latitude.toFixed(4)}, {vessel.longitude.toFixed(4)}</span>
                            <span>DIST {vessel.distanceKm} km</span>
                            <span>{vessel.status}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-4 pt-0.5 text-[10px] font-bold uppercase tracking-[0.08em]" style={{ color: titleHex, textShadow: titleShadow }}>
                            <button
                              type="button"
                              onClick={() =>
                                openEarthModal({
                                  kind: 'ship',
                                  title: `${vessel.name} (${vessel.vesselType})`,
                                  subtitle: `MMSI ${vessel.mmsi} · ${vessel.speedKnots} kn · HDG ${vessel.headingDeg}°`,
                                  lat: vessel.latitude,
                                  lon: vessel.longitude,
                                  altM: 150,
                                  headingDeg: vessel.headingDeg,
                                  distM: 1200,
                                })
                              }
                              className="inline-flex items-center gap-1 underline underline-offset-4 hover:opacity-75 cursor-pointer"
                            >
                              <Globe2 className="w-3 h-3" /> 🌍 3D Earth
                            </button>
                            <a
                              href={earthUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 opacity-90 hover:opacity-100 underline underline-offset-4"
                            >
                              Google Earth 3D <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                            <span className="opacity-80" style={{ color: dataHex, textShadow: dataShadow }}>
                              DEST {vessel.destination}
                            </span>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              ) : activeTab === 'satellites' ? (
                /* MODULE 2: OVERHEAD SATELLITE & ISS ORBITAL TRACKER */
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b" style={{ borderColor: subtleDivider }}>
                    <span className="text-xs font-bold uppercase tracking-[0.14em]" style={{ color: titleHex, textShadow: titleShadow }}>
                      🛰️ Live ISS + ISRO / Starlink Passes ({satellites.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleScanSatellites()}
                      disabled={satLoading}
                      className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] underline underline-offset-4 disabled:opacity-50 cursor-pointer"
                      style={{ color: titleHex, textShadow: titleShadow }}
                    >
                      {satLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                      {satLoading ? 'Updating...' : 'Refresh Orbits'}
                    </button>
                  </div>

                  <div className="divide-y" style={{ borderColor: subtleDivider }}>
                    {satellites.map((sat) => {
                      const earthUrl = buildGoogleEarth3dUrl(
                        sat.latitude,
                        sat.longitude,
                        Math.min(2000000, Math.round(sat.altitudeKm * 1000)),
                        0,
                        Math.min(8000000, Math.round(sat.altitudeKm * 2500))
                      );
                      return (
                        <article
                          key={sat.noradId}
                          className="py-2.5 space-y-1 hover:bg-black/25 px-1"
                          style={{ borderColor: subtleDivider }}
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <div className="flex flex-wrap items-baseline gap-2.5">
                              <span className="text-sm font-bold tracking-[0.12em]" style={{ color: titleHex, textShadow: titleShadow }}>
                                {sat.name}
                              </span>
                              <span className="text-[10px] uppercase opacity-90">
                                NORAD {sat.noradId}
                              </span>
                              <span className="text-[10px] uppercase opacity-80">
                                {sat.agency}
                              </span>
                            </div>
                            <span className="text-[10px] font-bold uppercase" style={{ color: titleHex, textShadow: titleShadow }}>
                              {sat.isLiveApi ? 'LIVE API' : 'EPHEMERIS'}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px]" style={{ color: dataHex, textShadow: dataShadow }}>
                            <span>ALT {sat.altitudeKm.toLocaleString()} km</span>
                            <span>VEL {sat.velocityKmh.toLocaleString()} km/h</span>
                            <span>ELEV {sat.elevationDeg}°</span>
                            <span>SUB {sat.latitude.toFixed(2)}°, {sat.longitude.toFixed(2)}°</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-4 pt-0.5 text-[10px] font-bold uppercase tracking-[0.08em]" style={{ color: titleHex, textShadow: titleShadow }}>
                            <button
                              type="button"
                              onClick={() =>
                                openEarthModal({
                                  kind: 'satellite',
                                  title: `${sat.name} (NORAD ${sat.noradId})`,
                                  subtitle: `ALT ${sat.altitudeKm} km · VEL ${sat.velocityKmh.toLocaleString()} km/h · ELEV ${sat.elevationDeg}°`,
                                  lat: sat.latitude,
                                  lon: sat.longitude,
                                  altM: Math.round(sat.altitudeKm * 1000),
                                  headingDeg: 0,
                                  distM: Math.round(Math.min(6000000, sat.altitudeKm * 2200)),
                                })
                              }
                              className="inline-flex items-center gap-1 underline underline-offset-4 hover:opacity-75 cursor-pointer"
                            >
                              <Globe2 className="w-3 h-3" /> 🌍 3D Earth Lock
                            </button>
                            <a
                              href={earthUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 opacity-90 hover:opacity-100 underline underline-offset-4"
                            >
                              Google Earth 3D <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              ) : activeTab === 'cipher' ? (
                /* MODULE 6: AES-256 ENCRYPTED SELF-DESTRUCTING CIPHER VAULT */
                <SatanCipherVault onLog={pushLog} />
              ) : activeTab === 'seismic' ? (
                /* MODULE 7: LIVE GLOBAL EARTHQUAKE RADAR (USGS M2.5+) */
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b" style={{ borderColor: subtleDivider }}>
                    <span className="text-xs font-bold uppercase tracking-[0.14em]" style={{ color: titleHex, textShadow: titleShadow }}>
                      🌋 Global Earthquake Radar M2.5+ ({quakes.length})
                      {quakesIsLive === false ? ' · FALLBACK' : quakesIsLive ? ' · LIVE USGS' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleScanQuakes()}
                      disabled={quakesLoading}
                      className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] underline underline-offset-4 disabled:opacity-50 cursor-pointer"
                      style={{ color: titleHex, textShadow: titleShadow }}
                    >
                      {quakesLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                      {quakesLoading ? 'Scanning...' : 'Scan Quakes'}
                    </button>
                  </div>

                  {quakes.length === 0 && !quakesLoading && (
                    <div className="py-8 text-center">
                      <button
                        type="button"
                        onClick={() => void handleScanQuakes()}
                        className="inline-flex items-center gap-2 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.14em] border-b-2 cursor-pointer"
                        style={{ color: titleHex, textShadow: titleShadow, borderColor: titleHex, backgroundColor: activeTint }}
                      >
                        <Activity className="w-4 h-4" /> Fetch Live USGS Tremors
                      </button>
                    </div>
                  )}

                  <div className="divide-y" style={{ borderColor: subtleDivider }}>
                    {quakes.map((q) => {
                      const earthUrl = buildGoogleEarth3dUrl(q.latitude, q.longitude, 5000, 0, 220000);
                      const timeStr = new Date(q.timeMs).toLocaleString('en-GB', {
                        hour12: false,
                        month: 'short',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      });
                      return (
                        <article
                          key={q.id}
                          className="py-2.5 space-y-1 hover:bg-black/25 px-1"
                          style={{ borderColor: subtleDivider }}
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="text-sm font-bold tracking-[0.06em]" style={{ color: titleHex, textShadow: titleShadow }}>
                              {q.place}
                            </span>
                            <span className="text-xs font-bold uppercase" style={{ color: titleHex, textShadow: titleShadow }}>
                              M{q.magnitude.toFixed(1)}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px]" style={{ color: dataHex, textShadow: dataShadow }}>
                            <span>DEPTH {q.depthKm} km</span>
                            <span>TIME {timeStr}</span>
                            <span>EPICENTER {q.latitude.toFixed(4)}, {q.longitude.toFixed(4)}</span>
                            {q.tsunami && <span className="text-amber-300 font-bold">TSUNAMI ALERT</span>}
                          </div>
                          <div className="flex flex-wrap items-center gap-4 pt-0.5 text-[10px] font-bold uppercase tracking-[0.08em]" style={{ color: titleHex, textShadow: titleShadow }}>
                            <button
                              type="button"
                              onClick={() =>
                                openEarthModal({
                                  kind: 'quake',
                                  title: `M${q.magnitude.toFixed(1)} · ${q.place}`,
                                  subtitle: `Depth ${q.depthKm} km · ${timeStr}`,
                                  lat: q.latitude,
                                  lon: q.longitude,
                                  altM: 5000,
                                  headingDeg: 0,
                                  distM: 180000,
                                })
                              }
                              className="inline-flex items-center gap-1 underline underline-offset-4 hover:opacity-75 cursor-pointer"
                            >
                              <Globe2 className="w-3 h-3" /> 🌍 3D Earth
                            </button>
                            <a
                              href={earthUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 opacity-90 hover:opacity-100 underline underline-offset-4"
                            >
                              Google Earth 3D <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              ) : activeTab === 'recon' ? (
                /* MODULE 8: WEBSITE & SERVER LOCATION FINDER (DNS + GEOIP) */
                <div className="space-y-3">
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleReconDomain();
                    }}
                    className="flex flex-col sm:flex-row gap-2 pb-2 border-b"
                    style={{ borderColor: subtleDivider }}
                  >
                    <input
                      type="text"
                      value={reconQuery}
                      onChange={(e) => setReconQuery(e.target.value)}
                      placeholder="Domain (e.g. youtube.com, wikipedia.org)"
                      className="flex-1 bg-transparent px-1 py-1.5 text-xs placeholder:text-white/45 focus:outline-none"
                      style={{ color: dataHex, textShadow: dataShadow }}
                    />
                    <button
                      type="submit"
                      disabled={reconLoading}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] border-b disabled:opacity-50 cursor-pointer shrink-0"
                      style={{ color: titleHex, textShadow: titleShadow, borderColor: titleHex, backgroundColor: activeTint }}
                    >
                      {reconLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe2 className="w-3.5 h-3.5" />}
                      {reconLoading ? 'Resolving...' : 'Trace Server'}
                    </button>
                  </form>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] font-bold uppercase tracking-[0.1em]" style={{ color: titleHex, textShadow: titleShadow }}>
                    {['youtube.com', 'wikipedia.org', 'github.com', 'cloudflare.com'].map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => void handleReconDomain(sample)}
                        className="underline underline-offset-4 opacity-90 hover:opacity-100 cursor-pointer"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>

                  {reconError && <p className="text-xs text-amber-300">{reconError}</p>}

                  {reconResult && (
                    <div className="space-y-2 pt-1 text-xs">
                      <div className="pb-1.5 border-b flex flex-wrap items-baseline justify-between gap-2" style={{ borderColor: subtleDivider }}>
                        <span className="text-sm font-bold tracking-[0.1em]" style={{ color: titleHex, textShadow: titleShadow }}>
                          {reconResult.domain}
                        </span>
                        <span className="text-[11px] font-bold" style={{ color: dataHex, textShadow: dataShadow }}>
                          IP {reconResult.ip}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1.5 text-[11px]" style={{ color: dataHex, textShadow: dataShadow }}>
                        <div>
                          <span className="font-bold" style={{ color: titleHex, textShadow: titleShadow }}>ORG / ISP: </span>
                          {reconResult.org}
                        </div>
                        <div>
                          <span className="font-bold" style={{ color: titleHex, textShadow: titleShadow }}>ASN: </span>
                          {reconResult.asn}
                        </div>
                        <div>
                          <span className="font-bold" style={{ color: titleHex, textShadow: titleShadow }}>CITY / COUNTRY: </span>
                          {[reconResult.city, reconResult.region, reconResult.country].filter(Boolean).join(', ')}
                        </div>
                        <div>
                          <span className="font-bold" style={{ color: titleHex, textShadow: titleShadow }}>TIMEZONE: </span>
                          {reconResult.timezone}
                        </div>
                        <div className="sm:col-span-2">
                          <span className="font-bold" style={{ color: titleHex, textShadow: titleShadow }}>COORDS: </span>
                          {reconResult.latitude.toFixed(4)}, {reconResult.longitude.toFixed(4)}
                        </div>
                        {reconResult.dnsRecords.length > 1 && (
                          <div className="sm:col-span-2">
                            <span className="font-bold" style={{ color: titleHex, textShadow: titleShadow }}>A RECORDS: </span>
                            {reconResult.dnsRecords.join(' · ')}
                          </div>
                        )}
                      </div>

                      {reconResult.note && <p className="text-[10px] text-amber-300">{reconResult.note}</p>}

                      {reconResult.isLiveApi && (
                        <div className="flex flex-wrap items-center gap-4 pt-1 text-[10px] font-bold uppercase tracking-[0.08em]" style={{ color: titleHex, textShadow: titleShadow }}>
                          <button
                            type="button"
                            onClick={() =>
                              openEarthModal({
                                kind: 'server',
                                title: `${reconResult.domain} (${reconResult.ip})`,
                                subtitle: `${reconResult.org} · ${reconResult.city}, ${reconResult.country}`,
                                lat: reconResult.latitude,
                                lon: reconResult.longitude,
                                altM: 800,
                                headingDeg: 0,
                                distM: 12000,
                              })
                            }
                            className="inline-flex items-center gap-1 underline underline-offset-4 hover:opacity-75 cursor-pointer"
                          >
                            <Globe2 className="w-3 h-3" /> 🌍 3D Earth
                          </button>
                          <a
                            href={buildGoogleEarth3dUrl(reconResult.latitude, reconResult.longitude, 800, 0, 12000)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 opacity-90 hover:opacity-100 underline underline-offset-4"
                          >
                            Google Earth 3D <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : activeTab === 'cables' ? (
                /* MODULE 9: CHENNAI UNDERSEA INTERNET FIBER-OPTIC CABLE MAP */
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b" style={{ borderColor: subtleDivider }}>
                    <span className="text-xs font-bold uppercase tracking-[0.14em]" style={{ color: titleHex, textShadow: titleShadow }}>
                      🔌 Chennai Subsea Fiber-Optic Backbones ({CHENNAI_SUBMARINE_CABLES.length})
                    </span>
                    <span className="text-[10px] uppercase opacity-80" style={{ color: dataHex, textShadow: dataShadow }}>
                      MARINA / SANTHOME CLS
                    </span>
                  </div>

                  <div className="divide-y" style={{ borderColor: subtleDivider }}>
                    {CHENNAI_SUBMARINE_CABLES.map((cable) => {
                      const earthUrl = buildGoogleEarth3dUrl(cable.landingLat, cable.landingLon, 180, 90, 2400);
                      return (
                        <article
                          key={cable.id}
                          className="py-2.5 space-y-1 hover:bg-black/25 px-1"
                          style={{ borderColor: subtleDivider }}
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="text-sm font-bold tracking-[0.1em]" style={{ color: titleHex, textShadow: titleShadow }}>
                              {cable.name}
                            </span>
                            <span className="text-[10px] font-bold uppercase" style={{ color: titleHex, textShadow: titleShadow }}>
                              RFS {cable.rfsYear} · {cable.capacityTbps}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px]" style={{ color: dataHex, textShadow: dataShadow }}>
                            <span>LENGTH {cable.totalLengthKm}</span>
                            <span>LANDING {cable.landingLat.toFixed(4)}, {cable.landingLon.toFixed(4)}</span>
                            <span>{cable.landingStation}</span>
                          </div>
                          <div className="text-[10px] opacity-90" style={{ color: dataHex, textShadow: dataShadow }}>
                            ROUTE: {cable.routeSummary} · {cable.operators}
                          </div>
                          <div className="flex flex-wrap items-center gap-4 pt-0.5 text-[10px] font-bold uppercase tracking-[0.08em]" style={{ color: titleHex, textShadow: titleShadow }}>
                            <button
                              type="button"
                              onClick={() =>
                                openEarthModal({
                                  kind: 'cable',
                                  title: `${cable.name} · Chennai Landing`,
                                  subtitle: `${cable.capacityTbps} · ${cable.totalLengthKm} · ${cable.landingStation}`,
                                  lat: cable.landingLat,
                                  lon: cable.landingLon,
                                  altM: 180,
                                  headingDeg: 90,
                                  distM: 2400,
                                })
                              }
                              className="inline-flex items-center gap-1 underline underline-offset-4 hover:opacity-75 cursor-pointer"
                            >
                              <Globe2 className="w-3 h-3" /> 🌍 3D Earth
                            </button>
                            <a
                              href={earthUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 opacity-90 hover:opacity-100 underline underline-offset-4"
                            >
                              Google Earth 3D <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              ) : activeTab === 'rf' ? (
                /* MODULE 10: MORSE CODE & AVIATION/MARINE RF AUDIO SYNTHESIZER */
                <SatanRfAudioPanel onLog={pushLog} />
              ) : (
                /* MODULE 11: CLIENT-SIDE PHOTO EXIF & HIDDEN GPS INSPECTOR */
                <SatanExifInspector
                  onLog={pushLog}
                  onOpenEarth={(target) =>
                    openEarthModal({
                      kind: 'exif',
                      title: target.title,
                      subtitle: target.subtitle,
                      lat: target.lat,
                      lon: target.lon,
                      altM: target.altM,
                      headingDeg: 0,
                      distM: 1000,
                    })
                  }
                />
              )}
            </div>

            {/* Compact Transparent Rolling Log */}
            <div
              className="py-1.5 border-t text-[10px] leading-snug space-y-0.5 max-h-16 overflow-y-auto shrink-0 opacity-85"
              style={{ borderColor: subtleDivider }}
            >
              {logs.map((entry) => (
                <div key={entry.id} className={entry.tone === 'warn' ? 'text-amber-300' : ''}>
                  <span className="opacity-60">[{entry.ts}]</span> {entry.text}
                </div>
              ))}
            </div>
          </main>

          {/* COMPACT ON-DEMAND 3D EARTH MODAL POPUP (no backdrop-blur over WebGL) */}
          {earthModal && (
            <div
              className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-label="3D Earth Position View"
              onClick={() => setEarthModal(null)}
            >
              <div
                className="w-full max-w-2xl bg-[#000000] border rounded-lg overflow-hidden flex flex-col"
                style={{ borderColor: subtleDivider }}
                onClick={(e) => e.stopPropagation()}
              >
                <div
                  className="flex items-center justify-between gap-2 px-4 py-2.5 border-b"
                  style={{ borderColor: subtleDivider }}
                >
                  <div className="min-w-0">
                    <div
                      className="text-xs sm:text-sm font-bold tracking-[0.14em] uppercase truncate"
                      style={{ color: titleHex, textShadow: titleShadow }}
                    >
                      {earthModal.title}
                    </div>
                    <div className="text-[10px] truncate" style={{ color: dataHex, textShadow: dataShadow }}>
                      {earthModal.subtitle} · {earthModal.lat.toFixed(5)}, {earthModal.lon.toFixed(5)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEarthModal(null)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold uppercase tracking-[0.14em] hover:opacity-75 cursor-pointer shrink-0"
                    style={{ color: titleHex, textShadow: titleShadow }}
                  >
                    <X className="w-3.5 h-3.5" /> Close
                  </button>
                </div>

                <div className="h-[340px] sm:h-[400px] w-full bg-[#000000] relative">
                  <SatanEarthGlobe3D
                    theme="green"
                    centerLat={earthModal.lat}
                    centerLon={earthModal.lon}
                    flights={flights}
                    trainRoute={trainRoute}
                    selectedFlightIcao={earthModal.flightIcao ?? null}
                    selectedStationCode={earthModal.stationCode ?? null}
                    focusTarget={focusTarget}
                  />
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-t text-[11px]"
                  style={{ borderColor: subtleDivider }}
                >
                  <span style={{ color: dataHex, textShadow: dataShadow }}>
                    ALT {earthModal.altM}m · HDG {earthModal.headingDeg}°
                  </span>
                  <a
                    href={buildGoogleEarth3dUrl(
                      earthModal.lat,
                      earthModal.lon,
                      earthModal.altM,
                      earthModal.headingDeg,
                      earthModal.distM
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-bold uppercase tracking-[0.1em] underline underline-offset-4 hover:opacity-80"
                    style={{ color: titleHex, textShadow: titleShadow }}
                  >
                    <Globe2 className="w-3.5 h-3.5" /> Launch Exact Position in Google Earth 3D
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>
            </div>
          )}
        </>
      </div>
    </div>
  );
}
