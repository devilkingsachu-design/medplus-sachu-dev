import React, { useMemo, useState } from 'react';
import { X, CheckCircle2 } from 'lucide-react';
import { MBBS_CURRICULUM } from '../data/curriculumData';
import { MCQItem } from '../types/medical';
import { recordQuizResult } from '../utils/mobileCache';

interface GlobalQuizModalProps {
  onClose: () => void;
  onOpenTopic: (topicId: string) => void;
}

interface EnrichedMCQ {
  mcq: MCQItem;
  phaseLabel: string;
  subjectTitle: string;
  topicId: string;
  topicTitle: string;
}

export const GlobalQuizModal: React.FC<GlobalQuizModalProps> = ({ onClose, onOpenTopic }) => {
  const pool = useMemo(() => {
    const items: EnrichedMCQ[] = [];
    for (const ph of MBBS_CURRICULUM) {
      for (const su of ph.subjects) {
        for (const sy of su.systems) {
          for (const ch of sy.chapters) {
            for (const tp of ch.topics) {
              for (const mcq of tp.mcqs) {
                items.push({
                  mcq,
                  phaseLabel: ph.shortLabel,
                  subjectTitle: su.title,
                  topicId: tp.id,
                  topicTitle: tp.title,
                });
              }
            }
          }
        }
      }
    }
    return items.sort(() => Math.random() - 0.5).slice(0, 8);
  }, []);

  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const current = pool[index];
  if (!current && !finished) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90dvh] overflow-y-auto shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-xs font-mono text-teal-700">
              All-MBBS Integrated Sprint · {finished ? 'Completed' : `Question ${index + 1} of ${pool.length}`}
            </p>
            <h2 className="text-base font-bold text-slate-900">Clinical & Preclinical MCQ Challenge</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
            aria-label="Close quiz"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {finished ? (
          <div className="p-6 text-center space-y-4">
            <CheckCircle2 className="w-10 h-10 text-teal-700 mx-auto" />
            <h3 className="text-2xl font-bold text-slate-900 font-mono tabular-nums">
              {score} / {pool.length} Correct
            </h3>
            <p className="text-sm text-slate-600">
              Your performance has been recorded to your local study statistics.
            </p>
            <button
              onClick={onClose}
              className="px-5 py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-lg"
            >
              Return to Workspace
            </button>
          </div>
        ) : (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 font-mono">
              <span>
                {current.phaseLabel} · {current.subjectTitle}
              </span>
              <span>Level: {current.mcq.difficulty}</span>
            </div>

            <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed">
              {current.mcq.stem}
            </p>

            <div className="space-y-2">
              {current.mcq.options.map((opt, idx) => {
                const isSelected = picked === idx;
                const isCorrect = idx === current.mcq.correctIndex;
                let cls = 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50';
                if (picked !== null) {
                  if (isCorrect) cls = 'bg-emerald-50 border-emerald-500 text-emerald-950 font-medium';
                  else if (isSelected) cls = 'bg-rose-50 border-rose-500 text-rose-950';
                }
                return (
                  <button
                    key={idx}
                    disabled={picked !== null}
                    onClick={() => {
                      setPicked(idx);
                      const ok = idx === current.mcq.correctIndex;
                      if (ok) setScore((s) => s + 1);
                      recordQuizResult(ok);
                    }}
                    className={`w-full text-left px-4 py-2.5 text-sm rounded-xl border transition-colors ${cls}`}
                  >
                    <span className="font-mono text-xs mr-2">{String.fromCharCode(65 + idx)}.</span>
                    {opt}
                  </button>
                );
              })}
            </div>

            {picked !== null && (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 space-y-2">
                <p>
                  <strong>Explanation:</strong> {current.mcq.explanation}
                </p>
                <button
                  onClick={() => {
                    onOpenTopic(current.topicId);
                    onClose();
                  }}
                  className="text-teal-700 font-semibold hover:underline"
                >
                  Review Topic: {current.topicTitle} →
                </button>
              </div>
            )}

            <div className="pt-2 flex items-center justify-between border-t border-slate-100">
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                Score: {score}
              </span>
              {picked !== null && (
                <button
                  onClick={() => {
                    if (index + 1 < pool.length) {
                      setIndex((i) => i + 1);
                      setPicked(null);
                    } else {
                      setFinished(true);
                    }
                  }}
                  className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg"
                >
                  {index + 1 < pool.length ? 'Next Question' : 'View Summary'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
