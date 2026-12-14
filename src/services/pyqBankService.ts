import { GoogleGenAI, Type } from '@google/genai';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  ALL_19_SUBJECTS,
  getStarterPyqsForTopic,
  SUBJECT_BY_ID,
  TOPIC_BY_ID,
} from '../data/pyqCatalog';
import { db } from '../firebase';
import { EXAM_YEAR_BOUNDS, PyqExamCategory, UnifiedPyqItem } from '../types/pyqBank';

declare const process: { env: { GEMINI_API_KEY?: string } };

const TOPIC_TARGET_MIN_COUNT = 12;
const LOCAL_STORAGE_KEY = 'medplus_topic_pyqs_v1';
const COMPETITIVE_LOCAL_STORAGE_KEY = 'medplus_competitive_year_pyqs_v1';
const COMPETITIVE_LOCAL_CACHE_CAP = 1200;

const memoryCache: Record<string, UnifiedPyqItem[]> = {};
const expansionInFlight: Record<string, Promise<UnifiedPyqItem[]> | undefined> = {};
const expansionAttemptedSession = new Set<string>();

let competitiveMemoryCache: UnifiedPyqItem[] = [];
const competitiveBatchInFlight: Record<string, Promise<UnifiedPyqItem[]> | undefined> = {};

function readLocalCache(): Record<string, UnifiedPyqItem[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const result: Record<string, UnifiedPyqItem[]> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (Array.isArray(v)) {
        result[k] = v.filter(isValidPyqItem).map(normalizePyqItem);
      }
    }
    return result;
  } catch {
    return {};
  }
}

function writeLocalTopicCache(topicId: string, items: UnifiedPyqItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readLocalCache();
    current[topicId] = items;
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Ignore localStorage quota errors
  }
}

function isValidPyqItem(item: unknown): item is UnifiedPyqItem {
  if (!item || typeof item !== 'object') return false;
  const r = item as Partial<UnifiedPyqItem>;
  if (typeof r.id !== 'string' || typeof r.question !== 'string' || !r.question.trim()) {
    return false;
  }
  if (r.format === 'mcq') {
    if (!Array.isArray(r.options) || r.options.length !== 4) return false;
    if (typeof r.correctIndex !== 'number' || r.correctIndex < 0 || r.correctIndex > 3) {
      return false;
    }
  }
  return true;
}

export function mergePyqLists(
  starter: UnifiedPyqItem[],
  cached: UnifiedPyqItem[]
): UnifiedPyqItem[] {
  const seenIds = new Set<string>();
  const seenStems = new Set<string>();
  const merged: UnifiedPyqItem[] = [];

  for (const item of [...starter, ...cached]) {
    if (!isValidPyqItem(item)) continue;
    const stemKey = item.question.trim().toLowerCase().slice(0, 90);
    if (seenIds.has(item.id) || seenStems.has(stemKey)) continue;
    seenIds.add(item.id);
    seenStems.add(stemKey);
    merged.push(item);
  }
  return merged;
}

export function getInstantTopicPyqs(topicId: string): UnifiedPyqItem[] {
  const starter = getStarterPyqsForTopic(topicId);
  if (memoryCache[topicId]) {
    return mergePyqLists(starter, memoryCache[topicId]);
  }
  const local = readLocalCache()[topicId] ?? [];
  if (local.length > 0) {
    memoryCache[topicId] = local;
  }
  return mergePyqLists(starter, local);
}

export function getInstantLocalCachedExtras(): UnifiedPyqItem[] {
  const local = readLocalCache();
  const combined: Record<string, UnifiedPyqItem[]> = { ...local, ...memoryCache };
  return Object.values(combined).flat();
}

export async function fetchFirestoreTopicExtras(
  topicId: string
): Promise<UnifiedPyqItem[]> {
  try {
    const ref = doc(db, 'topic_pyqs', topicId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return memoryCache[topicId] ?? readLocalCache()[topicId] ?? [];
    }
    const data = snap.data() as { questions?: unknown[] };
    const remoteItems = Array.isArray(data.questions)
      ? data.questions.filter(isValidPyqItem).map(normalizePyqItem)
      : [];
    const localItems = memoryCache[topicId] ?? readLocalCache()[topicId] ?? [];
    const mergedExtras = mergePyqLists(remoteItems, localItems);
    memoryCache[topicId] = mergedExtras;
    if (mergedExtras.length > 0) {
      writeLocalTopicCache(topicId, mergedExtras);
    }
    return mergedExtras;
  } catch {
    return memoryCache[topicId] ?? readLocalCache()[topicId] ?? [];
  }
}

