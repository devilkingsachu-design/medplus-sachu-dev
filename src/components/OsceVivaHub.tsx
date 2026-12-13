import React, { useEffect, useState } from 'react';
import { Box, CheckSquare, Clock, Image as ImageIcon, Play, RotateCcw, Square } from 'lucide-react';
import { OSCE_STATIONS } from '../data/curriculumData';

interface OsceVivaHubProps {
  onOpen3DStructure: (structureId: string) => void;
  onOpenImage: (imageId: string) => void;
}

export const OsceVivaHub: React.FC<OsceVivaHubProps> = ({ onOpen3DStructure, onOpenImage }) => {
  const [selectedId, setSelectedId] = useState(OSCE_STATIONS[0].id);
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [secondsLeft, setSecondsLeft] = useState(OSCE_STATIONS[0].durationMinutes * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [vivaRevealed, setVivaRevealed] = useState<Record<string, boolean>>({});

  const station = OSCE_STATIONS.find((s) => s.id === selectedId) ?? OSCE_STATIONS[0];

  useEffect(() => {
    setSecondsLeft(station.durationMinutes * 60);
    setTimerRunning(false);
  }, [station.id, station.durationMinutes]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const totalMarks = station.checklist.reduce((acc, item) => acc + item.marks, 0);
  const earnedMarks = station.checklist.reduce(
    (acc, item, idx) => acc + (checkedSteps[`${station.id}-${idx}`] ? item.marks : 0),
    0
  );

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-mono text-teal-700">Clinical Rotations · Practicals · CRMI Internship</p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mt-1">
          OSCE Stations & Bedside Viva Simulator
        </h1>
        <p className="text-sm text-slate-600 mt-1 max-w-3xl">
          Practice timed Objective Structured Clinical Examination stations with standardized NMC competency checklists, examiner viva prompts, and linked 3D & diagnostic visual references.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Station Selector */}
        <div className="lg:col-span-4 space-y-2.5">
          {OSCE_STATIONS.map((st) => {
            const active = st.id === station.id;
            return (
              <button
                key={st.id}
                onClick={() => setSelectedId(st.id)}
                className={`w-full text-left p-4 rounded-xl border transition-colors ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-900 border-slate-200 hover:border-slate-300'
                }`}
              >
                <p className={`text-[11px] font-mono ${active ? 'text-sky-300' : 'text-teal-700'}`}>
                  {st.department} · {st.durationMinutes} min
                </p>
                <h3 className="text-sm font-bold mt-1">{st.title}</h3>
                <p className={`text-xs mt-1 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                  {st.phase} · {st.checklist.length} checklist items
                </p>
              </button>
            );
          })}
        </div>

        {/* Active Station Workspace */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="space-y-1 max-w-xl">
              <p className="text-xs font-mono text-teal-700">{station.department}</p>
              <h2 className="text-xl font-bold text-slate-900">{station.title}</h2>
            </div>

            {/* Station Countdown Timer & Score */}
            <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
              <Clock className="w-4 h-4 text-slate-600" />
              <span className="text-lg font-mono font-bold tabular-nums text-slate-900">
                {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
              </span>
              <button
                onClick={() => setTimerRunning((r) => !r)}
                className="px-2.5 py-1 bg-slate-900 text-white text-xs font-medium rounded-lg flex items-center gap-1"
              >
                <Play className="w-3 h-3" />
                {timerRunning ? 'Pause' : 'Start'}
              </button>
              <button
                onClick={() => {
                  setTimerRunning(false);
                  setSecondsLeft(station.durationMinutes * 60);
                }}
                className="p-1.5 text-slate-500 hover:text-slate-900"
                title="Reset timer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Scenario & Candidate Stem */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <p className="text-xs font-mono text-slate-500">Clinical Vignette</p>
              <p className="text-sm text-slate-800 leading-relaxed">{station.clinicalScenario}</p>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
              <p className="text-xs font-mono text-teal-700">Candidate Instructions</p>
              <p className="text-sm text-slate-800 leading-relaxed">{station.candidateInstructions}</p>
            </div>
          </div>

          {/* Interactive Examiner Checklist */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Standardized Examiner Checklist</h3>
              <span className="text-xs font-mono font-semibold text-teal-800 tabular-nums">
                Score: {earnedMarks} / {totalMarks} marks
              </span>
            </div>
            <div className="space-y-2">
              {station.checklist.map((item, idx) => {
                const key = `${station.id}-${idx}`;
                const checked = !!checkedSteps[key];
                return (
                  <button
                    key={key}
                    onClick={() => setCheckedSteps((p) => ({ ...p, [key]: !p[key] }))}
                    className={`w-full text-left p-3 rounded-lg border flex items-start gap-3 transition-colors ${
                      checked
                        ? 'bg-teal-50 border-teal-500 text-slate-900'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <div className="flex-1 text-xs leading-relaxed">{item.step}</div>
                    <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
                      {item.marks}m {item.critical ? '· Critical' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Examiner Viva */}
          <div className="space-y-2.5 border-t border-slate-100 pt-4">
            <h3 className="text-sm font-bold text-slate-900">Station Examiner Viva</h3>
            {station.examinerViva.map((v, i) => {
              const key = `${station.id}-v-${i}`;
              const open = !!vivaRevealed[key];
              return (
                <div key={key} className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                  <p className="text-xs font-semibold text-slate-900">{v.question}</p>
                  {open ? (
                    <div className="text-xs text-slate-700 space-y-1">
                      <p>
                        <strong>Model Answer:</strong> {v.expectedAnswer}
                      </p>
                      <p className="text-teal-800">
                        <strong>Examiner Tip:</strong> {v.examinerTip}
                      </p>
                    </div>
                  ) : (
                    <button
                      onClick={() => setVivaRevealed((p) => ({ ...p, [key]: true }))}
                      className="px-3 py-1 bg-slate-900 text-white text-xs rounded-md"
                    >
                      Reveal Answer
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Cross-Links */}
          <div className="flex flex-wrap gap-2.5 pt-2">
            {station.linkedStructureId && (
              <button
                onClick={() => onOpen3DStructure(station.linkedStructureId!)}
                className="px-3.5 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
              >
                <Box className="w-3.5 h-3.5 text-sky-400" />
                Inspect Surface & Deep Anatomy in 3D
              </button>
            )}
            {station.linkedImageId && (
              <button
                onClick={() => onOpenImage(station.linkedImageId!)}
                className="px-3.5 py-2 bg-white border border-slate-200 hover:border-slate-300 text-slate-800 text-xs font-semibold rounded-lg flex items-center gap-1.5"
              >
                <ImageIcon className="w-3.5 h-3.5 text-teal-700" />
                Open Diagnostic Plate
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
