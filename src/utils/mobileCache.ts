import { MobilePerformanceProfile, SavedModelView, TopicProgressRecord } from '../types/medical';

const SAVED_VIEWS_KEY = 'medatlas_saved_views_v1';
const TOPIC_PROGRESS_KEY = 'medatlas_topic_progress_v1';
const PERF_PROFILE_KEY = 'medatlas_perf_profile_v1';
const QUIZ_STATS_KEY = 'medatlas_quiz_stats_v1';
const CACHE_NAME = 'medatlas-mobile-assets-v1';

export interface QuizStats {
  totalAnswered: number;
  totalCorrect: number;
  lastPlayedAt: string | null;
}

export function loadSavedViews(): SavedModelView[] {
  try {
    const raw = localStorage.getItem(SAVED_VIEWS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (v): v is SavedModelView =>
        Boolean(v) &&
        typeof v === 'object' &&
        typeof v.id === 'string' &&
        typeof v.name === 'string' &&
        Boolean(v.visibleLayers) &&
        Boolean(v.layerOpacity) &&
        Array.isArray(v.hiddenStructureIds)
    );
  } catch {
    return [];
  }
}

export function saveModelView(view: SavedModelView): SavedModelView[] {
  const existing = loadSavedViews();
  const updated = [view, ...existing].slice(0, 24);
  try {
    localStorage.setItem(SAVED_VIEWS_KEY, JSON.stringify(updated));
  } catch {
    // Storage quota fallback
  }
  return updated;
}

export function deleteSavedView(id: string): SavedModelView[] {
  const updated = loadSavedViews().filter((v) => v.id !== id);
  try {
    localStorage.setItem(SAVED_VIEWS_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function loadTopicProgress(): Record<string, TopicProgressRecord> {
  try {
    const raw = localStorage.getItem(TOPIC_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveTopicProgress(
  topicId: string,
  patch: Partial<TopicProgressRecord>
): Record<string, TopicProgressRecord> {
  const all = loadTopicProgress();
  const current: TopicProgressRecord = all[topicId] ?? {
    revised: false,
    confidence: 2,
    lastVisitedAt: new Date().toISOString(),
  };
  const updated: Record<string, TopicProgressRecord> = {
    ...all,
    [topicId]: {
      ...current,
      ...patch,
      lastVisitedAt: new Date().toISOString(),
    },
  };
  try {
    localStorage.setItem(TOPIC_PROGRESS_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function loadPerformanceProfile(): MobilePerformanceProfile {
  try {
    const val = localStorage.getItem(PERF_PROFILE_KEY);
    if (val === 'high' || val === 'battery-saver' || val === 'auto') return val;
    return 'auto';
  } catch {
    return 'auto';
  }
}

export function savePerformanceProfile(profile: MobilePerformanceProfile): void {
  try {
    localStorage.setItem(PERF_PROFILE_KEY, profile);
  } catch {
    // ignore
  }
}

export function loadQuizStats(): QuizStats {
  const fallback: QuizStats = { totalAnswered: 0, totalCorrect: 0, lastPlayedAt: null };
  try {
    const raw = localStorage.getItem(QUIZ_STATS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.totalAnswered !== 'number' ||
      typeof parsed.totalCorrect !== 'number'
    ) {
      return fallback;
    }
    return {
      totalAnswered: parsed.totalAnswered,
      totalCorrect: parsed.totalCorrect,
      lastPlayedAt: typeof parsed.lastPlayedAt === 'string' ? parsed.lastPlayedAt : null,
    };
  } catch {
    return fallback;
  }
}

export function recordQuizResult(correct: boolean): QuizStats {
  const current = loadQuizStats();
  const next: QuizStats = {
    totalAnswered: current.totalAnswered + 1,
    totalCorrect: current.totalCorrect + (correct ? 1 : 0),
    lastPlayedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(QUIZ_STATS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function detectAndroidMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent);
}

export function detectMobileDevice(): boolean {
  if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
  const uaMobile = /Android|iPhone|iPad|iPod|Mobile|WebView|; wv\)/i.test(navigator.userAgent);
  const narrowTouch = window.innerWidth < 1024 && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  return uaMobile || narrowTouch;
}

export async function prefetchImageAssetsForOffline(urls: string[]): Promise<{ cachedCount: number; supported: boolean }> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return { cachedCount: 0, supported: false };
  }
  try {
    const cache = await caches.open(CACHE_NAME);
    let cachedCount = 0;
    await Promise.all(
      urls.map(async (url) => {
        try {
          const match = await cache.match(url);
          if (!match) {
            const resp = await fetch(url);
            if (resp.ok) {
              await cache.put(url, resp.clone());
              cachedCount += 1;
            }
          } else {
            cachedCount += 1;
          }
        } catch {
          // ignore individual asset fetch error
        }
      })
    );
    return { cachedCount, supported: true };
  } catch {
    return { cachedCount: 0, supported: false };
  }
}

export async function getCachedAssetCount(): Promise<number> {
  if (typeof window === 'undefined' || !('caches' in window)) return 0;
  try {
    const cache = await caches.open(CACHE_NAME);
    const keys = await cache.keys();
    return keys.length;
  } catch {
    return 0;
  }
}

export async function clearAssetCache(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    await caches.delete(CACHE_NAME);
  } catch {
    // ignore
  }
}
