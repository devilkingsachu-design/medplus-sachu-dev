import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Droplets,
  HeartPulse,
  Play,
  RotateCcw,
  ShieldAlert,
  Syringe,
  Volume2,
  VolumeX,
  Wind,
  XCircle,
  Zap,
} from 'lucide-react';

type RhythmType = 'sinus' | 'tachy' | 'stemi' | 'vfib' | 'asystole';

type ScenarioId = 'anaphylaxis' | 'stemi-vf' | 'dka' | 'status-epilepticus';

type InterventionId =
  | 'adrenaline'
  | 'defibrillate'
  | 'amiodarone'
  | 'iv_fluids'
  | 'intubate'
  | 'insulin'
  | 'lorazepam';

interface Vitals {
  hr: number;
  spo2: number;
  sbp: number;
  dbp: number;
  rr: number;
  rhythm: RhythmType;
  etco2: number;
}

interface InterventionDef {
  id: InterventionId;
  label: string;
  dose: string;
  category: string;
  icon: React.FC<{ className?: string }>;
}

interface ScenarioConfig {
  id: ScenarioId;
  title: string;
  shortTitle: string;
  acuity: string;
  patientLine: string;
  presentingComplaint: string;
  initialVitals: Vitals;
  requiredOrder: InterventionId[];
  helpfulIds: InterventionId[];
  contraindicatedIds: InterventionId[];
  arrestThresholdSec?: number;
  pearl: string;
  keyLabLine: string;
}

interface EventLogEntry {
  id: number;
  elapsedSec: number;
  label: string;
  detail: string;
  tone: 'good' | 'warn' | 'bad' | 'info';
}

interface SimOutcome {
  status: 'stabilized' | 'arrest';
  elapsedSec: number;
  score: number;
  firstCriticalSec: number | null;
  completedRequired: InterventionId[];
  missedRequired: InterventionId[];
  contraindicatedUsed: InterventionId[];
}

const TOTAL_CODE_SECONDS = 90;

const INTERVENTIONS: InterventionDef[] = [
  {
    id: 'adrenaline',
    label: 'IV Adrenaline',
    dose: '1 mg (1:10,000) / 0.5 mg IM',
    category: 'Vasopressor',
    icon: Syringe,
  },
  {
    id: 'defibrillate',
    label: 'Defibrillate 200J',
    dose: 'Biphasic unsynchronized',
    category: 'Electrotherapy',
    icon: Zap,
  },
  {
    id: 'amiodarone',
    label: 'Amiodarone',
    dose: '300 mg IV bolus',
    category: 'Antiarrhythmic',
    icon: HeartPulse,
  },
  {
    id: 'iv_fluids',
    label: 'IV Fluids',
    dose: '1000 mL 0.9% NS rapid',
    category: 'Resuscitation',
    icon: Droplets,
  },
  {
    id: 'intubate',
    label: 'Intubate',
    dose: 'RSI + 100% FiO2 ETT',
    category: 'Airway',
    icon: Wind,
  },
  {
    id: 'insulin',
    label: 'Insulin',
    dose: '0.1 U/kg/hr Regular IV',
    category: 'Metabolic',
    icon: Activity,
  },
  {
    id: 'lorazepam',
    label: 'IV Lorazepam',
    dose: '4 mg slow IV push',
    category: 'Anticonvulsant',
    icon: ShieldAlert,
  },
];

const SCENARIOS: ScenarioConfig[] = [
  {
    id: 'anaphylaxis',
    title: 'Anaphylactic Shock',
    shortTitle: 'Anaphylaxis',
    acuity: 'Critical Airway & Shock',
    patientLine: '24F · Post-IV ceftriaxone · Generalized urticaria & stridor',
    presentingComplaint:
      'Sudden hoarseness, audible inspiratory stridor, diffuse wheeze, and rapidly falling blood pressure 4 minutes after antibiotic infusion.',
    initialVitals: {
      hr: 144,
      spo2: 81,
      sbp: 68,
      dbp: 38,
      rr: 31,
      rhythm: 'tachy',
      etco2: 28,
    },
    requiredOrder: ['adrenaline', 'iv_fluids', 'intubate'],
    helpfulIds: ['adrenaline', 'iv_fluids', 'intubate'],
    contraindicatedIds: ['defibrillate', 'insulin', 'amiodarone'],
    pearl:
      'First-line treatment in anaphylaxis is immediate Adrenaline (0.5 mg IM into mid-outer thigh, or titrated IV in refractory shock) followed by aggressive crystalloid bolus and early airway protection before laryngeal edema seals the glottis.',
    keyLabLine: 'Tryptase ↑ · Lactate 5.2 mmol/L · Stridor + Bronchospasm',
  },
  {
    id: 'stemi-vf',
    title: 'Acute STEMI with Ventricular Fibrillation',
    shortTitle: 'STEMI / VF Arrest',
    acuity: 'Shockable Arrest',
    patientLine: '58M · Crushing chest pain · Collapse in ED Bay 2',
    presentingComplaint:
      'Diaphoretic male with anterior ST elevation (V1–V4) who suddenly becomes unresponsive and pulseless with chaotic fibrillatory rhythm.',
    initialVitals: {
      hr: 132,
      spo2: 84,
      sbp: 82,
      dbp: 48,
      rr: 26,
      rhythm: 'stemi',
      etco2: 22,
    },
    requiredOrder: ['defibrillate', 'adrenaline', 'amiodarone', 'intubate'],
    helpfulIds: ['defibrillate', 'adrenaline', 'amiodarone', 'intubate', 'iv_fluids'],
    contraindicatedIds: ['insulin', 'lorazepam'],
    arrestThresholdSec: 8,
    pearl:
      'In Ventricular Fibrillation (shockable arrest), immediate unsynchronized biphasic defibrillation (120–200J) is the highest-priority determinant of survival, paired with high-quality CPR, IV Adrenaline 1 mg every 3–5 min, and Amiodarone 300 mg for refractory VF.',
    keyLabLine: 'Troponin I 18.4 ng/mL · ST↑ V1–V4 · K+ 3.9 mEq/L',
  },
  {
    id: 'dka',
    title: 'Diabetic Ketoacidosis (DKA)',
    shortTitle: 'DKA Crisis',
    acuity: 'Severe Metabolic Acidosis',
    patientLine: '22F · Kussmaul breathing · Altered sensorium',
    presentingComplaint:
      'Type 1 diabetic presenting with fruity breath odor, deep rapid respirations, dry mucous membranes, severe volume depletion, and hypotension.',
    initialVitals: {
      hr: 136,
      spo2: 93,
      sbp: 76,
      dbp: 44,
      rr: 35,
      rhythm: 'tachy',
      etco2: 19,
    },
    requiredOrder: ['iv_fluids', 'insulin'],
    helpfulIds: ['iv_fluids', 'insulin'],
    contraindicatedIds: ['defibrillate', 'amiodarone', 'adrenaline', 'lorazepam'],
    pearl:
      'Always restore intravascular volume FIRST with rapid 0.9% NaCl bolus before starting Regular IV Insulin (0.1 U/kg/hr), and verify serum K+ > 3.3 mEq/L to prevent fatal hypokalemic arrhythmias during insulin-driven potassium shift.',
    keyLabLine: 'Glucose 548 mg/dL · pH 7.08 · HCO3- 7 · Anion Gap 26 · K+ 4.1',
  },
  {
    id: 'status-epilepticus',
    title: 'Status Epilepticus',
    shortTitle: 'Status Epilepticus',
    acuity: 'Neurologic Emergency',
    patientLine: '28M · Continuous generalized tonic-clonic seizure > 6 min',
    presentingComplaint:
      'Unresponsive patient with continuous convulsions, jaw clenching, peri-oral cyanosis, pooling secretions, and rapidly falling oxygen saturation.',
    initialVitals: {
      hr: 150,
      spo2: 75,
      sbp: 172,
      dbp: 108,
      rr: 8,
      rhythm: 'tachy',
      etco2: 58,
    },
    requiredOrder: ['lorazepam', 'intubate', 'iv_fluids'],
    helpfulIds: ['lorazepam', 'intubate', 'iv_fluids'],
    contraindicatedIds: ['defibrillate', 'amiodarone', 'insulin'],
    pearl:
      'First-line emergent control is IV Lorazepam (0.1 mg/kg, max 4 mg) paired with immediate airway stabilization, oxygenation, and IV access (checking point-of-care glucose to rule out hypoglycemia). Second-line loading: levetiracetam, fosphenytoin, or valproate.',
    keyLabLine: 'SpO2 75% · EtCO2 58 mmHg · Glucose 94 mg/dL · pH 7.18',
  },
];

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