export async function fetchAllFirestoreCachedExtras(): Promise<UnifiedPyqItem[]> {
  try {
    const q = query(collection(db, 'topic_pyqs'), limit(120));
    const snap = await getDocs(q);
    const all: UnifiedPyqItem[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as { questions?: unknown[] };
      const valid = Array.isArray(data.questions)
        ? data.questions.filter(isValidPyqItem).map(normalizePyqItem)
        : [];
      if (valid.length > 0) {
        const merged = mergePyqLists(valid, memoryCache[docSnap.id] ?? []);
        memoryCache[docSnap.id] = merged;
        writeLocalTopicCache(docSnap.id, merged);
        all.push(...merged);
      }
    });
    return all;
  } catch {
    return getInstantLocalCachedExtras();
  }
}

function getGeminiApiKey(): string {
  const envViteKey = import.meta.env.VITE_GEMINI_API_KEY;
  const envProcessKey = process.env.GEMINI_API_KEY;
  const key = String(envViteKey || envProcessKey || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return '';
  return key;
}

function clampExamYear(category: PyqExamCategory, year?: number): number {
  const bounds = EXAM_YEAR_BOUNDS[category] ?? EXAM_YEAR_BOUNDS['NEET PG'];
  if (typeof year === 'number' && Number.isFinite(year)) {
    const rounded = Math.round(year);
    if (rounded < bounds.min) return bounds.min;
    if (rounded > bounds.max) return bounds.max;
    return rounded;
  }
  return 2024;
}

function normalizeExamCategory(raw: string): PyqExamCategory {
  if (/ini[- ]?cet/i.test(raw)) return 'INI-CET';
  if (/usmle/i.test(raw)) return 'USMLE';
  if (/university/i.test(raw)) return 'University';
  return 'NEET PG';
}

function buildSourceBadge(category: PyqExamCategory, rawBadge: string, year?: number): string {
  const clean = rawBadge.trim();
  const safeYear = clampExamYear(category, year);
  if (category === 'USMLE') {
    if (/step\s*2/i.test(clean)) return `USMLE Step 2 CK (${safeYear})`;
    return `USMLE Step 1 (${safeYear})`;
  }
  return `${category} ${safeYear}`;
}

function normalizePyqItem(item: UnifiedPyqItem): UnifiedPyqItem {
  const category = item.examCategory;
  const safeYear = clampExamYear(category, item.year);
  const badge = buildSourceBadge(category, item.sourceBadge || '', safeYear);
  return {
    ...item,
    year: safeYear,
    sourceBadge: badge,
  };
}

export async function silentlyEnsureTopicPyqs(
  topicId: string
): Promise<UnifiedPyqItem[]> {
  const starter = getStarterPyqsForTopic(topicId);
  const existingExtras = await fetchFirestoreTopicExtras(topicId);
  const currentMerged = mergePyqLists(starter, existingExtras);

  if (currentMerged.length >= TOPIC_TARGET_MIN_COUNT) {
    return currentMerged;
  }

  if (expansionAttemptedSession.has(topicId)) {
    return currentMerged;
  }

  if (expansionInFlight[topicId]) {
    return expansionInFlight[topicId]!;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return currentMerged;
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return currentMerged;
  }

  const topicMeta = TOPIC_BY_ID[topicId];
  const subjectMeta = topicMeta ? SUBJECT_BY_ID[topicMeta.subjectId] : undefined;
  if (!topicMeta || !subjectMeta) {
    return currentMerged;
  }

  const neededCount = Math.max(2, TOPIC_TARGET_MIN_COUNT - currentMerged.length);

  const task = (async (): Promise<UnifiedPyqItem[]> => {
    expansionAttemptedSession.add(topicId);
    try {
      const ai = new GoogleGenAI({ apiKey });
      const existingStemsSummary = currentMerged
        .map((q) => `- ${q.question.slice(0, 90)}`)
        .join('\n');

      const prompt = `Generate ${neededCount} authentic, high-yield clinical vignette MCQs for MBBS / Postgraduate Medical Entrance exams strictly on:
Year: ${subjectMeta.yearGroup}
Subject: ${subjectMeta.name}
Topic: ${topicMeta.title} (${topicMeta.highYieldSummary})

Distribute evenly across these three exams using STRICT valid historical year ranges:
- NEET PG: year MUST be strictly 2013 to 2025 (never before 2013; e.g. sourceBadge "NEET PG 2024", "NEET PG 2019", "NEET PG 2025")
- INI-CET: year MUST be strictly 2020 to 2025 (never before 2020; e.g. sourceBadge "INI-CET 2020", "INI-CET 2023", "INI-CET 2025")
- USMLE: year MUST be between 1992 and 2025 (e.g. sourceBadge "USMLE Step 1 (2023)" for preclinical or "USMLE Step 2 CK (2018)" for clinical)

Do NOT duplicate any of these existing questions:
${existingStemsSummary}

Each item must have:
- examCategory: strictly "NEET PG", "INI-CET", or "USMLE"
- sourceBadge: exact label matching the exam and year
- year: integer matching the exam's exact valid range (NEET PG 2013-2025, INI-CET 2020-2025, USMLE 1992-2025)
- question: clear clinical vignette or high-yield exam stem (2-4 sentences)
- options: array of exactly 4 plausible, distinct single-best options
- correctIndex: integer 0-3 matching the single unequivocally correct option
- explanation: concise 2-3 sentence high-yield pearl explaining why the correct option is right and ruling out key distractors
- highYieldTag: 2-4 word subtopic label`;

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                examCategory: { type: Type.STRING },
                sourceBadge: { type: Type.STRING },
                year: { type: Type.INTEGER },
                question: { type: Type.STRING },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                correctIndex: { type: Type.INTEGER },
                explanation: { type: Type.STRING },
                highYieldTag: { type: Type.STRING },
              },
              required: [
                'examCategory',
                'sourceBadge',
                'question',
                'options',
                'correctIndex',
                'explanation',
              ],
            },
          },
        },
        required: ['questions'],
      };

      const modelCascade = ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'];
      let rawText = '';

      for (const candidateModel of modelCascade) {
        try {
          const response = await ai.models.generateContent({
            model: candidateModel,
            contents: prompt,
            config: {
              systemInstruction:
                'You are a senior MBBS & NEET PG / INI-CET / USMLE medical exam question author. Output accurate, unambiguous, peer-reviewed clinical vignette MCQs in strict JSON.',
              responseMimeType: 'application/json',
              responseSchema,
            },
          });
          rawText = (response.text ?? '').trim();
          if (rawText) break;
        } catch {
          // Try next fallback model silently
        }
      }

      if (!rawText) {
        return currentMerged;
      }

      const parsed = JSON.parse(rawText) as {
        questions?: Array<{
          examCategory?: string;
          sourceBadge?: string;
          year?: number;
          question?: string;
          options?: string[];
          correctIndex?: number;
          explanation?: string;
          highYieldTag?: string;
        }>;
      };

      const generatedItems: UnifiedPyqItem[] = [];
      const ts = Date.now();

      (parsed.questions ?? []).forEach((raw, idx) => {
        const stem = String(raw.question ?? '').trim();
        const opts = Array.isArray(raw.options)
          ? raw.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 4)
          : [];
        const cIdx = Number(raw.correctIndex);
        if (!stem || opts.length !== 4 || !Number.isInteger(cIdx) || cIdx < 0 || cIdx > 3) {
          return;
        }
        const normalizedCategory = normalizeExamCategory(String(raw.examCategory ?? 'NEET PG'));
        const finalCategory: PyqExamCategory =
          normalizedCategory === 'University' ? 'NEET PG' : normalizedCategory;
        const safeYear = clampExamYear(finalCategory, raw.year);
        const badge = buildSourceBadge(finalCategory, String(raw.sourceBadge ?? ''), safeYear);

        generatedItems.push({
          id: `ai-${topicId}-${ts}-${idx}`,
          subjectId: subjectMeta.id,
          topicId,
          examCategory: finalCategory,
          sourceBadge: badge,
          year: safeYear,
          format: 'mcq',
          question: stem,
          options: opts as [string, string, string, string],
          correctIndex: cIdx,
          explanation:
            String(raw.explanation ?? '').trim() ||
            'High-yield clinical concept tested across PG medical entrance exams.',
          highYieldTag: String(raw.highYieldTag ?? '').trim() || undefined,
          generatedByAi: true,
        });
      });

      if (generatedItems.length === 0) {
        return currentMerged;
      }

      const updatedExtras = mergePyqLists(existingExtras, generatedItems);
      memoryCache[topicId] = updatedExtras;
      writeLocalTopicCache(topicId, updatedExtras);

      try {
        await setDoc(
          doc(db, 'topic_pyqs', topicId),
          {
            topicId,
            subjectId: subjectMeta.id,
            topicTitle: topicMeta.title,
            questions: updatedExtras,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch {
        // Silent fallback: local/session cache still serves updated questions immediately
      }

      return mergePyqLists(starter, updatedExtras);
    } catch {
      return currentMerged;
    } finally {
      delete expansionInFlight[topicId];
    }
  })();

  expansionInFlight[topicId] = task;
  return task;
}

