import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  ExternalLink,
  Globe2,
  Loader2,
  Plane,
  Radio,
  RefreshCw,
  Sparkles,
  Terminal,
  TrainFront,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { SatanStormSmokeCanvas, type SatanRevealPhase } from './SatanStormSmokeCanvas';
import {
  buildGoogleEarth3dUrl,
  CHENNAI_QUICK_TRAINS,
  DEFAULT_CHENNAI_COORDS,
  type FlightAiBreakdown,
  headingToCardinal,
  type LiveFlight,
  type SatanTerminalTheme,
  type TrainRouteIntel,
  type TrainStation,
} from '../utils/satanRadarTypes';
import {
  playSatanBootSequenceAudio,
  stopSatanOverdriveAudio,
} from '../utils/satanOverdriveAudio';
import { SatanEarthGlobe3D } from './SatanEarthGlobe3D';

interface SatanOverdriveTerminalProps {
  muted: boolean;
  onToggleMute: () => void;
  onExit: () => void;
  skipIntro?: boolean;
}

type TerminalTab = 'flights' | 'trains';

interface LogEntry {
  id: string;
  ts: string;
  text: string;
  tone?: 'accent' | 'warn' | 'info';
}

function nowStamp(): string {
  return new Date().toLocaleTimeString('en-GB', { hour12: false });
}