/** Realistic single-beat ECG waveform height (normalized roughly -0.45 to +1.05). */
function sampleEcgWave(phase: number, rhythm: RhythmType, timeSec: number): number {
  if (rhythm === 'asystole') {
    return Math.sin(timeSec * 1.4) * 0.015;
  }
  if (rhythm === 'vfib') {
    return (
      Math.sin(timeSec * 29.0) * 0.34 +
      Math.sin(timeSec * 17.5 + 1.3) * 0.25 +
      Math.cos(timeSec * 41.2) * 0.16
    );
  }

  const p = ((phase % 1) + 1) % 1;
  // P wave
  const pWave =
    rhythm === 'stemi'
      ? 0.11 * Math.exp(-Math.pow((p - 0.16) / 0.032, 2))
      : 0.13 * Math.exp(-Math.pow((p - 0.16) / 0.032, 2));
  // Q dip
  const qWave = -0.14 * Math.exp(-Math.pow((p - 0.285) / 0.014, 2));
  // Sharp R spike
  const rWave = 0.96 * Math.exp(-Math.pow((p - 0.315) / 0.012, 2));
  // S dip
  const sWave = -0.26 * Math.exp(-Math.pow((p - 0.345) / 0.015, 2));
  // ST elevation (tombstone morphology for Acute STEMI)
  const stElev =
    rhythm === 'stemi'
      ? 0.38 * Math.exp(-Math.pow((p - 0.44) / 0.075, 2))
      : 0;
  // T wave
  const tWave =
    rhythm === 'stemi'
      ? 0.34 * Math.exp(-Math.pow((p - 0.56) / 0.068, 2))
      : 0.24 * Math.exp(-Math.pow((p - 0.56) / 0.055, 2));

  return pWave + qWave + rWave + sWave + stElev + tWave;
}

/** Realistic arterial/pulse-ox plethysmograph waveform with dicrotic notch. */
function samplePlethWave(phase: number, vitals: Vitals, timeSec: number): number {
  if (vitals.rhythm === 'asystole' || vitals.rhythm === 'vfib' || vitals.sbp <= 10) {
    return Math.sin(timeSec * 2.1) * 0.015;
  }
  const p = ((phase % 1) + 1) % 1;
  const systolicPeak = Math.exp(-Math.pow((p - 0.24) / 0.085, 2));
  const dicroticNotch = 0.42 * Math.exp(-Math.pow((p - 0.49) / 0.11, 2));
  const ampScale = clamp((vitals.sbp - 30) / 90, 0.28, 1.0);
  return (systolicPeak + dicroticNotch) * 0.85 * ampScale - 0.25;
}

/** Realistic capnography / respiratory trace (EtCO2 wave). */
function sampleRespWave(timeSec: number, vitals: Vitals): number {
  if (vitals.rr <= 2 || vitals.rhythm === 'asystole') {
    return -0.35;
  }
  const freq = Math.max(0.08, vitals.rr / 60);
  const p = (timeSec * freq) % 1;
  // Square-ish alveolar plateau characteristic of capnography
  let wave = 0;
  if (p < 0.12) wave = 0;
  else if (p < 0.24) wave = (p - 0.12) / 0.12;
  else if (p < 0.62) wave = 1.0 + (p - 0.24) * 0.18;
  else if (p < 0.72) wave = Math.max(0, 1.07 * (1 - (p - 0.62) / 0.1));
  else wave = 0;
  const ampScale = clamp(vitals.etco2 / 48, 0.35, 1.2);
  return wave * 0.68 * ampScale - 0.38;
}

