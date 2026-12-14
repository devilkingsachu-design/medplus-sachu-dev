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
import { getStarterPyqsForTopic, SUBJECT_BY_ID, TOPIC_BY_ID } from '../data/pyqCatalog';
import { db } from '../firebase';
import { EXAM_YEAR_BOUNDS, PyqExamCategory, UnifiedPyqItem } from '../types/pyqBank';

declare const process: { env: { GEMINI_API_KEY?: string } };

const TOPIC_TARGET_MIN_COUNT = 12;
const LOCAL_STORAGE_KEY = 'medplus_topic_pyqs_v1';

const memoryCache: Record<string, UnifiedPyqItem[]> = {};
const expansionInFlight: Record<string, Promise<UnifiedPyqItem[]> | undefined> = {};
const expansionAttemptedSession = new Set<string>();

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