export function SatanOverdriveTerminal({
  muted,
  onToggleMute,
  onExit,
  skipIntro = false,
}: SatanOverdriveTerminalProps) {
  const [phase, setPhase] = useState<SatanRevealPhase>(skipIntro ? 'terminal' : 'blackout');
  const [theme, setTheme] = useState<SatanTerminalTheme>('green');
  const [activeTab, setActiveTab] = useState<TerminalTab>('flights');

  // Geolocation state (defaults to Chennai / Madipakkam if denied/unavailable)
  const [centerCoords, setCenterCoords] = useState<{ lat: number; lon: number; label: string }>({
    lat: DEFAULT_CHENNAI_COORDS.lat,
    lon: DEFAULT_CHENNAI_COORDS.lon,
    label: DEFAULT_CHENNAI_COORDS.label,
  });

  // Live Flights state
  const [flights, setFlights] = useState<LiveFlight[]>([]);
  const [flightsLoading, setFlightsLoading] = useState(false);
  const [flightsError, setFlightsError] = useState<string | null>(null);
  const [selectedFlight, setSelectedFlight] = useState<LiveFlight | null>(null);
  const [flightBreakdown, setFlightBreakdown] = useState<Record<string, FlightAiBreakdown>>({});
  const [breakdownLoadingIcao, setBreakdownLoadingIcao] = useState<string | null>(null);
  const [breakdownError, setBreakdownError] = useState<string | null>(null);

  // Indian Railways Route Intel state
  const [trainQuery, setTrainQuery] = useState('');
  const [trainRoute, setTrainRoute] = useState<TrainRouteIntel | null>(null);
  const [trainLoading, setTrainLoading] = useState(false);
  const [trainError, setTrainError] = useState<string | null>(null);
  const [selectedStation, setSelectedStation] = useState<TrainStation | null>(null);

  // Globe fly-to focus signal
  const [focusTarget, setFocusTarget] = useState<{ lat: number; lon: number; nonce: number } | null>(null);
  const focusNonceRef = useRef(0);

  // Terminal command input & rolling log
  const [cliInput, setCliInput] = useState('');
  const [logs, setLogs] = useState<LogEntry[]>([
    { id: 'boot-1', ts: nowStamp(), text: 'SATAN OVERDRIVE KERNEL v4.2 MOUNTED // #000000 STAGE', tone: 'accent' },
    { id: 'boot-2', ts: nowStamp(), text: 'ADS-B OPENSKY RADAR + INDIAN RAIL GIS + 3D EARTH GLOBE ONLINE', tone: 'info' },
  ]);

  const accentHex = theme === 'green' ? '#00ff41' : '#ff1e1e';
  const accentDim = theme === 'green' ? 'rgba(0, 255, 65, 0.16)' : 'rgba(255, 30, 30, 0.16)';
  const accentBorder = theme === 'green' ? 'rgba(0, 255, 65, 0.45)' : 'rgba(255, 30, 30, 0.45)';
  const accentGlow = theme === 'green' ? '0 0 18px rgba(0, 255, 65, 0.25)' : '0 0 18px rgba(255, 30, 30, 0.28)';

  const pushLog = useCallback((text: string, tone: LogEntry['tone'] = 'info') => {
    setLogs((prev) => [
      ...prev.slice(-14),
      { id: `${Date.now()}-${Math.random()}`, ts: nowStamp(), text, tone },
    ]);
  }, []);

  const flyGlobeTo = useCallback((lat: number, lon: number) => {
    focusNonceRef.current += 1;
    setFocusTarget({ lat, lon, nonce: focusNonceRef.current });
  }, []);

  // Stage 1 (0-2.0s): Blackout -> Stage 2 (2.0-4.5s): Thunderstorm + eyes only ->
  // Stage 3 (4.5-7.0s): Crimson smoke + full image reveal -> Terminal HUD
  useEffect(() => {
    if (skipIntro) return;
    playSatanBootSequenceAudio(muted);

    const tEyesStorm = window.setTimeout(() => {
      setPhase('eyes-storm');
    }, 2000);
    const tSmokeReveal = window.setTimeout(() => {
      setPhase('smoke-reveal');
    }, 4500);
    const tReady = window.setTimeout(() => {
      setPhase('terminal');
    }, 7000);

    return () => {
      window.clearTimeout(tEyesStorm);
      window.clearTimeout(tSmokeReveal);
      window.clearTimeout(tReady);
      stopSatanOverdriveAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skipIntro]);

  const skipBootSequence = () => {
    stopSatanOverdriveAudio();
    setPhase('terminal');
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
      const timer = window.setTimeout(() => done({ ...DEFAULT_CHENNAI_COORDS }), 4500);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          window.clearTimeout(timer);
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
        { enableHighAccuracy: false, timeout: 4000, maximumAge: 60000 }
      );
    });
  }, []);

  const handleScanFlights = useCallback(async () => {
    setActiveTab('flights');
    setFlightsLoading(true);
    setFlightsError(null);
    setBreakdownError(null);
    pushLog('ACQUIRING GPS LOCK (FALLBACK: CHENNAI/MADIPAKKAM 12.9623, 80.1986)...', 'info');

    const coords = await resolveScannerCoords();
    setCenterCoords(coords);
    flyGlobeTo(coords.lat, coords.lon);
    pushLog(`QUERYING OPENSKY ADS-B FEED @ ${coords.lat.toFixed(4)}, ${coords.lon.toFixed(4)} (R=100KM)...`, 'accent');

    try {
      const resp = await fetch(
        `/api/flights?lat=${encodeURIComponent(coords.lat)}&lon=${encodeURIComponent(coords.lon)}&radiusKm=100`
      );
      const data = (await resp.json()) as {
        flights?: LiveFlight[];
        error?: string;
      };
      if (!resp.ok || data.error) {
        const msg = data.error || `Radar uplink error (HTTP ${resp.status}).`;
        setFlightsError(msg);
        setFlights([]);
        pushLog(`RADAR WARN: ${msg}`, 'warn');
        return;
      }
      const list = Array.isArray(data.flights) ? data.flights : [];
      setFlights(list);
      if (list.length > 0) {
        setSelectedFlight(list[0]);
        flyGlobeTo(list[0].latitude, list[0].longitude);
        pushLog(`LOCKED ${list.length} LIVE AIRCRAFT OVERHEAD.`, 'accent');
      } else {
        setSelectedFlight(null);
        pushLog('0 LIVE TRANSPONDERS DETECTED INSIDE 100KM SECTOR.', 'info');
      }
    } catch {
      const msg = 'Network error querying OpenSky radar proxy.';
      setFlightsError(msg);
      pushLog(`RADAR ERROR: ${msg}`, 'warn');
    } finally {
      setFlightsLoading(false);
    }
  }, [flyGlobeTo, pushLog, resolveScannerCoords]);

  const handleFlightBreakdown = useCallback(
    async (flight: LiveFlight) => {
      setSelectedFlight(flight);
      flyGlobeTo(flight.latitude, flight.longitude);
      if (flightBreakdown[flight.icao24]) return;

      setBreakdownLoadingIcao(flight.icao24);
      setBreakdownError(null);
      pushLog(`RUNNING AI BRIEFING ON ${flight.callsign} (${flight.icao24.toUpperCase()})...`, 'accent');
      try {
        const resp = await fetch('/api/satan-intel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'flight_breakdown', flight }),
        });
        const payload = (await resp.json()) as { data?: FlightAiBreakdown; error?: string };
        if (!resp.ok || !payload.data) {
          setBreakdownError(payload.error || 'Unable to generate aircraft briefing.');
          pushLog(`BRIEFING FAILED: ${payload.error || 'upstream error'}`, 'warn');
          return;
        }
        setFlightBreakdown((prev) => ({ ...prev, [flight.icao24]: payload.data! }));
        pushLog(`BRIEFING READY: ${flight.callsign} → ${payload.data.airlineEstimate}`, 'accent');
      } catch {
        setBreakdownError('Network error requesting AI aircraft briefing.');
      } finally {
        setBreakdownLoadingIcao(null);
      }
    },
    [flightBreakdown, flyGlobeTo, pushLog]
  );

  const handleTrackTrain = useCallback(
    async (overrideQuery?: string) => {
      const q = (overrideQuery ?? trainQuery).trim();
      if (!q) return;
      setTrainQuery(q);
      setActiveTab('trains');
      setTrainLoading(true);
      setTrainError(null);
      setSelectedStation(null);
      pushLog(`TRACING INDIAN RAILWAYS ROUTE: "${q.toUpperCase()}"...`, 'accent');

      try {
        const resp = await fetch('/api/satan-intel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'train_intel', query: q }),
        });
        const payload = (await resp.json()) as { data?: TrainRouteIntel; error?: string };
        if (!resp.ok || !payload.data) {
          const msg = payload.error || 'Unable to retrieve train route intelligence.';
          setTrainError(msg);
          pushLog(`RAIL TRACE ERROR: ${msg}`, 'warn');
          return;
        }
        const route = payload.data;
        setTrainRoute(route);
        if (route.stations?.length > 0) {
          setSelectedStation(route.stations[0]);
          flyGlobeTo(route.stations[0].latitude, route.stations[0].longitude);
        }
        pushLog(
          `ROUTE MAPPED: ${route.trainNumber} ${route.trainName} (${route.stations?.length ?? 0} STATIONS).`,
          'accent'
        );
      } catch {
        const msg = 'Network error querying rail intelligence service.';
        setTrainError(msg);
        pushLog(`RAIL ERROR: ${msg}`, 'warn');
      } finally {
        setTrainLoading(false);
      }
    },
    [flyGlobeTo, pushLog, trainQuery]
  );

  const handleCliSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = cliInput.trim();
    if (!raw) return;
    setCliInput('');
    pushLog(`> ${raw}`, 'accent');
    const lower = raw.toLowerCase();

    if (lower === 'exit' || lower === 'quit' || lower.includes('exit satan')) {
      stopSatanOverdriveAudio();
      onExit();
      return;
    }
    if (lower.includes('theme red') || lower === 'red') {
      setTheme('red');
      pushLog('PALETTE SWITCHED -> CRIMSON RED (#FF1E1E)', 'accent');
      return;
    }
    if (lower.includes('theme green') || lower === 'green' || lower === 'matrix') {
      setTheme('green');
      pushLog('PALETTE SWITCHED -> MATRIX GREEN (#00FF41)', 'accent');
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
    if (/^\d{4,5}\b/.test(raw) || lower.includes('express') || lower.includes('train') || lower.includes('shatabdi') || lower.includes('tambaram')) {
      void handleTrackTrain(raw);
      return;
    }
    pushLog('COMMANDS: scan flights | track <train #/name> | theme green | theme red | exit', 'info');
  };

  // =========================================================================
  // UNIFIED MULTI-STAGE REVEAL + HACKER TERMINAL HUD
  // Persistent mount prevents flicker so clip-path, opacity & smoke flow smoothly
  // =========================================================================
  const bgRevealStyle: React.CSSProperties =
    phase === 'blackout'
      ? {
          objectPosition: '50% 41%',
          opacity: 0,
          clipPath: 'ellipse(14% 5% at 49% 41%)',
          filter: 'brightness(1.4) contrast(1.3)',
          transition: 'none',
        }
      : phase === 'eyes-storm'
        ? {
            objectPosition: '50% 41%',
            opacity: 1,
            clipPath: 'ellipse(14% 5% at 49% 41%)',
            filter: 'brightness(1.4) contrast(1.3)',
            transition: 'opacity 380ms ease-out',
          }
        : phase === 'smoke-reveal'
          ? {
              objectPosition: '50% 41%',
              opacity: 0.92,
              clipPath: 'ellipse(150% 150% at 49% 41%)',
              filter: 'brightness(1.12) contrast(1.18)',
              transition:
                'clip-path 2500ms ease-out, opacity 2200ms ease-out, filter 2500ms ease-out',
            }
          : {
              objectPosition: '50% 41%',
              opacity: 0.45,
              clipPath: 'ellipse(150% 150% at 49% 41%)',
              transition: 'opacity 900ms ease-out',
            };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#000000] font-mono flex flex-col overflow-hidden"
      style={{ color: accentHex }}
    >
      {/* Layer 1: Attached horned crimson-smoke figure — eyes emerge first, zero separate eye overlays */}
      <img
        src="/images/satan-bg.jpg"
        alt=""
        aria-hidden="true"
        className={`pointer-events-none select-none absolute inset-0 w-full h-full object-cover ${
          phase === 'terminal' ? 'satan-bg-breathe' : ''
        }`}
        style={bgRevealStyle}
      />

      {/* Layer 2: HTML5 2D Canvas thunderstorm lightning & swirling crimson smoke */}
      <SatanStormSmokeCanvas phase={phase} className="z-[1]" />

      {/* Layer 3: Radial dark vignette + CRT scanlines */}
      <div
        className="pointer-events-none absolute inset-0 z-[2]"
        style={{
          background:
            phase === 'terminal'
              ? theme === 'green'
                ? 'radial-gradient(circle at 50% 41%, rgba(0,22,7,0.34), rgba(0,0,0,0.88) 80%)'
                : 'radial-gradient(circle at 50% 41%, rgba(32,0,0,0.36), rgba(0,0,0,0.90) 80%)'
              : phase === 'smoke-reveal'
                ? 'radial-gradient(circle at 50% 41%, rgba(0,0,0,0), rgba(0,0,0,0.52) 82%)'
                : 'radial-gradient(circle at 50% 41%, rgba(0,0,0,0), rgba(0,0,0,0.72) 78%)',
          transition: 'background 900ms ease-out',
        }}
        aria-hidden="true"
      />
      <div
        className="satan-crt-scanlines pointer-events-none absolute inset-0 z-[3]"
        style={{ opacity: phase === 'terminal' ? 0.65 : 0.3 }}
        aria-hidden="true"
      />

      {/* Layer 4 (Stages 1–3): Unobstructed image reveal with minimal bottom skip control */}
      {phase !== 'terminal' && (
        <div className="pointer-events-none absolute inset-x-0 bottom-8 z-10 flex flex-col items-center gap-3 px-4 select-none">
          <div
            className="text-[11px] font-bold tracking-[0.34em] uppercase"
            style={{
              color: phase === 'blackout' ? 'rgba(180,25,25,0.65)' : 'rgba(255,65,45,0.9)',
              textShadow: phase === 'blackout' ? 'none' : '0 0 16px rgba(255,30,30,0.85)',
            }}
          >
            {phase === 'blackout'
              ? 'BLACKOUT'
              : phase === 'eyes-storm'
                ? 'THUNDERSTORM'
                : 'AWAKENING'}
          </div>
          <button
            type="button"
            onClick={skipBootSequence}
            className="pointer-events-auto px-4 py-1.5 rounded border border-red-500/60 bg-black/80 text-[11px] tracking-[0.2em] uppercase text-red-400 hover:bg-red-950/60 transition-colors cursor-pointer"
          >
            Skip Intro →
          </button>
        </div>
      )}

      {/* Layer 5 (Stage 4): Pitch-Black Hacker Terminal HUD */}
      {phase === 'terminal' && (
        <>

      {/* TOP HACKER HUD BAR */}
      <header
        className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-3 sm:px-5 py-2.5 bg-black/95 border-b"
        style={{ borderColor: accentBorder, boxShadow: accentGlow }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Terminal className="w-4 h-4 shrink-0" />
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-bold tracking-[0.2em] uppercase truncate">
              SATAN OVERDRIVE // TACTICAL TERMINAL
            </h2>
            <p className="text-[10px] opacity-70 truncate">
              SECTOR: {centerCoords.lat.toFixed(4)}, {centerCoords.lon.toFixed(4)} ({centerCoords.label})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap">
          {/* 1-Tap Matrix Green / Crimson Red Theme Switcher */}
          <div
            role="group"
            aria-label="Terminal color theme"
            className="inline-flex items-center rounded border bg-black p-0.5"
            style={{ borderColor: accentBorder }}
          >
            <button
              type="button"
              onClick={() => setTheme('green')}
              aria-pressed={theme === 'green'}
              className={`px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] rounded-sm transition-colors cursor-pointer ${
                theme === 'green'
                  ? 'bg-[#00ff41]/25 text-[#00ff41]'
                  : 'text-neutral-400 hover:text-[#00ff41]'
              }`}
            >
              Green
            </button>
            <button
              type="button"
              onClick={() => setTheme('red')}
              aria-pressed={theme === 'red'}
              className={`px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] rounded-sm transition-colors cursor-pointer ${
                theme === 'red'
                  ? 'bg-[#ff1e1e]/25 text-[#ff1e1e]'
                  : 'text-neutral-400 hover:text-[#ff1e1e]'
              }`}
            >
              Red
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            className="p-1.5 rounded border bg-black hover:opacity-80 transition-opacity cursor-pointer"
            style={{ borderColor: accentBorder }}
            title={muted ? 'Unmute audio' : 'Mute audio'}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              stopSatanOverdriveAudio();
              onExit();
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border bg-black text-[10px] font-semibold uppercase tracking-[0.14em] hover:opacity-85 transition-opacity cursor-pointer"
            style={{ borderColor: accentBorder }}
          >
            <X className="w-3.5 h-3.5" />
            Exit
          </button>
        </div>
      </header>

      {/* MAIN TACTICAL WORKSPACE */}
      <div className="relative z-10 flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 sm:p-4 overflow-y-auto lg:overflow-hidden">
        {/* LEFT/MAIN PANEL: FLIGHT RADAR & TRAIN ROUTE TELEMETRY */}
        <section
          className="lg:col-span-7 flex flex-col min-h-[380px] lg:min-h-0 rounded-lg border bg-black/90 overflow-hidden"
          style={{ borderColor: accentBorder, boxShadow: accentGlow }}
        >
          {/* Tool Switcher & Quick Scan Buttons */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b bg-black"
            style={{ borderColor: accentBorder }}
          >
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTab('flights')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer"
                style={{
                  borderColor: activeTab === 'flights' ? accentHex : accentBorder,
                  backgroundColor: activeTab === 'flights' ? accentDim : 'transparent',
                }}
              >
                <Plane className="w-3.5 h-3.5" />
                Flight Radar ({flights.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('trains')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-[11px] font-semibold uppercase tracking-[0.1em] transition-colors cursor-pointer"
                style={{
                  borderColor: activeTab === 'trains' ? accentHex : accentBorder,
                  backgroundColor: activeTab === 'trains' ? accentDim : 'transparent',
                }}
              >
                <TrainFront className="w-3.5 h-3.5" />
                Track Train / Route
              </button>
            </div>

            {activeTab === 'flights' && (
              <button
                type="button"
                onClick={() => void handleScanFlights()}
                disabled={flightsLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border text-[11px] font-bold uppercase tracking-[0.1em] transition-colors disabled:opacity-50 cursor-pointer"
                style={{
                  borderColor: accentHex,
                  backgroundColor: accentDim,
                }}
              >
                {flightsLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Radio className="w-3.5 h-3.5" />
                )}
                {flightsLoading ? 'Scanning...' : '✈️ Scan Nearby Flights'}
              </button>
            )}
          </div>

          {/* Panel Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
            {activeTab === 'flights' ? (
              <>
                {flightsError && (
                  <div className="rounded border border-amber-500/50 bg-amber-950/30 p-3 text-xs text-amber-200 flex items-center justify-between gap-2">
                    <span>{flightsError}</span>
                    <button
                      type="button"
                      onClick={() => void handleScanFlights()}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-amber-400/50 text-[10px] uppercase cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" /> Retry
                    </button>
                  </div>
                )}

                {flights.length === 0 && !flightsLoading && !flightsError && (
                  <div
                    className="rounded border border-dashed p-6 text-center space-y-3"
                    style={{ borderColor: accentBorder }}
                  >
                    <Plane className="w-8 h-8 mx-auto opacity-75" />
                    <p className="text-xs opacity-85 max-w-md mx-auto">
                      Request device GPS (falls back to Chennai / Madipakkam 12.9623, 80.1986) and sweep the live OpenSky Network ADS-B transponder feed within 100 km.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleScanFlights()}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded border text-xs font-bold uppercase tracking-[0.14em] cursor-pointer"
                      style={{ borderColor: accentHex, backgroundColor: accentDim }}
                    >
                      <Radio className="w-4 h-4" /> ✈️ Scan Nearby Flights
                    </button>
                  </div>
                )}

                {flights.length > 0 && (
                  <div className="space-y-2.5">
                    {flights.map((flight) => {
                      const isSel = selectedFlight?.icao24 === flight.icao24;
                      const br = flightBreakdown[flight.icao24];
                      const earthUrl = buildGoogleEarth3dUrl(
                        flight.latitude,
                        flight.longitude,
                        Math.max(50, flight.altitudeM)
                      );
                      return (
                        <div
                          key={flight.icao24 || flight.callsign}
                          className="rounded border p-3 bg-black/95 space-y-2 transition-colors"
                          style={{
                            borderColor: isSel ? accentHex : accentBorder,
                            backgroundColor: isSel ? accentDim : 'rgba(0,0,0,0.9)',
                          }}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-bold tracking-[0.12em]">
                                  {flight.callsign}
                                </span>
                                <span className="text-[10px] opacity-70 uppercase">
                                  ICAO: {flight.icao24.toUpperCase()}
                                </span>
                                {flight.squawk && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded border border-current/40 opacity-80">
                                    SQK {flight.squawk}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] opacity-75">
                                Origin: {flight.originCountry} • Dist: {flight.distanceKm} km
                              </p>
                            </div>
                            <span className="text-[10px] uppercase opacity-75 px-1.5 py-0.5 rounded border border-current/35">
                              {flight.onGround ? 'ON GROUND' : 'AIRBORNE'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                            <div className="rounded border border-current/25 px-2 py-1">
                              <div className="text-[9px] opacity-60 uppercase">Lat / Lon</div>
                              <div className="font-semibold">
                                {flight.latitude.toFixed(4)}, {flight.longitude.toFixed(4)}
                              </div>
                            </div>
                            <div className="rounded border border-current/25 px-2 py-1">
                              <div className="text-[9px] opacity-60 uppercase">Altitude</div>
                              <div className="font-semibold">
                                {flight.altitudeM.toLocaleString()} m / {flight.altitudeFt.toLocaleString()} ft
                              </div>
                            </div>
                            <div className="rounded border border-current/25 px-2 py-1">
                              <div className="text-[9px] opacity-60 uppercase">Velocity</div>
                              <div className="font-semibold">{flight.velocityKmh} km/h</div>
                            </div>
                            <div className="rounded border border-current/25 px-2 py-1">
                              <div className="text-[9px] opacity-60 uppercase">Heading</div>
                              <div className="font-semibold">
                                {flight.headingDeg}° {headingToCardinal(flight.headingDeg)}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedFlight(flight);
                                flyGlobeTo(flight.latitude, flight.longitude);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[10px] uppercase tracking-[0.08em] hover:opacity-85 cursor-pointer"
                              style={{ borderColor: accentBorder }}
                            >
                              <Crosshair className="w-3 h-3" /> Lock on Globe
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleFlightBreakdown(flight)}
                              disabled={breakdownLoadingIcao === flight.icao24}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[10px] uppercase tracking-[0.08em] hover:opacity-85 disabled:opacity-50 cursor-pointer"
                              style={{ borderColor: accentBorder }}
                            >
                              {breakdownLoadingIcao === flight.icao24 ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Sparkles className="w-3 h-3" />
                              )}
                              AI Breakdown
                            </button>
                            <a
                              href={earthUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border text-[10px] font-semibold uppercase tracking-[0.08em] hover:opacity-85"
                              style={{ borderColor: accentHex, backgroundColor: accentDim }}
                            >
                              <Globe2 className="w-3 h-3" /> 🌍 View Exact Position in Google Earth 3D
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>

                          {br && (
                            <div
                              className="mt-2 rounded border border-current/35 bg-black p-2.5 text-[11px] space-y-1 text-neutral-100"
                              style={{ borderColor: accentBorder }}
                            >
                              <div className="font-bold uppercase tracking-[0.12em]" style={{ color: accentHex }}>
                                AI Aircraft / Route Assessment
                              </div>
                              <div><strong>Airline (est.):</strong> {br.airlineEstimate}</div>
                              <div><strong>Aircraft Profile:</strong> {br.aircraftProfile}</div>
                              <div><strong>Flight Phase:</strong> {br.phaseOfFlight}</div>
                              <div><strong>Likely Corridor:</strong> {br.likelyCorridor}</div>
                              {br.tacticalNotes?.length > 0 && (
                                <ul className="list-disc pl-4 space-y-0.5 text-neutral-300">
                                  {br.tacticalNotes.map((n, i) => (
                                    <li key={i}>{n}</li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {breakdownError && (
                  <p className="text-xs text-amber-300">{breakdownError}</p>
                )}
              </>
            ) : (
              /* TRAIN ROUTE INTEL TAB */
              <div className="space-y-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleTrackTrain();
                  }}
                  className="flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="text"
                    value={trainQuery}
                    onChange={(e) => setTrainQuery(e.target.value)}
                    placeholder="Enter Indian train # or route (e.g. 12675, Kovai Express, Chennai Beach–Tambaram)"
                    className="flex-1 rounded border bg-black px-3 py-2 text-xs text-white placeholder:text-neutral-500 focus:outline-none"
                    style={{ borderColor: accentBorder }}
                  />
                  <button
                    type="submit"
                    disabled={trainLoading}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded border text-xs font-bold uppercase tracking-[0.12em] disabled:opacity-50 cursor-pointer shrink-0"
                    style={{ borderColor: accentHex, backgroundColor: accentDim }}
                  >
                    {trainLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <TrainFront className="w-3.5 h-3.5" />
                    )}
                    {trainLoading ? 'Tracing...' : '🚆 Track Train'}
                  </button>
                </form>

                {/* Quick Chennai Routes */}
                <div className="flex flex-wrap gap-1.5">
                  {CHENNAI_QUICK_TRAINS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => void handleTrackTrain(preset.query)}
                      className="px-2.5 py-1 rounded border text-[10px] uppercase tracking-[0.08em] hover:opacity-85 cursor-pointer"
                      style={{ borderColor: accentBorder }}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {trainError && (
                  <div className="rounded border border-amber-500/50 bg-amber-950/30 p-3 text-xs text-amber-200">
                    {trainError}
                  </div>
                )}

                {trainRoute && (
                  <div
                    className="rounded border p-3 bg-black/95 space-y-3"
                    style={{ borderColor: accentHex }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold tracking-[0.1em]">
                          {trainRoute.trainNumber} — {trainRoute.trainName}
                        </div>
                        <p className="text-[11px] opacity-80">
                          {trainRoute.trainType} • Zone: {trainRoute.zone} • {trainRoute.sourceStation} → {trainRoute.destinationStation}
                        </p>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded border border-current/40">
                        {trainRoute.distanceKm} km • {trainRoute.duration} • Avg {trainRoute.avgSpeedKmh} km/h
                      </span>
                    </div>

                    <div className="text-[11px] rounded border border-current/30 bg-black p-2 text-neutral-200">
                      <span className="font-bold uppercase" style={{ color: accentHex }}>Days: </span>
                      {trainRoute.operatingDays} — {trainRoute.liveStatusNote}
                    </div>

                    <div className="space-y-1.5">
                      {trainRoute.stations.map((st, idx) => {
                        const isSel = selectedStation?.code === st.code;
                        const earthUrl = buildGoogleEarth3dUrl(st.latitude, st.longitude, 300);
                        return (
                          <div
                            key={`${st.code}-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-2 rounded border px-2.5 py-2 text-[11px] transition-colors"
                            style={{
                              borderColor: isSel ? accentHex : accentBorder,
                              backgroundColor: isSel ? accentDim : 'rgba(0,0,0,0.85)',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedStation(st);
                                flyGlobeTo(st.latitude, st.longitude);
                              }}
                              className="text-left flex-1 min-w-[180px] cursor-pointer"
                            >
                              <div className="font-bold">
                                [{st.code}] {st.name}{' '}
                                <span className="font-normal opacity-65">(Day {st.day})</span>
                              </div>
                              <div className="text-[10px] opacity-75">
                                Arr: {st.arrival} • Dep: {st.departure} • {st.distanceKm} km • Halt: {st.haltMin}m •{' '}
                                {st.latitude.toFixed(4)}, {st.longitude.toFixed(4)}
                              </div>
                            </button>
                            <a
                              href={earthUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border text-[10px] uppercase tracking-[0.06em] hover:opacity-85 shrink-0"
                              style={{ borderColor: accentHex }}
                            >
                              <Globe2 className="w-3 h-3" /> Google Earth 3D
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT PANEL: INTERACTIVE 3D EARTH GLOBE RADAR + LIVE LOG */}
        <section
          className="lg:col-span-5 flex flex-col min-h-[340px] lg:min-h-0 gap-3"
        >
          <div
            className="flex-1 min-h-[260px] rounded-lg border bg-black relative overflow-hidden flex flex-col"
            style={{ borderColor: accentBorder, boxShadow: accentGlow }}
          >
            <div
              className="flex items-center justify-between px-3 py-1.5 border-b text-[10px] uppercase tracking-[0.14em] bg-black"
              style={{ borderColor: accentBorder }}
            >
              <span>3D EARTH RADAR // DRAG &amp; ZOOM</span>
              <span>
                {flights.length} ACFT • {trainRoute?.stations?.length ?? 0} STNS
              </span>
            </div>
            <div className="flex-1 min-h-[220px] relative">
              <SatanEarthGlobe3D
                theme={theme}
                centerLat={centerCoords.lat}
                centerLon={centerCoords.lon}
                flights={flights}
                trainRoute={trainRoute}
                selectedFlightIcao={selectedFlight?.icao24 ?? null}
                selectedStationCode={selectedStation?.code ?? null}
                focusTarget={focusTarget}
              />
            </div>
            {selectedFlight && activeTab === 'flights' && (
              <div
                className="flex items-center justify-between gap-2 px-3 py-1.5 border-t text-[10px] bg-black/95"
                style={{ borderColor: accentBorder }}
              >
                <span className="truncate">
                  LOCK: <strong>{selectedFlight.callsign}</strong> ({selectedFlight.altitudeFt} ft)
                </span>
                <a
                  href={buildGoogleEarth3dUrl(
                    selectedFlight.latitude,
                    selectedFlight.longitude,
                    Math.max(50, selectedFlight.altitudeM)
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline shrink-0"
                >
                  Earth 3D ↗
                </a>
              </div>
            )}
            {selectedStation && activeTab === 'trains' && (
              <div
                className="flex items-center justify-between gap-2 px-3 py-1.5 border-t text-[10px] bg-black/95"
                style={{ borderColor: accentBorder }}
              >
                <span className="truncate">
                  STN: <strong>{selectedStation.code}</strong> {selectedStation.name}
                </span>
                <a
                  href={buildGoogleEarth3dUrl(selectedStation.latitude, selectedStation.longitude, 300)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline shrink-0"
                >
                  Earth 3D ↗
                </a>
              </div>
            )}
          </div>

          {/* Rolling Terminal Telemetry Log */}
          <div
            className="h-32 rounded-lg border bg-black/95 p-2.5 overflow-y-auto text-[10px] leading-relaxed space-y-0.5 shrink-0"
            style={{ borderColor: accentBorder }}
          >
            {logs.map((entry) => (
              <div
                key={entry.id}
                className={
                  entry.tone === 'warn'
                    ? 'text-amber-300'
                    : entry.tone === 'accent'
                      ? ''
                      : 'opacity-70'
                }
              >
                <span className="opacity-50">[{entry.ts}]</span> {entry.text}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* BOTTOM CLI COMMAND LINE */}
      <form
        onSubmit={handleCliSubmit}
        className="relative z-10 flex items-center gap-2 px-3 sm:px-5 py-2.5 bg-black border-t"
        style={{ borderColor: accentBorder }}
      >
        <span className="text-xs font-bold shrink-0">root@satan:~$</span>
        <input
          type="text"
          value={cliInput}
          onChange={(e) => setCliInput(e.target.value)}
          placeholder='scan flights | track 12675 | theme green | theme red | exit'
          className="flex-1 bg-transparent text-xs text-white placeholder:text-neutral-500 focus:outline-none"
          aria-label="Satan Overdrive terminal command input"
        />
        <button
          type="submit"
          className="px-3 py-1 rounded border text-[10px] font-bold uppercase tracking-[0.14em] cursor-pointer"
          style={{ borderColor: accentHex, backgroundColor: accentDim }}
        >
          Run
        </button>
      </form>
        </>
      )}
    </div>
  );
}