export const CodeBlueSimulatorView: React.FC = () => {
  const [selectedScenarioId, setSelectedScenarioId] = useState<ScenarioId>('stemi-vf');
  const scenario = useMemo(
    () => SCENARIOS.find((s) => s.id === selectedScenarioId) ?? SCENARIOS[0],
    [selectedScenarioId]
  );

  const [phase, setPhase] = useState<'ready' | 'running' | 'complete'>('ready');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [timeLeft, setTimeLeft] = useState(TOTAL_CODE_SECONDS);
  const [vitals, setVitals] = useState<Vitals>(scenario.initialVitals);
  const [usedActions, setUsedActions] = useState<InterventionId[]>([]);
  const [eventLog, setEventLog] = useState<EventLogEntry[]>([]);
  const [outcome, setOutcome] = useState<SimOutcome | null>(null);
  const [shockFlash, setShockFlash] = useState(false);

  const vitalsRef = useRef<Vitals>(vitals);
  vitalsRef.current = vitals;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;
  const usedActionsRef = useRef<InterventionId[]>(usedActions);
  usedActionsRef.current = usedActions;
  const elapsedRef = useRef(0);
  const firstCriticalSecRef = useRef<number | null>(null);
  const eventSeqRef = useRef(1);
  const arrestedSecondsRef = useRef(0);
  const stabilizedTicksRef = useRef(0);
  const vfTriggeredRef = useRef(false);
  const lastLogRef = useRef<EventLogEntry[]>([]);
  lastLogRef.current = eventLog;

  // Web Audio API realistic bedside ECG tone generator
  const audioCtxRef = useRef<AudioContext | null>(null);
  const flatlineOscRef = useRef<OscillatorNode | null>(null);
  const flatlineGainRef = useRef<GainNode | null>(null);
  const lastBeatAtRef = useRef(0);

  const ensureAudioContext = useCallback(() => {
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new Ctor();
      }
      if (audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume();
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  }, []);

  const stopFlatlineTone = useCallback(() => {
    try {
      flatlineOscRef.current?.stop();
      flatlineOscRef.current?.disconnect();
      flatlineGainRef.current?.disconnect();
    } catch {
      // Ignore already-stopped nodes
    }
    flatlineOscRef.current = null;
    flatlineGainRef.current = null;
  }, []);

  const startFlatlineTone = useCallback(() => {
    if (!soundEnabledRef.current || flatlineOscRef.current) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.075, ctx.currentTime + 0.08);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      flatlineOscRef.current = osc;
      flatlineGainRef.current = gain;
    } catch {
      // Ignore audio errors
    }
  }, [ensureAudioContext]);

  const playQrsBeep = useCallback(
    (spo2: number, rhythm: RhythmType) => {
      if (!soundEnabledRef.current) return;
      const ctx = ensureAudioContext();
      if (!ctx) return;
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        // Real pulse-ox frequency drops as SpO2 falls
        const freq =
          rhythm === 'vfib'
            ? 340 + Math.random() * 140
            : clamp(410 + (spo2 - 65) * 14, 380, 910);
        osc.type = rhythm === 'vfib' ? 'sawtooth' : 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(rhythm === 'vfib' ? 0.045 : 0.065, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, now + (rhythm === 'vfib' ? 0.14 : 0.095));
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.16);
      } catch {
        // Ignore audio errors
      }
    },
    [ensureAudioContext]
  );

  const playDefibShockSfx = useCallback(() => {
    if (!soundEnabledRef.current) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      // Short capacitor sweep then deep biphasic thump
      const charge = ctx.createOscillator();
      const cGain = ctx.createGain();
      charge.type = 'sine';
      charge.frequency.setValueAtTime(600, now);
      charge.frequency.exponentialRampToValueAtTime(2100, now + 0.22);
      cGain.gain.setValueAtTime(0.05, now);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      charge.connect(cGain);
      cGain.connect(ctx.destination);
      charge.start(now);
      charge.stop(now + 0.25);

      const thump = ctx.createOscillator();
      const tGain = ctx.createGain();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(140, now + 0.24);
      thump.frequency.exponentialRampToValueAtTime(38, now + 0.50);
      tGain.gain.setValueAtTime(0.22, now + 0.24);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
      thump.connect(tGain);
      tGain.connect(ctx.destination);
      thump.start(now + 0.24);
      thump.stop(now + 0.54);
    } catch {
      // Ignore
    }
  }, [ensureAudioContext]);

  const playRoscChime = useCallback(() => {
    if (!soundEnabledRef.current) return;
    const ctx = ensureAudioContext();
    if (!ctx) return;
    try {
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((f, idx) => {
        const now = ctx.currentTime + idx * 0.11;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.exponentialRampToValueAtTime(0.075, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.36);
      });
    } catch {
      // Ignore
    }
  }, [ensureAudioContext]);

  useEffect(() => {
    if (!soundEnabled) {
      stopFlatlineTone();
    } else if (phase === 'running' && vitalsRef.current.rhythm === 'asystole') {
      startFlatlineTone();
    }
  }, [soundEnabled, phase, startFlatlineTone, stopFlatlineTone]);

  useEffect(() => {
    return () => {
      stopFlatlineTone();
      try {
        void audioCtxRef.current?.close();
      } catch {
        // Ignore
      }
    };
  }, [stopFlatlineTone]);

  const pushLog = useCallback((label: string, detail: string, tone: EventLogEntry['tone']) => {
    const entry: EventLogEntry = {
      id: eventSeqRef.current++,
      elapsedSec: elapsedRef.current,
      label,
      detail,
      tone,
    };
    setEventLog((prev) => [entry, ...prev].slice(0, 14));
  }, []);

  const finalizeSimulation = useCallback(
    (status: 'stabilized' | 'arrest', currentUsed: InterventionId[]) => {
      stopFlatlineTone();
      const uniqueUsed = new Set(currentUsed);
      const completedRequired = scenario.requiredOrder.filter((id) => uniqueUsed.has(id));
      const missedRequired = scenario.requiredOrder.filter((id) => !uniqueUsed.has(id));
      const contraindicatedUsed = currentUsed.filter((id) =>
        scenario.contraindicatedIds.includes(id)
      );

      let score = status === 'stabilized' ? 50 : 12;
      score += Math.round((completedRequired.length / scenario.requiredOrder.length) * 40);
      if (firstCriticalSecRef.current !== null && firstCriticalSecRef.current <= 18) {
        score += 10;
      } else if (firstCriticalSecRef.current !== null && firstCriticalSecRef.current <= 35) {
        score += 5;
      }
      score -= contraindicatedUsed.length * 14;
      score = clamp(score, 0, 100);

      if (status === 'stabilized') {
        playRoscChime();
      }

      setOutcome({
        status,
        elapsedSec: elapsedRef.current,
        score,
        firstCriticalSec: firstCriticalSecRef.current,
        completedRequired,
        missedRequired,
        contraindicatedUsed,
      });
      setPhase('complete');
    },
    [playRoscChime, scenario, stopFlatlineTone]
  );

  const handleSelectScenario = useCallback(
    (id: ScenarioId) => {
      stopFlatlineTone();
      const next = SCENARIOS.find((s) => s.id === id) ?? SCENARIOS[0];
      setSelectedScenarioId(id);
      setPhase('ready');
      setTimeLeft(TOTAL_CODE_SECONDS);
      setVitals(next.initialVitals);
      setUsedActions([]);
      setEventLog([]);
      setOutcome(null);
      elapsedRef.current = 0;
      firstCriticalSecRef.current = null;
      arrestedSecondsRef.current = 0;
      stabilizedTicksRef.current = 0;
      vfTriggeredRef.current = false;
    },
    [stopFlatlineTone]
  );

  const handleStartCode = useCallback(() => {
    stopFlatlineTone();
    ensureAudioContext();
    elapsedRef.current = 0;
    firstCriticalSecRef.current = null;
    arrestedSecondsRef.current = 0;
    stabilizedTicksRef.current = 0;
    vfTriggeredRef.current = false;
    setTimeLeft(TOTAL_CODE_SECONDS);
    setVitals({ ...scenario.initialVitals });
    setUsedActions([]);
    setOutcome(null);
    setEventLog([
      {
        id: eventSeqRef.current++,
        elapsedSec: 0,
        label: 'Code Blue Activated',
        detail: `${scenario.title} — ${scenario.patientLine}`,
        tone: 'warn',
      },
    ]);
    setPhase('running');
  }, [ensureAudioContext, scenario, stopFlatlineTone]);

  // 1-second pathophysiology & countdown ticker
  useEffect(() => {
    if (phase !== 'running') return;
    const id = window.setInterval(() => {
      elapsedRef.current += 1;
      const elapsed = elapsedRef.current;
      const used = usedActionsRef.current;
      const hasAction = (a: InterventionId) => used.includes(a);

      setTimeLeft((prev) => {
        const next = Math.max(0, prev - 1);
        if (next === 0) {
          const v = vitalsRef.current;
          const allCriticalDone = scenario.requiredOrder.every((req) => used.includes(req));
          const survived =
            allCriticalDone && v.rhythm !== 'asystole' && v.rhythm !== 'vfib' && v.spo2 >= 85;
          window.setTimeout(() => finalizeSimulation(survived ? 'stabilized' : 'arrest', used), 0);
        }
        return next;
      });

      setVitals((prev) => {
        const next = { ...prev };

        // Scenario-specific pathophysiology deterioration / recovery
        if (scenario.id === 'stemi-vf') {
          if (
            !vfTriggeredRef.current &&
            elapsed >= (scenario.arrestThresholdSec ?? 8) &&
            !hasAction('defibrillate')
          ) {
            vfTriggeredRef.current = true;
            next.rhythm = 'vfib';
            next.hr = 0;
            next.sbp = 0;
            next.dbp = 0;
            next.rr = 0;
            next.spo2 = Math.max(58, next.spo2 - 12);
            next.etco2 = 11;
            pushLog(
              'Rhythm Deterioration: Ventricular Fibrillation',
              'Patient became pulseless — deliver immediate 200J biphasic shock.',
              'bad'
            );
          } else if (next.rhythm === 'vfib') {
            next.spo2 = Math.max(40, next.spo2 - 1.6);
            arrestedSecondsRef.current += 1;
            if (arrestedSecondsRef.current >= 32 && !hasAction('defibrillate')) {
              next.rhythm = 'asystole';
              next.hr = 0;
              next.sbp = 0;
              next.dbp = 0;
              next.etco2 = 6;
              pushLog('Rhythm Deterioration: Asystole', 'Prolonged untreated VF progressed to flatline arrest.', 'bad');
            }
          } else if (next.rhythm === 'sinus' || next.rhythm === 'tachy' || next.rhythm === 'stemi') {
            if (hasAction('defibrillate') && hasAction('adrenaline') && hasAction('amiodarone')) {
              next.rhythm = 'sinus';
              next.hr = Math.round(next.hr + (84 - next.hr) * 0.2);
              next.sbp = Math.round(next.sbp + (116 - next.sbp) * 0.2);
              next.dbp = Math.round(next.dbp + (72 - next.dbp) * 0.2);
              next.spo2 = clamp(next.spo2 + (hasAction('intubate') ? 1.8 : 0.6), 50, 99);
              next.rr = hasAction('intubate') ? 14 : Math.max(16, next.rr - 1);
              next.etco2 = Math.round(next.etco2 + (38 - next.etco2) * 0.25);
            } else if (hasAction('defibrillate')) {
              next.hr = Math.round(next.hr + (108 - next.hr) * 0.14);
              next.sbp = Math.round(next.sbp + (94 - next.sbp) * 0.12);
              next.spo2 = clamp(next.spo2 + (hasAction('intubate') ? 1.4 : -0.4), 55, 96);
            }
          }
        } else if (scenario.id === 'anaphylaxis') {
          if (hasAction('adrenaline') && hasAction('iv_fluids')) {
            next.hr = Math.round(next.hr + (94 - next.hr) * 0.18);
            next.sbp = Math.round(next.sbp + (118 - next.sbp) * 0.2);
            next.dbp = Math.round(next.dbp + (74 - next.dbp) * 0.2);
            next.spo2 = clamp(next.spo2 + (hasAction('intubate') ? 2.2 : 1.0), 50, 99);
            next.rr = Math.round(next.rr + (16 - next.rr) * 0.2);
            next.etco2 = Math.round(next.etco2 + (37 - next.etco2) * 0.2);
            if (next.hr < 105 && next.sbp >= 102) next.rhythm = 'sinus';
          } else {
            next.sbp = Math.max(36, next.sbp - (hasAction('iv_fluids') ? 0.4 : 1.4));
            next.dbp = Math.max(20, next.dbp - 0.8);
            next.spo2 = Math.max(52, next.spo2 - (hasAction('intubate') ? 0.2 : 1.3));
            next.hr = Math.min(176, next.hr + 1.0);
            if (next.spo2 <= 54 && next.sbp <= 42) {
              next.rhythm = 'asystole';
              next.hr = 0;
              next.sbp = 0;
              next.dbp = 0;
              next.rr = 0;
              pushLog('Hypoxic Arrest: Asystole', 'Untreated airway obstruction & distributive shock.', 'bad');
            }
          }
        } else if (scenario.id === 'dka') {
          if (hasAction('iv_fluids') && hasAction('insulin')) {
            next.hr = Math.round(next.hr + (90 - next.hr) * 0.16);
            next.sbp = Math.round(next.sbp + (118 - next.sbp) * 0.18);
            next.dbp = Math.round(next.dbp + (74 - next.dbp) * 0.18);
            next.rr = Math.round(next.rr + (18 - next.rr) * 0.16);
            next.spo2 = clamp(next.spo2 + 0.6, 80, 99);
            next.etco2 = Math.round(next.etco2 + (34 - next.etco2) * 0.16);
            if (next.hr < 104 && next.sbp >= 102) next.rhythm = 'sinus';
          } else if (hasAction('iv_fluids')) {
            next.sbp = Math.min(104, next.sbp + 1.0);
            next.hr = Math.max(114, next.hr - 0.8);
          } else {
            next.sbp = Math.max(46, next.sbp - 1.1);
            next.hr = Math.min(168, next.hr + 0.8);
            next.rr = Math.min(44, next.rr + 0.3);
            if (next.sbp <= 48) {
              next.rhythm = 'vfib';
              next.hr = 0;
              next.sbp = 0;
              next.dbp = 0;
              pushLog('Shock Collapse: VF Arrest', 'Severe untreated hypovolemia & acidosis.', 'bad');
            }
          }
        } else if (scenario.id === 'status-epilepticus') {
          if (hasAction('lorazepam') && hasAction('intubate')) {
            next.hr = Math.round(next.hr + (88 - next.hr) * 0.2);
            next.sbp = Math.round(next.sbp + (122 - next.sbp) * 0.18);
            next.dbp = Math.round(next.dbp + (78 - next.dbp) * 0.18);
            next.spo2 = clamp(next.spo2 + 2.4, 55, 99);
            next.rr = 14;
            next.etco2 = Math.round(next.etco2 + (39 - next.etco2) * 0.22);
            if (next.hr < 105) next.rhythm = 'sinus';
          } else {
            next.spo2 = Math.max(48, next.spo2 - (hasAction('intubate') ? -0.8 : 1.3));
            next.etco2 = Math.min(78, next.etco2 + (hasAction('intubate') ? -0.8 : 0.8));
            if (next.spo2 <= 50) {
              next.rhythm = 'asystole';
              next.hr = 0;
              next.sbp = 0;
              next.dbp = 0;
              next.rr = 0;
              pushLog('Hypoxic Arrest: Asystole', 'Sustained convulsive apnea caused arrest.', 'bad');
            }
          }
        }

        // Sync flatline tone
        if (next.rhythm === 'asystole') {
          startFlatlineTone();
        } else {
          stopFlatlineTone();
        }

        // Check early ROSC / Stabilization victory condition
        const allReq = scenario.requiredOrder.every((req) => used.includes(req));
        const vitalsStable =
          next.rhythm === 'sinus' &&
          next.spo2 >= 94 &&
          next.sbp >= 100 &&
          next.hr >= 60 &&
          next.hr <= 110;
        if (allReq && vitalsStable) {
          stabilizedTicksRef.current += 1;
          if (stabilizedTicksRef.current >= 4) {
            window.setTimeout(() => finalizeSimulation('stabilized', used), 0);
          }
        } else {
          stabilizedTicksRef.current = 0;
        }

        if (next.rhythm === 'asystole') {
          arrestedSecondsRef.current += 1;
          if (arrestedSecondsRef.current >= 14) {
            window.setTimeout(() => finalizeSimulation('arrest', used), 0);
          }
        }

        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [finalizeSimulation, phase, pushLog, scenario, startFlatlineTone, stopFlatlineTone]);

  // Execute clinical rapid intervention
  const handleIntervention = useCallback(
    (actionId: InterventionId) => {
      if (phase !== 'running') return;
      ensureAudioContext();
      const def = INTERVENTIONS.find((d) => d.id === actionId);
      if (!def) return;

      const isRequired = scenario.requiredOrder.includes(actionId);
      const isContra = scenario.contraindicatedIds.includes(actionId);
      const alreadyUsed = usedActionsRef.current.includes(actionId);

      if (isRequired && firstCriticalSecRef.current === null) {
        firstCriticalSecRef.current = elapsedRef.current;
      }

      setUsedActions((prev) => [...prev, actionId]);

      if (actionId === 'defibrillate') {
        playDefibShockSfx();
        setShockFlash(true);
        window.setTimeout(() => setShockFlash(false), 240);
      }

      if (isContra) {
        pushLog(
          `Contraindicated: ${def.label}`,
          actionId === 'defibrillate'
            ? 'Inappropriate shock delivered to organized rhythm — provoked arrhythmia instability.'
            : actionId === 'insulin'
              ? 'Unindicated insulin risks severe hypoglycemia & hypokalemia.'
              : 'Not indicated in this emergency protocol.',
          'bad'
        );
        setVitals((prev) => ({
          ...prev,
          hr: prev.rhythm === 'asystole' ? 0 : Math.min(182, prev.hr + 18),
          sbp: prev.rhythm === 'asystole' ? 0 : Math.max(42, prev.sbp - 14),
          spo2: Math.max(54, prev.spo2 - 5),
        }));
        return;
      }

      if (alreadyUsed && actionId !== 'adrenaline' && actionId !== 'defibrillate') {
        pushLog(`${def.label} (Already Administered)`, 'Continue targeted resuscitation.', 'info');
        return;
      }

      if (scenario.id === 'stemi-vf') {
        if (actionId === 'defibrillate') {
          stopFlatlineTone();
          const hasMeds = usedActionsRef.current.includes('amiodarone');
          setVitals((prev) => ({
            ...prev,
            rhythm: hasMeds ? 'sinus' : 'tachy',
            hr: hasMeds ? 92 : 124,
            sbp: hasMeds ? 110 : 88,
            dbp: hasMeds ? 68 : 54,
            spo2: Math.max(prev.spo2, hasMeds ? 94 : 86),
            rr: prev.rr > 0 ? prev.rr : 14,
            etco2: hasMeds ? 36 : 26,
          }));
          pushLog(
            '200J Biphasic Shock Delivered',
            hasMeds
              ? 'VF terminated — organized sinus rhythm restored!'
              : 'Temporary conversion achieved. Give IV Adrenaline & Amiodarone 300 mg.',
            'good'
          );
        } else if (actionId === 'adrenaline') {
          setVitals((prev) => ({
            ...prev,
            sbp: prev.rhythm === 'vfib' ? prev.sbp : Math.min(126, prev.sbp + 16),
            dbp: prev.rhythm === 'vfib' ? prev.dbp : Math.min(82, prev.dbp + 10),
            etco2: Math.min(38, prev.etco2 + 6),
          }));
          pushLog('IV Adrenaline 1 mg Given', 'Improved coronary & cerebral perfusion pressure.', 'good');
        } else if (actionId === 'amiodarone') {
          pushLog(
            'Amiodarone 300 mg IV Given',
            'Stabilized myocardial membrane for refractory ventricular arrhythmia.',
            'good'
          );
        } else if (actionId === 'intubate') {
          setVitals((prev) => ({
            ...prev,
            spo2: clamp(prev.spo2 + 10, 70, 99),
            rr: 14,
            etco2: clamp(prev.etco2 + 8, 22, 42),
          }));
          pushLog('Endotracheal Intubation Secured', '100% FiO2 ventilation active · waveform capnography online.', 'good');
        } else {
          pushLog(`${def.label} Administered`, 'Supportive measure logged.', 'info');
        }
        return;
      }

      if (scenario.id === 'anaphylaxis') {
        if (actionId === 'adrenaline') {
          stopFlatlineTone();
          setVitals((prev) => ({
            ...prev,
            rhythm: 'tachy',
            sbp: Math.min(118, Math.max(92, prev.sbp + 28)),
            dbp: Math.min(76, Math.max(58, prev.dbp + 18)),
            spo2: clamp(prev.spo2 + 9, 78, 97),
            hr: Math.max(108, prev.hr - 14),
            rr: Math.max(18, prev.rr - 6),
          }));
          pushLog('Adrenaline Administered', 'Bronchodilation + vasoconstriction reversing anaphylactic shock.', 'good');
        } else if (actionId === 'iv_fluids') {
          setVitals((prev) => ({
            ...prev,
            sbp: Math.min(122, prev.sbp + 18),
            dbp: Math.min(78, prev.dbp + 10),
          }));
          pushLog('IV Crystalloid Bolus Infusing', 'Restoring distributive intravascular volume.', 'good');
        } else if (actionId === 'intubate') {
          setVitals((prev) => ({
            ...prev,
            spo2: clamp(prev.spo2 + 12, 82, 99),
            rr: 14,
            etco2: 36,
          }));
          pushLog('Definitive Airway Secured', 'Bypassed laryngeal edema; oxygenation recovering rapidly.', 'good');
        }
        return;
      }

      if (scenario.id === 'dka') {
        if (actionId === 'iv_fluids') {
          setVitals((prev) => ({
            ...prev,
            sbp: Math.min(118, prev.sbp + 22),
            dbp: Math.min(74, prev.dbp + 14),
            hr: Math.max(108, prev.hr - 14),
          }));
          pushLog('0.9% NaCl Bolus Started', 'Intravascular volume restoring renal & tissue perfusion.', 'good');
        } else if (actionId === 'insulin') {
          const gaveFluidsFirst = usedActionsRef.current.includes('iv_fluids');
          if (!gaveFluidsFirst) {
            pushLog(
              'Insulin Started Before Fluids',
              'Caution: Always start IV 0.9% NaCl resuscitation FIRST in DKA to prevent vascular collapse.',
              'warn'
            );
            setVitals((prev) => ({
              ...prev,
              sbp: Math.max(58, prev.sbp - 6),
            }));
          } else {
            setVitals((prev) => ({
              ...prev,
              rhythm: 'sinus',
              rr: Math.max(18, prev.rr - 10),
              etco2: Math.min(34, prev.etco2 + 10),
              hr: Math.max(88, prev.hr - 18),
            }));
            pushLog('Regular IV Insulin Started', 'Halting ketogenesis and closing anion-gap acidosis.', 'good');
          }
        }
        return;
      }

      if (scenario.id === 'status-epilepticus') {
        if (actionId === 'lorazepam') {
          pushLog('IV Lorazepam 4 mg Administered', 'Convulsive activity terminating · monitor airway patency.', 'good');
          setVitals((prev) => ({
            ...prev,
            hr: Math.max(98, prev.hr - 26),
            sbp: Math.max(122, prev.sbp - 26),
            dbp: Math.max(76, prev.dbp - 16),
          }));
        } else if (actionId === 'intubate') {
          setVitals((prev) => ({
            ...prev,
            spo2: clamp(prev.spo2 + 18, 86, 99),
            rr: 14,
            etco2: 39,
          }));
          pushLog('Airway Protected & Oxygenated', 'Reversed hypoxic/hypercapnic respiratory arrest.', 'good');
        } else if (actionId === 'iv_fluids') {
          pushLog('IV Access & Crystalloid Support Active', 'Ready for second-line antiepileptic load if needed.', 'good');
        }
      }
    },
    [ensureAudioContext, phase, playDefibShockSfx, pushLog, scenario, stopFlatlineTone]
  );

  // Real-time high-DPI HTML5 Canvas ECG + SpO2 Pleth + Capnography Monitor
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const SWEEP_SECONDS = 5.0;
    const ecgBuffer: number[] = [];
    const plethBuffer: number[] = [];
    const respBuffer: number[] = [];
    let bufferCols = 400;
    let writeX = 0;
    let ecgPhase = 0;
    let lastTime = performance.now();
    let simTime = 0;
    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bufferCols = Math.max(240, Math.floor(w));
      ecgBuffer.length = bufferCols;
      plethBuffer.length = bufferCols;
      respBuffer.length = bufferCols;
      ecgBuffer.fill(0);
      plethBuffer.fill(0);
      respBuffer.fill(0);
      writeX = 0;
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const drawGrid = (w: number, h: number) => {
      ctx.fillStyle = '#05080D';
      ctx.fillRect(0, 0, w, h);

      // Subtle millimeter calibration grid
      ctx.strokeStyle = 'rgba(30, 41, 59, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const step = 28;
      for (let x = 0; x <= w; x += step) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, h);
      }
      for (let y = 0; y <= h; y += step) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(w, y + 0.5);
      }
      ctx.stroke();

      // Horizontal channel dividers
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.55)';
      ctx.beginPath();
      ctx.moveTo(0, h * 0.40);
      ctx.lineTo(w, h * 0.40);
      ctx.moveTo(0, h * 0.72);
      ctx.lineTo(w, h * 0.72);
      ctx.stroke();
    };

    const drawTrace = (
      buf: number[],
      w: number,
      baselineY: number,
      ampPx: number,
      color: string,
      gapPx: number
    ) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.1;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.shadowColor = color;
      ctx.shadowBlur = 6;

      let drawing = false;
      ctx.beginPath();
      for (let x = 0; x < bufferCols; x++) {
        const distAhead = (x - writeX + bufferCols) % bufferCols;
        if (distAhead > 0 && distAhead < gapPx) {
          drawing = false;
          continue;
        }
        const px = (x / bufferCols) * w;
        const py = baselineY - buf[x] * ampPx;
        if (!drawing) {
          ctx.moveTo(px, py);
          drawing = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Crisp leading phosphor dot
      const headX = (writeX / bufferCols) * w;
      const headY = baselineY - (buf[writeX % bufferCols] || 0) * ampPx;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(headX, headY, 2.8, 0, Math.PI * 2);
      ctx.fill();
    };

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      simTime += dt;

      const v = vitalsRef.current;
      const effectiveBpm =
        v.rhythm === 'asystole' ? 0 : v.rhythm === 'vfib' ? 210 : Math.max(30, v.hr);

      const prevPhase = ecgPhase;
      if (effectiveBpm > 0) {
        ecgPhase = (ecgPhase + dt * (effectiveBpm / 60)) % 1;
        // Fire realistic ECG beep synced cleanly to R-wave peak (~0.31)
        if (
          phaseRef.current === 'running' &&
          prevPhase < 0.31 &&
          ecgPhase >= 0.31 &&
          now - lastBeatAtRef.current > 180
        ) {
          lastBeatAtRef.current = now;
          playQrsBeep(v.spo2, v.rhythm);
        }
      }

      const colsAdvance = Math.max(1, Math.round((dt / SWEEP_SECONDS) * bufferCols));
      for (let i = 0; i < colsAdvance; i++) {
        const subPhase = ecgPhase - ((colsAdvance - 1 - i) / bufferCols) * 0.6;
        const idx = (writeX + i) % bufferCols;
        ecgBuffer[idx] = sampleEcgWave(subPhase, v.rhythm, simTime - (colsAdvance - i) * 0.002);
        plethBuffer[idx] = samplePlethWave(subPhase, v, simTime);
        respBuffer[idx] = sampleRespWave(simTime, v);
      }
      writeX = (writeX + colsAdvance) % bufferCols;

      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(240, Math.floor(rect.height));

      drawGrid(w, h);

      // Channel labels (subtle monospace calibration legends)
      ctx.font = '600 11px "IBM Plex Mono", ui-monospace, monospace';
      ctx.fillStyle = v.rhythm === 'vfib' || v.rhythm === 'asystole' ? '#F43F5E' : '#10B981';
      ctx.fillText(
        `LEAD II  ·  ${
          v.rhythm === 'vfib'
            ? 'VENTRICULAR FIBRILLATION'
            : v.rhythm === 'asystole'
              ? 'ASYSTOLE'
              : v.rhythm === 'stemi'
                ? 'ST-ELEVATION MI'
                : v.rhythm === 'tachy'
                  ? 'SINUS TACHYCARDIA'
                  : 'NORMAL SINUS'
        }`,
        14,
        20
      );
      ctx.fillStyle = '#06B6D4';
      ctx.fillText('PLETH  ·  SpO2', 14, h * 0.40 + 18);
      ctx.fillStyle = '#F59E0B';
      ctx.fillText('CAPNO  ·  EtCO2 (mmHg)', 14, h * 0.72 + 18);

      const ecgColor =
        v.rhythm === 'vfib' || v.rhythm === 'asystole'
          ? '#F43F5E'
          : v.rhythm === 'stemi'
            ? '#FBBF24'
            : '#10B981';
      drawTrace(ecgBuffer, w, h * 0.25, h * 0.14, ecgColor, 26);
      drawTrace(plethBuffer, w, h * 0.60, h * 0.11, '#06B6D4', 26);
      drawTrace(respBuffer, w, h * 0.89, h * 0.10, '#F59E0B', 26);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [playQrsBeep]);

  const isCriticalRhythm = vitals.rhythm === 'vfib' || vitals.rhythm === 'asystole';
  const rhythmStatusLabel =
    vitals.rhythm === 'asystole'
      ? 'Asystole'
      : vitals.rhythm === 'vfib'
        ? 'V-Fib Arrest'
        : vitals.rhythm === 'stemi'
          ? 'Acute STEMI'
          : vitals.rhythm === 'tachy'
            ? 'Tachycardia'
            : 'Sinus Rhythm';

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-[#05080D] text-slate-100 relative">
      {shockFlash && (
        <div
          className="pointer-events-none fixed inset-0 z-50 bg-amber-100/55 transition-opacity duration-200"
          aria-hidden="true"
        />
      )}

      {/* Top Telemetry Bar */}
      <div className="border-b border-slate-800 bg-[#0A0F18] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <h1 className="text-base sm:text-lg font-bold tracking-tight text-white font-display whitespace-nowrap">
            Code Blue ICU Simulator
          </h1>
          <span className="text-slate-600 hidden sm:inline" aria-hidden="true">·</span>
          <span className="text-xs font-mono text-slate-400 truncate">
            {scenario.patientLine}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-[#111827] border border-slate-700 rounded-lg transition-colors whitespace-nowrap"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5 text-slate-400" />}
            <span>{soundEnabled ? 'Audio On' : 'Muted'}</span>
          </button>

          <div
            className={`px-3.5 py-1.5 rounded-lg border font-mono tabular-nums text-sm font-bold whitespace-nowrap ${
              timeLeft <= 20 && phase === 'running'
                ? 'bg-rose-950/70 border-rose-500 text-rose-300'
                : 'bg-[#111827] border-slate-700 text-white'
            }`}
          >
            {formatClock(timeLeft)}
          </div>
        </div>
      </div>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Scenario Segmented Selector */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#0C121B] border border-slate-800 rounded-xl w-fit max-w-full">
          {SCENARIOS.map((s) => {
            const active = s.id === selectedScenarioId;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => handleSelectScenario(s.id)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-800 text-white border border-slate-600'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                {s.shortTitle}
              </button>
            );
          })}
        </div>

        {/* Main Asymmetric Split Console */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left / Primary Monitor Canvas (8 cols) */}
          <div className="lg:col-span-8 flex flex-col gap-4 min-w-0">
            <div className="rounded-xl border border-slate-800 bg-[#05080D] overflow-hidden flex flex-col">
              {/* Waveform Canvas */}
              <div className="relative h-[320px] sm:h-[360px] w-full">
                <canvas
                  ref={canvasRef}
                  className="block w-full h-full"
                  aria-label="Live ICU ECG, SpO2 plethysmograph, and capnography waveforms"
                />

                {phase === 'ready' && (
                  <div className="absolute inset-0 bg-[#05080D]/80 flex flex-col items-center justify-center p-6 text-center space-y-4">
                    <div className="space-y-1.5 max-w-lg">
                      <div className="text-xs font-mono text-amber-400">
                        {scenario.acuity} · 90-second live emergency
                      </div>
                      <h2 className="text-xl sm:text-2xl font-bold text-white font-display">
                        {scenario.title}
                      </h2>
                      <p className="text-sm text-slate-300 leading-relaxed">
                        {scenario.presentingComplaint}
                      </p>
                      <p className="text-xs font-mono text-slate-400 pt-1">
                        {scenario.keyLabLine}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleStartCode}
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-bold transition-colors"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      Start Simulation
                    </button>
                  </div>
                )}

                {phase === 'complete' && outcome && (
                  <div className="absolute inset-0 bg-[#05080D]/92 flex flex-col items-center justify-center p-5 sm:p-7 overflow-y-auto">
                    <div className="w-full max-w-xl space-y-4">
                      <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-3">
                        <div className="space-y-1">
                          <div
                            className={`text-xs font-mono font-semibold flex items-center gap-1.5 ${
                              outcome.status === 'stabilized'
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {outcome.status === 'stabilized' ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : (
                              <XCircle className="w-4 h-4" />
                            )}
                            {outcome.status === 'stabilized'
                              ? 'Patient Stabilized · ROSC Achieved'
                              : 'Code Unsuccessful · Refractory Arrest'}
                          </div>
                          <h2 className="text-xl font-bold text-white font-display">
                            Post-Code Debrief: {scenario.title}
                          </h2>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <div className="text-3xl font-bold text-white">{outcome.score}</div>
                          <div className="text-[11px] text-slate-400">Score / 100</div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-3 text-center font-mono tabular-nums">
                        <div className="rounded-lg bg-[#0C121B] border border-slate-800 p-2.5">
                          <div className="text-lg font-bold text-white">
                            {formatClock(outcome.elapsedSec)}
                          </div>
                          <div className="text-[11px] text-slate-400">Code Duration</div>
                        </div>
                        <div className="rounded-lg bg-[#0C121B] border border-slate-800 p-2.5">
                          <div className="text-lg font-bold text-cyan-400">
                            {outcome.firstCriticalSec !== null
                              ? `${outcome.firstCriticalSec}s`
                              : 'None'}
                          </div>
                          <div className="text-[11px] text-slate-400">1st Key Action</div>
                        </div>
                        <div className="rounded-lg bg-[#0C121B] border border-slate-800 p-2.5">
                          <div className="text-lg font-bold text-emerald-400">
                            {outcome.completedRequired.length}/{scenario.requiredOrder.length}
                          </div>
                          <div className="text-[11px] text-slate-400">Protocol Steps</div>
                        </div>
                      </div>

                      <div className="rounded-lg bg-[#0C121B] border border-slate-800 p-3.5 text-xs space-y-2">
                        <div className="font-semibold text-slate-200">
                          High-Yield ACLS / MBBS Pearl
                        </div>
                        <p className="text-slate-300 leading-relaxed">{scenario.pearl}</p>
                        {outcome.missedRequired.length > 0 && (
                          <div className="text-amber-300 font-mono pt-1">
                            Missed:{' '}
                            {outcome.missedRequired
                              .map((id) => INTERVENTIONS.find((i) => i.id === id)?.label ?? id)
                              .join(' · ')}
                          </div>
                        )}
                        {outcome.contraindicatedUsed.length > 0 && (
                          <div className="text-rose-400 font-mono">
                            Contraindicated:{' '}
                            {outcome.contraindicatedUsed
                              .map((id) => INTERVENTIONS.find((i) => i.id === id)?.label ?? id)
                              .join(' · ')}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={handleStartCode}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Retry Scenario
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const idx = SCENARIOS.findIndex((s) => s.id === selectedScenarioId);
                            const next = SCENARIOS[(idx + 1) % SCENARIOS.length];
                            handleSelectScenario(next.id);
                          }}
                          className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold transition-colors"
                        >
                          Next Emergency Case
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Quiet Clinical Lab Bar under waveform */}
              <div className="border-t border-slate-800 bg-[#0A0F18] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono text-slate-400">{scenario.keyLabLine}</span>
                <span
                  className={`font-mono font-semibold ${
                    isCriticalRhythm ? 'text-rose-400' : vitals.rhythm === 'stemi' ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                >
                  {isCriticalRhythm ? '✖ ' : vitals.rhythm === 'stemi' ? '▲ ' : '● '}
                  {rhythmStatusLabel}
                </span>
              </div>
            </div>

            {/* Rapid Bedside Intervention Controls (Crash Cart) */}
            <div className="rounded-xl border border-slate-800 bg-[#0C121B] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-white">Rapid Interventions</h2>
                <span className="text-xs text-slate-400 font-mono">
                  {phase === 'running' ? 'Tap to administer immediately' : 'Start simulation to unlock crash cart'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                {INTERVENTIONS.map((item) => {
                  const Icon = item.icon;
                  const usedCount = usedActions.filter((id) => id === item.id).length;
                  const isShockKey = item.id === 'defibrillate';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={phase !== 'running'}
                      onClick={() => handleIntervention(item.id)}
                      className={`text-left p-3 rounded-lg border transition-colors flex flex-col justify-between gap-2 min-h-[78px] ${
                        phase !== 'running'
                          ? 'bg-[#090E16] border-slate-800/80 text-slate-600 cursor-not-allowed'
                          : isShockKey
                            ? 'bg-amber-950/35 border-amber-500/60 hover:bg-amber-900/45 text-amber-100'
                            : 'bg-[#111827] border-slate-700 hover:border-cyan-500/70 hover:bg-slate-800/90 text-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            phase !== 'running'
                              ? 'text-slate-600'
                              : isShockKey
                                ? 'text-amber-400'
                                : 'text-cyan-400'
                          }`}
                        />
                        {usedCount > 0 && (
                          <span className="text-[11px] font-mono text-emerald-400 tabular-nums">
                            ×{usedCount}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{item.label}</div>
                        <div className="text-[11px] text-slate-400 truncate">{item.dose}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Rail: Numeric Vitals + Live Code Log (4 cols) */}
          <div className="lg:col-span-4 flex flex-col gap-4 min-w-0">
            <div className="rounded-xl border border-slate-800 bg-[#0C121B] p-4 grid grid-cols-2 gap-3 font-mono tabular-nums">
              <div className="p-3 rounded-lg bg-[#05080D] border border-slate-800">
                <div className="text-[11px] text-emerald-400/90 tracking-wide">HR · BPM</div>
                <div
                  className={`text-3xl font-bold mt-1 ${
                    isCriticalRhythm ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {Math.round(vitals.hr)}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#05080D] border border-slate-800">
                <div className="text-[11px] text-cyan-400/90 tracking-wide">SpO2 · %</div>
                <div
                  className={`text-3xl font-bold mt-1 ${
                    vitals.spo2 < 88 ? 'text-rose-400' : 'text-cyan-400'
                  }`}
                >
                  {Math.round(vitals.spo2)}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#05080D] border border-slate-800">
                <div className="text-[11px] text-slate-300 tracking-wide">NIBP · mmHg</div>
                <div
                  className={`text-2xl font-bold mt-1.5 ${
                    vitals.sbp < 90 ? 'text-rose-400' : 'text-white'
                  }`}
                >
                  {Math.round(vitals.sbp)}/{Math.round(vitals.dbp)}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#05080D] border border-slate-800">
                <div className="text-[11px] text-amber-400/90 tracking-wide">RR · /min</div>
                <div className="text-3xl font-bold text-amber-400 mt-1">
                  {Math.round(vitals.rr)}
                </div>
              </div>
            </div>

            {/* Live Clinical Action Log */}
            <div className="flex-1 rounded-xl border border-slate-800 bg-[#0C121B] p-4 flex flex-col min-h-[240px]">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
                <h2 className="text-sm font-semibold text-white">Event Log</h2>
                {phase === 'running' && (
                  <button
                    type="button"
                    onClick={handleStartCode}
                    className="text-[11px] font-mono text-slate-400 hover:text-white"
                  >
                    Restart
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto pt-3 space-y-2.5 max-h-[300px]">
                {eventLog.length === 0 ? (
                  <div className="text-xs text-slate-500 py-8 text-center">
                    Press Start Simulation to begin live telemetry and event logging.
                  </div>
                ) : (
                  eventLog.map((entry) => (
                    <div
                      key={entry.id}
                      className="text-xs border-b border-slate-800/70 pb-2 last:border-b-0 space-y-0.5"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span
                          className={`font-semibold ${
                            entry.tone === 'good'
                              ? 'text-emerald-400'
                              : entry.tone === 'bad'
                                ? 'text-rose-400'
                                : entry.tone === 'warn'
                                  ? 'text-amber-300'
                                  : 'text-slate-200'
                          }`}
                        >
                          {entry.tone === 'bad' && <AlertTriangle className="inline w-3 h-3 mr-1 -mt-0.5" />}
                          {entry.label}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                          T+{formatClock(entry.elapsedSec)}
                        </span>
                      </div>
                      <p className="text-slate-400 leading-snug">{entry.detail}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
