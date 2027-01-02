import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  LogIn,
  Pause,
  Play,
  RotateCcw,
  Save,
} from 'lucide-react';
import {
  formatDurationHuman,
  formatTimerHMS,
  formatTotalHours,
  getLocalDateKey,
  MBBS_YEARS,
  MbbsYear,
  saveStudySession,
  STUDY_SUBJECTS,
  StudySessionRecord,
  StudySubject,
  UserProfile,
} from '../services/studyFirebaseService';
import { extractStudentFirstName } from '../utils/userNameParser';
import { UpiSupportCard } from './UpiSupportCard';

interface StudyTimerViewProps {
  userProfile: UserProfile | null;
  authLoading: boolean;
  authError: string | null;
  sessions: StudySessionRecord[];
  sessionsLoading: boolean;
  sessionsError: string | null;
  onSignIn: () => Promise<void>;
  onUpdateMbbsYear: (year: MbbsYear) => Promise<void>;
}

interface PersistedTimerState {
  subject: StudySubject;
  isRunning: boolean;
  startedAtMs: number | null;
  accumulatedMs: number;
}

const TIMER_STORAGE_KEY = 'medplus_study_timer_v1';

function loadPersistedTimer(): PersistedTimerState {
  try {
    const raw = localStorage.getItem(TIMER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedTimerState>;
      const validSubject =
        typeof parsed.subject === 'string' &&
        (STUDY_SUBJECTS as readonly string[]).includes(parsed.subject)
          ? (parsed.subject as StudySubject)
          : 'Anatomy';
      return {
        subject: validSubject,
        isRunning: Boolean(parsed.isRunning) && typeof parsed.startedAtMs === 'number',
        startedAtMs: typeof parsed.startedAtMs === 'number' ? parsed.startedAtMs : null,
        accumulatedMs:
          typeof parsed.accumulatedMs === 'number' && parsed.accumulatedMs >= 0
            ? parsed.accumulatedMs
            : 0,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return {
    subject: 'Anatomy',
    isRunning: false,
    startedAtMs: null,
    accumulatedMs: 0,
  };
}

function savePersistedTimer(state: PersistedTimerState): void {
  try {
    localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

function computeElapsedMs(state: PersistedTimerState, nowMs: number = Date.now()): number {
  if (state.isRunning && state.startedAtMs !== null) {
    return state.accumulatedMs + Math.max(0, nowMs - state.startedAtMs);
  }
  return state.accumulatedMs;
}

export function StudyTimerView({
  userProfile,
  authLoading,
  authError,
  sessions,
  sessionsLoading,
  sessionsError,
  onSignIn,
  onUpdateMbbsYear,
}: StudyTimerViewProps) {
  const [timerState, setTimerState] = useState<PersistedTimerState>(() => loadPersistedTimer());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [savingSession, setSavingSession] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [savingYear, setSavingYear] = useState(false);

  // Sync to localStorage whenever timer state updates
  useEffect(() => {
    savePersistedTimer(timerState);
  }, [timerState]);

  // Accurate Date.now() tick + instant recomputation on tab visibility/focus restore
  useEffect(() => {
    if (!timerState.isRunning) return;

    const syncClock = () => setNowMs(Date.now());
    syncClock();
    const intervalId = window.setInterval(syncClock, 250);
    document.addEventListener('visibilitychange', syncClock);
    window.addEventListener('focus', syncClock);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', syncClock);
      window.removeEventListener('focus', syncClock);
    };
  }, [timerState.isRunning]);

  const elapsedMs = computeElapsedMs(timerState, nowMs);
  const elapsedSeconds = Math.floor(elapsedMs / 1000);
  const canSave = elapsedSeconds >= 10 && !savingSession;

  const handleStart = () => {
    setSaveMessage(null);
    const currentNow = Date.now();
    setNowMs(currentNow);
    setTimerState((prev) => {
      if (prev.isRunning) return prev;
      return {
        ...prev,
        isRunning: true,
        startedAtMs: currentNow,
      };
    });
  };

  const handlePause = () => {
    const currentNow = Date.now();
    setNowMs(currentNow);
    setTimerState((prev) => {
      if (!prev.isRunning) return prev;
      const added = prev.startedAtMs !== null ? Math.max(0, currentNow - prev.startedAtMs) : 0;
      return {
        ...prev,
        isRunning: false,
        startedAtMs: null,
        accumulatedMs: prev.accumulatedMs + added,
      };
    });
  };

  const handleReset = () => {
    setSaveMessage(null);
    setTimerState((prev) => ({
      ...prev,
      isRunning: false,
      startedAtMs: null,
      accumulatedMs: 0,
    }));
  };

  const handleSubjectChange = (subject: StudySubject) => {
    setTimerState((prev) => ({ ...prev, subject }));
  };

  const handleSaveSession = async () => {
    const currentNow = Date.now();
    const exactElapsedMs = computeElapsedMs(timerState, currentNow);
    const exactSeconds = Math.floor(exactElapsedMs / 1000);

    if (exactSeconds < 10) {
      setSaveMessage({
        type: 'error',
        text: 'Study for at least 10 seconds before saving a session.',
      });
      return;
    }

    if (!userProfile) {
      setSaveMessage({
        type: 'error',
        text: 'Please sign in with Google above to save this study session to your account.',
      });
      return;
    }

    setSavingSession(true);
    setSaveMessage(null);
    try {
      await saveStudySession({
        userId: userProfile.uid,
        userName: userProfile.name,
        subject: timerState.subject,
        durationSeconds: exactSeconds,
      });

      setTimerState((prev) => ({
        ...prev,
        isRunning: false,
        startedAtMs: null,
        accumulatedMs: 0,
      }));
      setNowMs(Date.now());
      setSaveMessage({
        type: 'success',
        text: `Saved ${formatDurationHuman(exactSeconds)} of ${timerState.subject}.`,
      });
    } catch (err) {
      setSaveMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Unable to save study session right now. Please retry.',
      });
    } finally {
      setSavingSession(false);
    }
  };

  const handleMbbsYearChange = async (year: MbbsYear) => {
    setSavingYear(true);
    try {
      await onUpdateMbbsYear(year);
    } finally {
      setSavingYear(false);
    }
  };

  const todayKey = getLocalDateKey();

  const todayStudySeconds = useMemo(() => {
    return sessions
      .filter((s) => s.date === todayKey)
      .reduce((sum, s) => sum + s.durationSeconds, 0);
  }, [sessions, todayKey]);

  const subjectBreakdown = useMemo(() => {
    const map = new Map<string, { seconds: number; count: number }>();
    let totalSessionSeconds = 0;
    for (const session of sessions) {
      totalSessionSeconds += session.durationSeconds;
      const existing = map.get(session.subject) ?? { seconds: 0, count: 0 };
      existing.seconds += session.durationSeconds;
      existing.count += 1;
      map.set(session.subject, existing);
    }
    return Array.from(map.entries())
      .map(([subject, stats]) => ({
        subject,
        seconds: stats.seconds,
        count: stats.count,
        percent:
          totalSessionSeconds > 0
            ? Math.round((stats.seconds / totalSessionSeconds) * 100)
            : 0,
      }))
      .sort((a, b) => b.seconds - a.seconds);
  }, [sessions]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Page Title & Profile Year Strip */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-teal-700">MBBS Study Tracker</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 font-display tracking-tight">
            Focused Study Timer
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Track clinical and pre-clinical revision with wall-clock precision—switching browser tabs or locking your screen will never drop elapsed study time.
          </p>
        </div>

        {userProfile ? (
          <div className="flex flex-wrap items-center gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3 shrink-0">
            <div className="text-xs text-slate-600">
              <div className="font-semibold text-slate-900" title={userProfile.name}>
                Hi, {extractStudentFirstName(userProfile.name, userProfile.email)}
              </div>
              <div className="text-slate-500">{userProfile.email}</div>
            </div>
            <div className="h-7 w-px bg-slate-200 hidden sm:block" aria-hidden="true" />
            <div className="flex items-center gap-2">
              <label htmlFor="study-mbbs-year" className="text-xs font-medium text-slate-600">
                MBBS Year
              </label>
              <select
                id="study-mbbs-year"
                value={userProfile.mbbsYear}
                disabled={savingYear}
                onChange={(e) => void handleMbbsYearChange(e.target.value as MbbsYear)}
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                {MBBS_YEARS.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          !authLoading && (
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign in with Google to Sync</span>
            </button>
          )
        )}
      </div>

      {authError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {authError}
        </div>
      )}

      {/* Main Timer Console + Personal Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Stopwatch Instrument */}
        <section
          aria-label="Study Stopwatch"
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between space-y-6"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <span className="text-xs font-medium text-slate-500">
                {timerState.isRunning
                  ? 'Active study session in progress'
                  : elapsedSeconds > 0
                    ? 'Timer paused'
                    : 'Ready to begin'}
              </span>
              <div className="text-sm font-semibold text-slate-900">
                Subject: {timerState.subject}
              </div>
            </div>

            <div className="w-full sm:w-56">
              <label
                htmlFor="study-subject-select"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Select Subject
              </label>
              <select
                id="study-subject-select"
                value={timerState.subject}
                onChange={(e) => handleSubjectChange(e.target.value as StudySubject)}
                className="w-full px-3 py-2 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              >
                {STUDY_SUBJECTS.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Monospace Tabular Stopwatch Readout */}
          <div className="py-6 sm:py-8 border-y border-slate-100 text-center">
            <div
              className="text-5xl sm:text-6xl font-semibold tracking-tight text-slate-900 font-mono tabular-nums"
              aria-live="off"
            >
              {formatTimerHMS(elapsedSeconds)}
            </div>
            <p className="text-xs text-slate-500 mt-3">
              Minimum session length to save: 10 seconds
              {elapsedSeconds > 0 && elapsedSeconds < 10
                ? ` · ${10 - elapsedSeconds}s remaining`
                : ''}
            </p>
          </div>

          {/* Primary Controls */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              {!timerState.isRunning ? (
                <button
                  type="button"
                  onClick={handleStart}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4" />
                  <span>{elapsedSeconds > 0 ? 'Resume' : 'Start'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handlePause}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-slate-900 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Pause className="w-4 h-4" />
                  <span>Pause</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleSaveSession}
                disabled={!canSave}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 rounded-lg transition-colors whitespace-nowrap"
              >
                <Save className="w-4 h-4" />
                <span>{savingSession ? 'Saving...' : 'Save Session'}</span>
              </button>

              {elapsedSeconds > 0 && !timerState.isRunning && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            {saveMessage && (
              <div
                role="status"
                className={`flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-medium border ${
                  saveMessage.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {saveMessage.type === 'success' && (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                )}
                <span>{saveMessage.text}</span>
              </div>
            )}
          </div>
        </section>

        {/* Right: Personal KPI Summary */}
        <section
          aria-label="Personal Study Summary"
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-6"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 font-display">
                Your Study Metrics
              </h2>
              <Clock className="w-4 h-4 text-slate-400" />
            </div>

            {!userProfile ? (
              <div className="py-6 text-sm text-slate-600 space-y-3">
                <p>
                  Sign in with Google to track your daily study hours, subject-wise breakdown, and leaderboard progress across devices.
                </p>
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign in with Google</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-xs font-medium text-slate-500">
                    Today&apos;s Study Time
                  </div>
                  <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
                    {formatDurationHuman(todayStudySeconds)}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{todayKey}</div>
                </div>

                <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-xs font-medium text-slate-500">
                    Total Study Hours
                  </div>
                  <div className="text-2xl font-bold text-teal-700 font-mono tabular-nums mt-1">
                    {formatTotalHours(userProfile.totalStudySeconds)} hrs
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {formatDurationHuman(userProfile.totalStudySeconds)} cumulative ·{' '}
                    {sessions.length} session{sessions.length === 1 ? '' : 's'}
                  </div>
                </div>
              </div>
            )}
          </div>

          {userProfile && (
            <div className="pt-4 border-t border-slate-100 text-xs text-slate-500">
              Logged-in year: <span className="font-semibold text-slate-800">{userProfile.mbbsYear}</span>
            </div>
          )}
        </section>
      </div>

      {sessionsError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
          {sessionsError}
        </div>
      )}

      {/* Subject-Wise Breakdown & Recent Personal Log */}
      {userProfile && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Subject Breakdown */}
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 font-display">
                Subject-Wise Breakdown
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {subjectBreakdown.length} subject{subjectBreakdown.length === 1 ? '' : 's'}
              </span>
            </div>

            {sessionsLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-10 bg-slate-100 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : subjectBreakdown.length === 0 ? (
              <p className="text-sm text-slate-500 py-6">
                No sessions saved yet. Start the timer and log your first 10+ second MBBS study block.
              </p>
            ) : (
              <div className="space-y-3.5">
                {subjectBreakdown.map((item) => (
                  <div key={item.subject} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">{item.subject}</span>
                      <span className="text-slate-600 font-mono tabular-nums">
                        {formatDurationHuman(item.seconds)} · {item.percent}%
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-teal-700 rounded-full transition-all"
                        style={{ width: `${Math.max(item.percent, 3)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recent Study Sessions Table */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 font-display">
                Recent Study Sessions
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                Latest {Math.min(sessions.length, 20)}
              </span>
            </div>

            {sessionsLoading ? (
              <div className="space-y-2.5">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-10 bg-slate-100 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : sessions.length === 0 ? (
              <p className="text-sm text-slate-500 py-6">
                Your completed study sessions will appear here as soon as you save one.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-2.5 pr-4">Subject</th>
                      <th className="py-2.5 pr-4">Date</th>
                      <th className="py-2.5 pr-4">Time</th>
                      <th className="py-2.5 text-right">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {sessions.slice(0, 20).map((session) => (
                      <tr key={session.id} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-4 font-medium text-slate-900">
                          {session.subject}
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-slate-600 font-mono tabular-nums">
                          {session.date || '—'}
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-slate-500 font-mono tabular-nums">
                          {session.createdAtMs > 0
                            ? new Date(session.createdAtMs).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : 'Just now'}
                        </td>
                        <td className="py-2.5 text-right text-xs font-semibold text-slate-900 font-mono tabular-nums">
                          {formatDurationHuman(session.durationSeconds)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <UpiSupportCard
            userId={userProfile.uid}
            studentName={userProfile.name}
            studentEmail={userProfile.email}
          />
        </div>
      )}
    </div>
  );
}