/* ============================================================================
 * Endless Scroll Competitive Bank (competitive_year_pyqs: 1992–2025)
 * ========================================================================== */

function readCompetitiveLocalCache(): UnifiedPyqItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(COMPETITIVE_LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidPyqItem).map(normalizePyqItem);
  } catch {
    return [];
  }
}

function writeCompetitiveLocalCache(items: UnifiedPyqItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = items.slice(-COMPETITIVE_LOCAL_CACHE_CAP);
    window.localStorage.setItem(COMPETITIVE_LOCAL_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Retry with a smaller slice if storage is nearly full
    try {
      const compact = items.slice(-400);
      window.localStorage.setItem(COMPETITIVE_LOCAL_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }
}

export function getInstantCompetitiveYearCachedExtras(): UnifiedPyqItem[] {
  const localTopicExtras = getInstantLocalCachedExtras();
  if (competitiveMemoryCache.length === 0) {
    competitiveMemoryCache = readCompetitiveLocalCache();
  }
  return mergePyqLists(localTopicExtras, competitiveMemoryCache);
}

export async function fetchAllCompetitiveYearPyqs(): Promise<UnifiedPyqItem[]> {
  const topicExtrasPromise = fetchAllFirestoreCachedExtras();

  let competitiveRemote: UnifiedPyqItem[] = [];
  try {
    const q = query(collection(db, 'competitive_year_pyqs'), limit(600));
    const snap = await getDocs(q);
    const collected: UnifiedPyqItem[] = [];

    snap.forEach((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      if (Array.isArray(data.questions)) {
        const valid = data.questions.filter(isValidPyqItem).map(normalizePyqItem);
        collected.push(...valid);
      } else if (isValidPyqItem(data)) {
        collected.push(normalizePyqItem(data));
      }
    });

    competitiveRemote = collected;
  } catch {
    competitiveRemote = [];
  }

  const topicExtras = await topicExtrasPromise;
  const localComp = competitiveMemoryCache.length > 0
    ? competitiveMemoryCache
    : readCompetitiveLocalCache();

  const mergedComp = mergePyqLists(competitiveRemote, localComp);
  competitiveMemoryCache = mergedComp;
  if (mergedComp.length > 0) {
    writeCompetitiveLocalCache(mergedComp);
  }

  return mergePyqLists(topicExtras, mergedComp);
}

export type CompetitiveBatchExamScope = 'All' | 'NEET PG' | 'INI-CET' | 'USMLE';

export interface CompetitiveBatchRequest {
  examFilter: CompetitiveBatchExamScope;
  subjectId: string; // 'ALL' or specific subject ID from ALL_19_SUBJECTS
  topicId?: string; // 'ALL' or specific topic ID
  yearFilter: number | null; // null or specific year 1992-2025
  existingQuestions: UnifiedPyqItem[];
  batchSize?: number; // defaults to 20
}

export interface CompetitiveBatchResult {
  added: UnifiedPyqItem[];
  allCachedExtras: UnifiedPyqItem[];
  error?: string;
}

function resolveValidSubjectAndTopic(
  rawSubjectId: string,
  rawTopicId: string,
  requestedSubjectId: string,
  requestedTopicId?: string,
  fallbackIndex = 0
): { subjectId: string; topicId: string } {
  if (requestedSubjectId !== 'ALL' && SUBJECT_BY_ID[requestedSubjectId]) {
    const subj = SUBJECT_BY_ID[requestedSubjectId];
    if (
      requestedTopicId &&
      requestedTopicId !== 'ALL' &&
      TOPIC_BY_ID[requestedTopicId]?.subjectId === subj.id
    ) {
      return { subjectId: subj.id, topicId: requestedTopicId };
    }
    const matchedTopic =
      subj.topics.find((t) => t.id === rawTopicId) ??
      subj.topics[fallbackIndex % subj.topics.length];
    return {
      subjectId: subj.id,
      topicId: matchedTopic?.id ?? subj.topics[0].id,
    };
  }

  const directSubj =
    SUBJECT_BY_ID[rawSubjectId] ??
    ALL_19_SUBJECTS.find(
      (s) =>
        s.name.toLowerCase() === rawSubjectId.toLowerCase() ||
        s.shortName.toLowerCase() === rawSubjectId.toLowerCase()
    );

  if (directSubj) {
    const matchedTopic =
      directSubj.topics.find((t) => t.id === rawTopicId) ??
      directSubj.topics[fallbackIndex % directSubj.topics.length];
    return {
      subjectId: directSubj.id,
      topicId: matchedTopic?.id ?? directSubj.topics[0].id,
    };
  }

  const fallbackSubj = ALL_19_SUBJECTS[fallbackIndex % ALL_19_SUBJECTS.length];
  return {
    subjectId: fallbackSubj.id,
    topicId: fallbackSubj.topics[0].id,
  };
}

function resolveAllowedExamsForScope(
  examFilter: CompetitiveBatchExamScope,
  yearFilter: number | null
): ('NEET PG' | 'INI-CET' | 'USMLE')[] {
  if (examFilter !== 'All') {
    return [examFilter];
  }
  if (yearFilter !== null) {
    const eligible: ('NEET PG' | 'INI-CET' | 'USMLE')[] = ['USMLE'];
    if (yearFilter >= EXAM_YEAR_BOUNDS['NEET PG'].min) eligible.push('NEET PG');
    if (yearFilter >= EXAM_YEAR_BOUNDS['INI-CET'].min) eligible.push('INI-CET');
    return eligible;
  }
  return ['USMLE', 'NEET PG', 'INI-CET'];
}

export async function generateCompetitivePyqBatch(
  req: CompetitiveBatchRequest
): Promise<CompetitiveBatchResult> {
  const targetCount = Math.min(25, Math.max(10, req.batchSize ?? 20));
  const scopeKey = `${req.examFilter}|${req.subjectId}|${req.topicId ?? 'ALL'}|${req.yearFilter ?? 'ALL'}`;

  if (competitiveBatchInFlight[scopeKey]) {
    const added = await competitiveBatchInFlight[scopeKey]!;
    return {
      added,
      allCachedExtras: getInstantCompetitiveYearCachedExtras(),
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      added: [],
      allCachedExtras: getInstantCompetitiveYearCachedExtras(),
      error: 'You appear to be offline. Reconnect to load new questions.',
    };
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return {
      added: [],
      allCachedExtras: getInstantCompetitiveYearCachedExtras(),
      error: 'Gemini API key is not configured for generating new PYQs.',
    };
  }

  const allowedExams = resolveAllowedExamsForScope(req.examFilter, req.yearFilter);
  const selectedSubj =
    req.subjectId !== 'ALL' ? SUBJECT_BY_ID[req.subjectId] : undefined;
  const selectedTopic =
    req.topicId && req.topicId !== 'ALL' ? TOPIC_BY_ID[req.topicId] : undefined;

  const subjectGuide = selectedSubj
    ? selectedTopic
      ? `Strictly focus ALL ${targetCount} questions on Subject: "${selectedSubj.name}" (subjectId: "${selectedSubj.id}"), Topic: "${selectedTopic.title}" (topicId: "${selectedTopic.id}" - ${selectedTopic.highYieldSummary}).`
      : `Strictly focus ALL ${targetCount} questions on Subject: "${selectedSubj.name}" (subjectId: "${selectedSubj.id}"), rotating across its topics:\n${selectedSubj.topics.map((t) => `- ${t.id}: ${t.title}`).join('\n')}`
    : `Distribute the ${targetCount} questions evenly across ALL 19 MBBS Subjects using these exact subjectId values:\n${ALL_19_SUBJECTS.map((s) => `- "${s.id}": ${s.name} (topics: ${s.topics.map((t) => t.id).join(', ')})`).join('\n')}`;

  const examGuide = allowedExams
    .map((exam) => {
      const bounds = EXAM_YEAR_BOUNDS[exam];
      if (req.yearFilter !== null) {
        const clampedYear = clampExamYear(exam, req.yearFilter);
        if (exam === 'USMLE') {
          return `- USMLE: year MUST be ${clampedYear}, sourceBadge "USMLE Step 1 (${clampedYear})" or "USMLE Step 2 CK (${clampedYear})"`;
        }
        return `- ${exam}: year MUST be ${clampedYear}, sourceBadge "${exam} ${clampedYear}"`;
      }
      if (exam === 'USMLE') {
        return `- USMLE: spread years widely across ${bounds.min}–${bounds.max} (include classic 1990s/2000s/2010s/2020s Step 1 & Step 2 CK questions; e.g. "USMLE Step 1 (1998)", "USMLE Step 2 CK (2014)", "USMLE Step 1 (2024)")`;
      }
      return `- ${exam}: spread years across ${bounds.min}–${bounds.max} (never earlier than ${bounds.min}; e.g. "${exam} ${bounds.min + 1}", "${exam} 2022", "${exam} 2024")`;
    })
    .join('\n');

  // Sample up to 45 existing stems in this scope so Gemini generates genuinely fresh vignettes
  const scopedExisting = req.existingQuestions.filter((q) => {
    if (req.examFilter !== 'All' && q.examCategory !== req.examFilter) return false;
    if (req.subjectId !== 'ALL' && q.subjectId !== req.subjectId) return false;
    if (req.yearFilter !== null && q.year !== req.yearFilter) return false;
    return true;
  });
  const recentSample = scopedExisting.slice(-45);
  const dedupeBlock =
    recentSample.length > 0
      ? `\nDo NOT repeat or closely paraphrase any of these ${recentSample.length} existing stems:\n${recentSample
          .map((q) => `- ${q.question.slice(0, 100)}`)
          .join('\n')}`
      : '';

  const seedNonce = Math.floor(Math.random() * 900000) + 100000;

  let batchErrorMsg = '';

  const task = (async (): Promise<UnifiedPyqItem[]> => {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const prompt = `Generate exactly ${targetCount} distinct, authentic, high-yield medical postgraduate / licensing clinical vignette MCQs (batch variation #${seedNonce}).

${subjectGuide}

Exam & Year Rules (STRICT):
${examGuide}
${dedupeBlock}

Output requirements for EVERY item:
- subjectId: exact valid subjectId from the list above
- topicId: exact valid topicId belonging to that subjectId
- examCategory: strictly one of ${allowedExams.map((e) => `"${e}"`).join(', ')}
- sourceBadge: matching badge with year
- year: integer strictly obeying the allowed exam year bounds above
- question: realistic 2-4 sentence clinical vignette (patient age/sex, vitals/labs/imaging, key exam stem)
- options: array of exactly 4 plausible, distinct single-best choices
- correctIndex: integer 0-3 matching the single unequivocally correct option
- explanation: concise 2-3 sentence high-yield pearl explaining the right answer and key differentiators
- highYieldTag: 2-4 word subtopic tag`;

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                subjectId: { type: Type.STRING },
                topicId: { type: Type.STRING },
                examCategory: { type: Type.STRING },
                sourceBadge: { type: Type.STRING },
                year: { type: Type.INTEGER },
                question: { type: Type.STRING },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                correctIndex: { type: Type.INTEGER },
                explanation: { type: Type.STRING },
                highYieldTag: { type: Type.STRING },
              },
              required: [
                'subjectId',
                'topicId',
                'examCategory',
                'sourceBadge',
                'year',
                'question',
                'options',
                'correctIndex',
                'explanation',
              ],
            },
          },
        },
        required: ['questions'],
      };

      const modelCascade = ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite'];
      let rawText = '';

      for (const candidateModel of modelCascade) {
        try {
          const response = await ai.models.generateContent({
            model: candidateModel,
            contents: prompt,
            config: {
              systemInstruction:
                'You are a senior medical exam board author for USMLE (1992-2025), NEET PG (2013-2025), and INI-CET (2020-2025). Always return unique, medically accurate, peer-reviewed clinical vignettes in valid JSON.',
              responseMimeType: 'application/json',
              responseSchema,
            },
          });
          rawText = (response.text ?? '').replace(/```json|```/g, '').trim();
          if (rawText) break;
        } catch (err) {
          batchErrorMsg =
            err instanceof Error ? err.message : 'Gemini generation failed.';
        }
      }

      if (!rawText) {
        return [];
      }

      const parsed = JSON.parse(rawText) as {
        questions?: Array<{
          subjectId?: string;
          topicId?: string;
          examCategory?: string;
          sourceBadge?: string;
          year?: number;
          question?: string;
          options?: string[];
          correctIndex?: number;
          explanation?: string;
          highYieldTag?: string;
        }>;
      };

      const ts = Date.now();
      const randTag = Math.random().toString(36).slice(2, 6);
      const candidates: UnifiedPyqItem[] = [];

      (parsed.questions ?? []).forEach((raw, idx) => {
        const stem = String(raw.question ?? '').trim();
        const opts = Array.isArray(raw.options)
          ? raw.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 4)
          : [];
        const cIdx = Number(raw.correctIndex);
        if (!stem || opts.length !== 4 || !Number.isInteger(cIdx) || cIdx < 0 || cIdx > 3) {
          return;
        }

        let category = normalizeExamCategory(String(raw.examCategory ?? allowedExams[0]));
        if (category === 'University' || !allowedExams.includes(category)) {
          category = allowedExams[idx % allowedExams.length];
        }

        const requestedYear =
          req.yearFilter !== null ? req.yearFilter : raw.year;
        const safeYear = clampExamYear(category, requestedYear);
        const badge = buildSourceBadge(category, String(raw.sourceBadge ?? ''), safeYear);

        const resolved = resolveValidSubjectAndTopic(
          String(raw.subjectId ?? ''),
          String(raw.topicId ?? ''),
          req.subjectId,
          req.topicId,
          idx
        );

        candidates.push({
          id: `cyq-${ts}-${randTag}-${idx}`,
          subjectId: resolved.subjectId,
          topicId: resolved.topicId,
          examCategory: category,
          sourceBadge: badge,
          year: safeYear,
          format: 'mcq',
          question: stem,
          options: opts as [string, string, string, string],
          correctIndex: cIdx,
          explanation:
            String(raw.explanation ?? '').trim() ||
            'High-yield clinical concept tested across PG medical entrance exams.',
          highYieldTag: String(raw.highYieldTag ?? '').trim() || undefined,
          generatedByAi: true,
        });
      });

      if (candidates.length === 0) {
        return [];
      }

      // Deduplicate against all existing questions before persisting
      const existingStems = new Set(
        req.existingQuestions.map((q) => q.question.trim().toLowerCase().slice(0, 90))
      );
      const existingIds = new Set(req.existingQuestions.map((q) => q.id));

      const freshNonDuplicate = candidates.filter((c) => {
        const key = c.question.trim().toLowerCase().slice(0, 90);
        if (existingIds.has(c.id) || existingStems.has(key)) {
          return false;
        }
        existingIds.add(c.id);
        existingStems.add(key);
        return true;
      });

      if (freshNonDuplicate.length === 0) {
        return [];
      }

      competitiveMemoryCache = mergePyqLists(competitiveMemoryCache, freshNonDuplicate);
      writeCompetitiveLocalCache(competitiveMemoryCache);

      // Persist permanently to Firestore as an immutable 20-question batch doc in competitive_year_pyqs
      const safeScopeSlug = scopeKey
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .toLowerCase()
        .slice(0, 48);
      const batchDocId = `batch_${safeScopeSlug}_${ts}_${randTag}`;

      try {
        await setDoc(doc(db, 'competitive_year_pyqs', batchDocId), {
          batchId: batchDocId,
          examFilter: req.examFilter,
          subjectId: req.subjectId,
          topicId: req.topicId ?? 'ALL',
          yearFilter: req.yearFilter,
          count: freshNonDuplicate.length,
          questions: freshNonDuplicate,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Silent fallback: local/session cache still serves newly appended questions
      }

      return freshNonDuplicate;
    } catch (err) {
      batchErrorMsg =
        err instanceof Error ? err.message : 'Unable to generate more PYQs right now.';
      return [];
    } finally {
      delete competitiveBatchInFlight[scopeKey];
    }
  })();

  competitiveBatchInFlight[scopeKey] = task;
  const added = await task;

  return {
    added,
    allCachedExtras: getInstantCompetitiveYearCachedExtras(),
    error: added.length === 0 && batchErrorMsg ? batchErrorMsg : undefined,
  };
}
