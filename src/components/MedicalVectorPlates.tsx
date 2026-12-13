import React, { useMemo, useState } from 'react';

interface MedicalVectorPlateProps {
  renderType: 'ecg' | 'physiology' | 'radiology-vector' | 'histology-vector' | 'illustration-vector';
  variant?: string;
}

export const MedicalVectorPlate: React.FC<MedicalVectorPlateProps> = ({ renderType, variant }) => {
  // Interactive ECG mode toggle
  const [ecgMode, setEcgMode] = useState<'stemi' | 'normal'>('stemi');
  // Interactive OxyHb Bohr Effect controls
  const [bloodPh, setBloodPh] = useState<number>(7.4);
  const [tempC, setTempC] = useState<number>(37.0);
  // Interactive PV Loop controls
  const [preloadEdv, setPreloadEdv] = useState<number>(120);
  const [afterloadP, setAfterloadP] = useState<number>(120);

  // Hill equation for Oxyhemoglobin Dissociation Curve
  const oxyCurveData = useMemo(() => {
    const p50Shift = 26.8 * Math.pow(10, 0.48 * (7.4 - bloodPh)) * Math.pow(1.045, tempC - 37.0);
    const n = 2.7;
    const pts: string[] = [];
    const baselinePts: string[] = [];
    for (let po2 = 0; po2 <= 100; po2 += 2) {
      const sat = (Math.pow(po2, n) / (Math.pow(po2, n) + Math.pow(p50Shift, n))) * 100;
      const baseSat = (Math.pow(po2, n) / (Math.pow(po2, n) + Math.pow(26.8, n))) * 100;
      const x = 52 + (po2 / 100) * 280;
      const y = 210 - (sat / 100) * 168;
      const yb = 210 - (baseSat / 100) * 168;
      pts.push(`${po2 === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
      baselinePts.push(`${po2 === 0 ? 'M' : 'L'}${x.toFixed(1)},${yb.toFixed(1)}`);
    }
    return { path: pts.join(' '), baselinePath: baselinePts.join(' '), p50: p50Shift };
  }, [bloodPh, tempC]);

  // PV Loop metrics
  const pvMetrics = useMemo(() => {
    const esv = Math.max(32, Math.min(88, Math.round(45 + (afterloadP - 110) * 0.35)));
    const sv = Math.max(25, preloadEdv - esv);
    const ef = Math.round((sv / preloadEdv) * 100);
    const xEdv = 62 + ((preloadEdv - 30) / 140) * 260;
    const xEsv = 62 + ((esv - 30) / 140) * 260;
    const yPeak = 205 - (afterloadP / 180) * 155;
    const yEdp = 192 - ((preloadEdv - 90) / 100) * 14;
    return { esv, sv, ef, xEdv, xEsv, yPeak, yEdp };
  }, [preloadEdv, afterloadP]);

  if (renderType === 'ecg') {
    const isStemi = ecgMode === 'stemi';
    const buildBeat = (x0: number, stLift: number, reciprocalDrop: number) => {
      const base = 0;
      const st = isStemi ? stLift : 0;
      const rec = isStemi ? reciprocalDrop : 0;
      return `M${x0},${base} l8,0 q4,-7 8,0 l8,0 l3,3 l4,-26 l4,31 l4,-8 ${
        st !== 0
          ? `q8,${-st} 20,${-st * 0.85} q10,${st * 0.4} 18,${st * 0.85}`
          : `l10,${rec} q10,-12 20,${-rec}`
      } l14,0`;
    };

    const leads = [
      { name: 'I', row: 0, col: 0, lift: 0, rec: 0 },
      { name: 'aVR', row: 0, col: 1, lift: 0, rec: 0 },
      { name: 'V1', row: 0, col: 2, lift: 12, rec: 0 },
      { name: 'V4', row: 0, col: 3, lift: 18, rec: 0 },
      { name: 'II', row: 1, col: 0, lift: 0, rec: 4 },
      { name: 'aVL', row: 1, col: 1, lift: 6, rec: 0 },
      { name: 'V2', row: 1, col: 2, lift: 19, rec: 0 },
      { name: 'V5', row: 1, col: 3, lift: 7, rec: 0 },
      { name: 'III', row: 2, col: 0, lift: 0, rec: 7 },
      { name: 'aVF', row: 2, col: 1, lift: 0, rec: 6 },
      { name: 'V3', row: 2, col: 2, lift: 21, rec: 0 },
      { name: 'V6', row: 2, col: 3, lift: 3, rec: 0 },
    ];

    return (
      <div className="w-full h-full bg-[#fff5f5] flex flex-col">
        <div className="px-3 py-2 bg-slate-900 text-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-mono">
            <span>25 mm/s · 10 mm/mV</span>
            <span className="text-slate-500">·</span>
            <span className={isStemi ? 'text-rose-400 font-semibold' : 'text-emerald-400 font-semibold'}>
              {isStemi ? 'Anterior STEMI (LAD) · HR 92 bpm' : 'Normal Sinus Rhythm · HR 72 bpm'}
            </span>
          </div>
          <div className="flex items-center gap-1 bg-slate-800 p-0.5 rounded-md">
            <button
              onClick={() => setEcgMode('stemi')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                isStemi ? 'bg-rose-600 text-white' : 'text-slate-300'
              }`}
            >
              Acute Anterior STEMI
            </button>
            <button
              onClick={() => setEcgMode('normal')}
              className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                !isStemi ? 'bg-emerald-600 text-white' : 'text-slate-300'
              }`}
            >
              Normal Sinus
            </button>
          </div>
        </div>
        <svg viewBox="0 0 640 360" className="w-full flex-1">
          <defs>
            <pattern id="ecgSmall" width="8" height="8" patternUnits="userSpaceOnUse">
              <path d="M 8 0 L 0 0 0 8" fill="none" stroke="#fecaca" strokeWidth="0.6" />
            </pattern>
            <pattern id="ecgBig" width="40" height="40" patternUnits="userSpaceOnUse">
              <rect width="40" height="40" fill="url(#ecgSmall)" />
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#f87171" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="640" height="360" fill="url(#ecgBig)" />

          {leads.map((ld) => {
            const tx = 16 + ld.col * 156;
            const ty = 58 + ld.row * 86;
            return (
              <g key={ld.name} transform={`translate(${tx}, ${ty})`}>
                <text x="0" y="-22" fill="#1e293b" fontSize="11" fontWeight="700" fontFamily="IBM Plex Mono">
                  {ld.name}
                </text>
                <path
                  d={`${buildBeat(0, ld.lift, ld.rec)} ${buildBeat(76, ld.lift, ld.rec)}`}
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="1.65"
                  strokeLinejoin="round"
                />
              </g>
            );
          })}

          {/* Lead II Rhythm Strip */}
          <g transform="translate(16, 320)">
            <text x="0" y="-22" fill="#1e293b" fontSize="11" fontWeight="700" fontFamily="IBM Plex Mono">
              II (Rhythm Strip)
            </text>
            <path
              d={[0, 86, 172, 258, 344, 430, 516].map((x) => buildBeat(x, 0, 4)).join(' ')}
              fill="none"
              stroke="#0f172a"
              strokeWidth="1.65"
            />
          </g>
        </svg>
      </div>
    );
  }

  if (renderType === 'physiology' && variant === 'oxyhb') {
    return (
      <div className="w-full h-full bg-slate-950 text-slate-100 flex flex-col">
        <div className="px-3.5 py-2 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="font-mono">
            <span className="text-slate-400">Live P50: </span>
            <span className="text-cyan-400 font-semibold">{oxyCurveData.p50.toFixed(1)} mmHg</span>
            <span className="text-slate-500 mx-2">·</span>
            <span className={oxyCurveData.p50 > 27.5 ? 'text-amber-400' : oxyCurveData.p50 < 26 ? 'text-sky-400' : 'text-emerald-400'}>
              {oxyCurveData.p50 > 27.5 ? 'Right Shift (↑ Unloading)' : oxyCurveData.p50 < 26 ? 'Left Shift (↑ Affinity)' : 'Baseline (pH 7.40)'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-[11px] font-mono">
              <span>pH {bloodPh.toFixed(2)}</span>
              <input
                type="range"
                min={7.0}
                max={7.7}
                step={0.05}
                value={bloodPh}
                onChange={(e) => setBloodPh(parseFloat(e.target.value))}
                className="w-20 accent-cyan-400"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[11px] font-mono">
              <span>{tempC.toFixed(1)}°C</span>
              <input
                type="range"
                min={32}
                max={41}
                step={0.5}
                value={tempC}
                onChange={(e) => setTempC(parseFloat(e.target.value))}
                className="w-20 accent-amber-400"
              />
            </label>
          </div>
        </div>

        <svg viewBox="0 0 380 250" className="w-full flex-1">
          <g stroke="#1e293b" strokeWidth="1">
            {[42, 84, 126, 168, 210].map((y) => (
              <line key={y} x1="52" y1={y} x2="340" y2={y} />
            ))}
            {[52, 108, 164, 220, 276, 332].map((x) => (
              <line key={x} x1={x} y1="36" x2={x} y2="210" />
            ))}
          </g>
          <line x1="52" y1="210" x2="345" y2="210" stroke="#94a3b8" strokeWidth="1.5" />
          <line x1="52" y1="36" x2="52" y2="210" stroke="#94a3b8" strokeWidth="1.5" />
          {/* Baseline dashed curve */}
          <path d={oxyCurveData.baselinePath} fill="none" stroke="#475569" strokeWidth="1.5" strokeDasharray="4 4" />
          {/* Live curve */}
          <path d={oxyCurveData.path} fill="none" stroke="#06b6d4" strokeWidth="2.8" />
          {/* P50 crosshair */}
          <line
            x1="52"
            y1="126"
            x2={52 + (oxyCurveData.p50 / 100) * 280}
            y2="126"
            stroke="#f59e0b"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <line
            x1={52 + (oxyCurveData.p50 / 100) * 280}
            y1="126"
            x2={52 + (oxyCurveData.p50 / 100) * 280}
            y2="210"
            stroke="#f59e0b"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <circle cx={52 + (oxyCurveData.p50 / 100) * 280} cy="126" r="4.5" fill="#f59e0b" />
          <text x="145" y="238" fill="#94a3b8" fontSize="10" fontFamily="IBM Plex Mono">
            PO2 (mmHg) · 0 to 100
          </text>
          <text x="12" y="130" fill="#94a3b8" fontSize="10" fontFamily="IBM Plex Mono" transform="rotate(-90 12 130)">
            Hb Saturation (%)
          </text>
          <text x="14" y="48" fill="#cbd5e1" fontSize="9" fontFamily="IBM Plex Mono">100%</text>
          <text x="20" y="130" fill="#f59e0b" fontSize="9" fontFamily="IBM Plex Mono">50%</text>
          <text x="320" y="224" fill="#cbd5e1" fontSize="9" fontFamily="IBM Plex Mono">100</text>
        </svg>
      </div>
    );
  }

  if (renderType === 'physiology' && variant === 'pv-loop') {
    return (
      <div className="w-full h-full bg-slate-950 text-slate-100 flex flex-col">
        <div className="px-3.5 py-2 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-mono flex items-center gap-2">
            <span className="text-sky-400 font-semibold">SV: {pvMetrics.sv} mL</span>
            <span className="text-slate-600">·</span>
            <span className="text-emerald-400 font-semibold">EF: {pvMetrics.ef}%</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-[11px] font-mono">
              <span>EDV {preloadEdv}mL</span>
              <input
                type="range"
                min={95}
                max={160}
                step={5}
                value={preloadEdv}
                onChange={(e) => setPreloadEdv(parseInt(e.target.value, 10))}
                className="w-20 accent-sky-400"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[11px] font-mono">
              <span>MAP {afterloadP}mmHg</span>
              <input
                type="range"
                min={80}
                max={165}
                step={5}
                value={afterloadP}
                onChange={(e) => setAfterloadP(parseInt(e.target.value, 10))}
                className="w-20 accent-rose-400"
              />
            </label>
          </div>
        </div>
        <svg viewBox="0 0 380 250" className="w-full flex-1">
          <line x1="58" y1="208" x2="345" y2="208" stroke="#94a3b8" strokeWidth="1.5" />
          <line x1="58" y1="30" x2="58" y2="208" stroke="#94a3b8" strokeWidth="1.5" />
          {/* ESPVR line */}
          <line x1="64" y1="204" x2="230" y2="34" stroke="#64748b" strokeWidth="1.2" strokeDasharray="4 3" />
          {/* PV Loop Polygon */}
          <path
            d={`M${pvMetrics.xEdv},${pvMetrics.yEdp} L${pvMetrics.xEdv},${pvMetrics.yPeak + 14} Q${(pvMetrics.xEdv + pvMetrics.xEsv) / 2},${pvMetrics.yPeak - 16} ${pvMetrics.xEsv},${pvMetrics.yPeak} L${pvMetrics.xEsv},198 Q${(pvMetrics.xEdv + pvMetrics.xEsv) / 2},204 ${pvMetrics.xEdv},${pvMetrics.yEdp} Z`}
            fill="rgba(14, 165, 233, 0.22)"
            stroke="#38bdf8"
            strokeWidth="2.5"
          />
          <circle cx={pvMetrics.xEdv} cy={pvMetrics.yEdp} r="4" fill="#10b981" />
          <circle cx={pvMetrics.xEsv} cy={pvMetrics.yPeak} r="4" fill="#f43f5e" />
          <text x={pvMetrics.xEdv + 6} y={pvMetrics.yEdp - 4} fill="#10b981" fontSize="9" fontFamily="IBM Plex Mono">
            EDV ({preloadEdv})
          </text>
          <text x={pvMetrics.xEsv - 52} y={pvMetrics.yPeak - 6} fill="#f43f5e" fontSize="9" fontFamily="IBM Plex Mono">
            ESV ({pvMetrics.esv})
          </text>
          <text x="145" y="236" fill="#94a3b8" fontSize="10" fontFamily="IBM Plex Mono">
            LV Volume (mL)
          </text>
          <text x="14" y="135" fill="#94a3b8" fontSize="10" fontFamily="IBM Plex Mono" transform="rotate(-90 14 135)">
            LV Pressure (mmHg)
          </text>
        </svg>
      </div>
    );
  }

  if (renderType === 'histology-vector') {
    return (
      <svg viewBox="0 0 400 300" className="w-full h-full bg-[#fdf2f8]">
        {/* Bowman Capsule */}
        <circle cx="200" cy="150" r="110" fill="#fce7f3" stroke="#9d174d" strokeWidth="5" />
        <circle cx="200" cy="150" r="98" fill="#fff1f2" stroke="#db2777" strokeWidth="1.5" strokeDasharray="3 3" />
        {/* Glomerular Capillary Tuft Lobules */}
        {[
          [175, 130, 34],
          [225, 132, 32],
          [180, 175, 30],
          [222, 172, 31],
          [200, 150, 28],
        ].map(([cx, cy, r], i) => (
          <g key={i}>
            <circle cx={cx} cy={cy} r={r} fill="#f472b6" fillOpacity="0.45" stroke="#be185d" strokeWidth="2" />
            <circle cx={cx - 8} cy={cy - 4} r="4.5" fill="#581c87" />
            <circle cx={cx + 10} cy={cy + 6} r="4.5" fill="#581c87" />
          </g>
        ))}
        {/* Afferent / Efferent Arterioles & JGA */}
        <path d="M40,120 L105,134" stroke="#dc2626" strokeWidth="14" strokeLinecap="round" />
        <path d="M40,175 L108,162" stroke="#2563eb" strokeWidth="10" strokeLinecap="round" />
        {/* Macula Densa & PCT */}
        <rect x="78" y="92" width="38" height="22" rx="8" fill="#c084fc" stroke="#6b21a8" strokeWidth="2" />
        <path d="M306,134 L380,134 M306,166 L380,166" stroke="#db2777" strokeWidth="4" />
        <text x="20" y="284" fill="#831843" fontSize="11" fontFamily="IBM Plex Mono">
          Renal Corpuscle · Vascular Pole (Left) → Urinary Pole / PCT (Right)
        </text>
      </svg>
    );
  }

  if (renderType === 'illustration-vector') {
    return (
      <svg viewBox="0 0 400 300" className="w-full h-full bg-slate-900">
        {/* Female Pelvic Ring & Diameters */}
        <path
          d="M95,70 Q200,32 305,70 Q340,135 288,215 Q245,255 200,248 Q155,255 112,215 Q60,135 95,70 Z"
          fill="#334155"
          stroke="#e2e8f0"
          strokeWidth="6"
        />
        <ellipse cx="200" cy="145" rx="86" ry="72" fill="#0f172a" stroke="#94a3b8" strokeWidth="2" />
        {/* Obstetric Conjugate & Interspinous Lines */}
        <line x1="200" y1="73" x2="200" y2="217" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="5 3" />
        <line x1="114" y1="158" x2="286" y2="158" stroke="#f59e0b" strokeWidth="2.5" />
        <circle cx="114" cy="158" r="5" fill="#f59e0b" />
        <circle cx="286" cy="158" r="5" fill="#f59e0b" />
        <text x="208" y="106" fill="#38bdf8" fontSize="10" fontFamily="IBM Plex Mono">
          Obstetric Conjugate 10.5–11 cm
        </text>
        <text x="128" y="150" fill="#fbbf24" fontSize="10" fontFamily="IBM Plex Mono">
          Interspinous 10.5 cm (Station 0)
        </text>
      </svg>
    );
  }

  // radiology-vector: Axial Mediastinal CT
  return (
    <svg viewBox="0 0 400 300" className="w-full h-full bg-black">
      <ellipse cx="200" cy="150" rx="145" ry="102" fill="#111827" stroke="#e2e8f0" strokeWidth="5" />
      <ellipse cx="132" cy="146" rx="58" ry="72" fill="#020617" stroke="#334155" strokeWidth="1.5" />
      <ellipse cx="268" cy="146" rx="58" ry="72" fill="#020617" stroke="#334155" strokeWidth="1.5" />
      {/* Contrast Vessels at T4/T5 */}
      <circle cx="208" cy="116" r="18" fill="#e2e8f0" stroke="#ffffff" strokeWidth="2" />
      <circle cx="170" cy="128" r="13" fill="#cbd5e1" />
      <path d="M192,148 L226,144 L256,128" stroke="#cbd5e1" strokeWidth="12" strokeLinecap="round" fill="none" />
      <circle cx="212" cy="190" r="14" fill="#e2e8f0" />
      <rect x="180" y="210" width="40" height="28" rx="6" fill="#f8fafc" />
      <text x="16" y="24" fill="#94a3b8" fontSize="10" fontFamily="IBM Plex Mono">
        Axial CECT Thorax · Mediastinal Window (T4–T5 Carina Level)
      </text>
    </svg>
  );
};
