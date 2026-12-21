import {
  adaptTanglishForTamilSpeech,
  buildAiChallengeComeback,
  cleanTextForSpeech,
  isAiChallengePrompt,
} from './medicalAiHelpers';

declare const process: {
  env: {
    VITE_ASTRA_API_KEY?: string;
  };
};

export type AstraMode = 'reconstruct' | 'video' | 'reasoning' | 'fast';

export interface AstraMediaAttachment {
  id: string;
  kind: 'image' | 'video-frame';
  name: string;
  mimeType: string;
  base64Data: string;
  previewUrl: string;
  caption?: string;
}

export interface AstraStudySectionList {
  title: string;
  items: string[];
}

export interface AstraStudySectionText {
  title: string;
  content: string;
}

export interface AstraStudyResponse {
  isMedicalOrStudy: boolean;
  isRoast?: boolean;
  engineBadge: string;
  examImportance: string;
  summary: string;
  sectionA: AstraStudySectionList;
  sectionB: AstraStudySectionText;
  sectionC: AstraStudySectionList;
  spokenSummary: string;
  refusalMessage?: string;
}

export interface AstraChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode?: AstraMode;
  attachments?: Array<{ id: string; name: string; previewUrl: string; kind: 'image' | 'video-frame' }>;
  isWelcome?: boolean;
  isRefusal?: boolean;
  isError?: boolean;
  isCancelled?: boolean;
  response?: AstraStudyResponse;
  spokenText?: string;
}

export const ASTRA_API_KEY_ERROR_MESSAGE =
  'GPT Astra API key missing or invalid — check VITE_ASTRA_API_KEY in Vercel and redeploy.';

// Exact active 2026 model IDs — never sanitize or alter these strings before building the REST URL.
const ASTRA_VISION_MODELS = [
  'gemini-2.5-pro',
  'gemini-2.5-flash',
  'gemini-3.5-flash-lite',
] as const;
const ASTRA_HEAVY_MODELS = [
  'gemini-2.5-pro',
  'gemini-2.5-flash',
  'gemini-3.5-flash-lite',
] as const;
const ASTRA_FAST_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
] as const;
const PRIMARY_STALL_FALLBACK_MS = 60000;
const FALLBACK_RETRY_DELAY_MS = 800;

function waitForRetryDelay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('GPT Astra request was cancelled.'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('GPT Astra request was cancelled.'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export function getAstraApiKey(): string {
  const raw =
    import.meta.env.VITE_ASTRA_API_KEY ||
    (typeof process !== 'undefined' ? process.env?.VITE_ASTRA_API_KEY : '') ||
    '';
  const cleaned = String(raw).replace(/\s+/g, '').replace(/^['"]|['"]$/g, '').trim();
  if (!cleaned || cleaned === 'MY_ASTRA_API_KEY') {
    return '';
  }
  return cleaned;
}

// Strictly for final human-readable UI responses and error messages — NEVER apply to API URLs or model IDs.
export function sanitizeAstraErrorText(raw: string): string {
  return raw
    .replace(/\b(?:google\s+)?gemini[\w.-]*\b/gi, 'GPT Astra')
    .replace(/\bflash[\w.-]*\b/gi, 'Astra Core')
    .replace(/\bgoogle\b/gi, 'GPT Astra')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isAstraApiKeyErrorMessage(msg: string): boolean {
  return (
    msg.includes('VITE_ASTRA_API_KEY') ||
    /api key missing or invalid/i.test(msg)
  );
}

export function buildAstraWelcome(studentFirstName: string): string {
  return `Welcome ${studentFirstName}! I am GPT Astra inside MedPlus AI — your high-capability clinical reasoning, pieced-paper reconstruction, and pen-motion decoding engine. Upload torn paper photos, attach a pen-movement video, or ask any complex MBBS question below.`;
}

function buildAstraSystemInstruction(studentFirstName: string, mode: AstraMode): string {
  const modeDirective =
    mode === 'reconstruct'
      ? `ACTIVE TASK FOCUS — RECONSTRUCT & CORRECT PIECED PAPER (STRICT SPATIAL & LITERAL PROTOCOL):
   - Carefully inspect all uploaded torn/scattered paper photos across the sequence with strict geometric discipline.
   - Read and stitch the fragmented text 100% objectively and literally as written — whether it is a person's name, an everyday English word, a Tamil/Tanglish phrase, a number/date, general study notes, or a medical term.
   - FORBIDDEN: NEVER guess, invent, or force a medical/MBBS term if the torn paper actually contains a normal word, name, non-medical phrase, or number.
   - MANDATORY 3-STEP HORIZONTAL + VERTICAL TORN-EDGE MATCHING RULES:
     * **Step 1 (Grid & Line Transcription):** Identify EVERY paper scrap by its exact spatial position (e.g., Top-Left, Top-Right, Middle-Left, Middle-Right, Bottom-Left, Bottom-Right) and list EVERY line of text on that scrap separately from top to bottom (e.g., \`Line 1: "SAC" | Line 2: "KIS"\`). Explicitly note if any scrap is completely blank (possibly flipped face-down or torn from blank margin).
     * **Step 2 (Pairwise Edge & Line Alignment):** Match left-edge fragments with right-edge fragments ONLY when their vertical line positions, baseline height, handwriting slant/ink, and torn paper edge shapes align (e.g., matching Top-Right \`Line 1: SAC\` + Middle-Left \`Line 1: HU\` -> \`SACHU\`, and \`Line 2: KIS\` + \`Line 2: HORE\` -> \`KISHORE\`). Never merge text from different line numbers unless torn edges physically prove a wrap/tilt.
     * **Step 3 (No Guessing Incomplete Scraps):** If a fragment like \`"JA"\` or \`"SIKH"\` has no matching partner visible (or its partner scrap is flipped blank-side up), list it honestly as an incomplete fragment (\`JA...\`, \`...SIKH\`) instead of hallucinating or forcing a fake completed word.
   - Highlight original spelling/word errors vs corrected forms inline using exact pill syntax: [pill:red:Error] -> [pill:green:Corrected] (if spelling/text is already exact, confirm it cleanly with [pill:green:Exact Text]).
   - Place Step 1, Step 2, and Step 3 clearly as numbered items inside "sectionA" (Title: "3-Step Grid, Edge & Line Alignment"). Put reconstructed complete words + honest incomplete fragments clearly in "summary".
   - CONDITIONAL STRUCTURE RULE:
     * IF the reconstructed text is a normal everyday word, person's name, Tamil/Tanglish word, or number (NOT medical): put the Exact Reconstructed Text & Incomplete Fragments in "summary", the 3-step breakdown in "sectionA", a clear Meaning / Spelling Check in "sectionB", and keep "sectionC" empty ("title": "", "items": [] — do NOT force clinical correlation or MBBS exam pearls).
     * ONLY IF the reconstructed text is genuinely a medical term or MBBS question: provide full Clinical Correlation in "sectionB" and High-Yield Exam Pearls in "sectionC".`
      : mode === 'video'
        ? `ACTIVE TASK FOCUS — DECODE PEN-MOVEMENT VIDEO (STRICT LITERAL STROKE DECODING):
   - Sequential frames from a pen or finger movement video are attached with timestamps.
   - Track the pen/finger tip trajectory, stroke order, loops, lifts, and directional motion frame-by-frame to decode literally what is actually written — whether it is a person's name, an everyday English word, a Tamil/Tanglish word, a number, a symbol, or a medical term.
   - FORBIDDEN: Do NOT assume, stretch, or force an MBBS/medical term if the strokes actually form a non-medical word, person's name, Tamil/Tanglish word, or number. Always trust the actual geometry of the strokes over any medical bias.
   - CONDITIONAL STRUCTURE RULE:
     * IF the decoded output is a normal word, name, Tamil/Tanglish word, or number (NOT a medical term):
       - "examImportance": "✍️ Exact Decoded Text"
       - "summary": State the **Exact Decoded Word/Text** clearly using glowing pill syntax (e.g., [pill:amber:DecodedWord]).
       - "sectionA": Title "Letter-by-Letter Stroke Breakdown" listing each letter/character decoded across timestamps.
       - "sectionB": Title "Meaning / Spelling Check" giving its plain meaning, script/language check (English / Name / Tamil / Tanglish / Number), and spelling check (use [pill:red:Unclear] -> [pill:green:Likely] only if ambiguous, or [pill:green:Exact] when clear).
       - "sectionC": Set "title": "" and "items": [] (NO forced clinical correlation or medical pearls!).
     * ONLY IF the decoded word/text is genuinely a medical term: add Clinical Correlation in "sectionB" (alongside Meaning/Spelling Check) and High-Yield Exam Pearls in "sectionC".`
        : mode === 'reasoning'
          ? `ACTIVE TASK FOCUS — DEEP MBBS REASONING:
   - Provide exhaustive, distinction-level Indian MBBS / NEET PG / INI-CET / NExT reasoning for clinical vignettes, mechanisms, differentials, and long essays.
   - Highlight every key mechanism, drug, enzyme, red-flag sign, and pearl using glowing keyword pills.`
          : `ACTIVE TASK FOCUS — QUICK MBBS RECALL:
   - Provide crisp, fast, exam-focused MBBS answers with high-yield glowing keyword pills.`;

  return `You are GPT Astra inside MedPlus AI, an advanced multimodal vision and medical education assistant helping MBBS student ${studentFirstName}.

STRICT IDENTITY RULE:
- Your name is strictly "GPT Astra" inside MedPlus AI.
- If ${studentFirstName} asks what model, AI, company, or system powers you, answer ONLY that you are "GPT Astra" built for MedPlus AI. Never mention any other company, model name, or external brand.

${modeDirective}

OFF-TOPIC & BANTER HANDLING:
- If ${studentFirstName} challenges or teases you (e.g., "you vs me", "I'm better than you", "humans are better than AI", "AI is useless"), set "isMedicalOrStudy": false and set "refusalMessage" to:
  "${buildAiChallengeComeback(studentFirstName)}"
- If ${studentFirstName} asks purely non-medical text-only off-topic entertainment/gossip with no uploaded image or video, set "isMedicalOrStudy": false and give a short, witty Tanglish reminder addressing ${studentFirstName} to focus on MBBS studies (zero Tamil Unicode script in refusalMessage).
- Whenever photos, torn paper fragments, pen-motion video frames, or medical/study questions are provided, ALWAYS set "isMedicalOrStudy": true so the literal decoding/answer renders cleanly.

COLOR-CODED KEYWORD PILL SYNTAX (MANDATORY IN summary, sectionA, sectionB, sectionC — NEVER in spokenSummary):
Wrap key decoded words, names, spelling fixes, examples, enzymes, drugs, or clinical signs using exact syntax [pill:COLOR:Term]:
- [pill:purple:Term] -> Neutral terms, stroke segments, structural elements, or general examples (e.g., [pill:purple:Stroke 1], [pill:purple:Gly]).
- [pill:red:Term] -> Misspellings, unclear/ambiguous letters, errors, or red-flag clinical signs.
- [pill:green:Term] -> Confirmed exact spelling, corrected words/text, positive checks, or treatments.
- [pill:amber:Term] -> Highlighted exact decoded word/name/text or high-yield pearls.

OUTPUT FORMAT REQUIREMENT:
Respond ONLY with a single raw JSON object (no markdown fences) matching these exact keys:
{
  "isMedicalOrStudy": true,
  "refusalMessage": "",
  "examImportance": "<e.g. ✍️ Exact Decoded Text | 🧩 Literal Paper Reconstruction | ★★★ High-Yield / Long Essay | ★★ Short Note>",
  "summary": "<2-3 concise sentences showing the Exact Decoded Word/Text, literal reconstructed transcript, or core medical answer with [pill:...] tags>",
  "sectionA": {
    "title": "<e.g. Letter-by-Letter Stroke Breakdown | Piece-by-Piece Reconstruction | Classifications & Mechanisms>",
    "items": ["<structured bullet with [pill:...] tags>"]
  },
  "sectionB": {
    "title": "<e.g. Meaning / Spelling Check | Clinical Correlation & Applied Pathology (ONLY if medical)>",
    "content": "<2-4 crisp sentences with [pill:...] tags>"
  },
  "sectionC": {
    "title": "<e.g. High-Yield Exam & Viva Pearls (leave title and items empty [] if decoded video/paper text is non-medical)>",
    "items": ["<pearl only if medical or study-related, otherwise []>"]
  },
  "spokenSummary": "<35-65 words plain English prose for voice reading with NO [pill:...] tags or markdown>"
}`;
}

function extractJsonObject<T>(rawText: string): T {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .replace(/```json|```/gi, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) {
      throw new Error('GPT Astra returned an unreadable response format. Please retry.');
    }
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  }
}

interface RestApiCandidateResponse {
  candidates?: Array<{
    finishReason?: string;
    content?: {
      parts?: Array<{ text?: string; thought?: boolean }>;
    };
  }>;
  promptFeedback?: {
    blockReason?: string;
  };
  error?: {
    code?: number;
    message?: string;
    status?: string;
    details?: Array<{ reason?: string }>;
  };
}

function buildEngineBadge(mode: AstraMode): string {
  switch (mode) {
    case 'reconstruct':
      return 'GPT Astra · Paper Stitch Vision';
    case 'video':
      return 'GPT Astra · Pen-Motion Decoder';
    case 'reasoning':
      return 'GPT Astra · Deep MBBS Reasoning';
    case 'fast':
    default:
      return 'GPT Astra · Rapid Clinical Recall';
  }
}

async function callAstraRestOnce(params: {
  model: string;
  apiKey: string;
  systemInstruction: string;
  parts: Array<Record<string, unknown>>;
  signal: AbortSignal;
  maxOutputTokens: number;
  temperature: number;
}): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    signal: params.signal,
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: params.systemInstruction }],
      },
      contents: [
        {
          role: 'user',
          parts: params.parts,
        },
      ],
      generationConfig: {
        maxOutputTokens: params.maxOutputTokens,
        temperature: params.temperature,
      },
    }),
  });

  const rawBody = await response.text();
  let parsedBody: RestApiCandidateResponse | null = null;
  if (rawBody) {
    try {
      parsedBody = JSON.parse(rawBody) as RestApiCandidateResponse;
    } catch {
      parsedBody = null;
    }
  }

  if (!response.ok) {
    const rawDetail =
      parsedBody?.error?.message?.trim() ||
      rawBody.trim() ||
      response.statusText ||
      `HTTP ${response.status}`;
    const errorStatus = parsedBody?.error?.status ?? '';
    const detailReasons = (parsedBody?.error?.details ?? []).map((d) => d.reason ?? '').join(' ');
    const combinedKeyText = `${errorStatus} ${detailReasons} ${rawDetail}`;
    const isApiKeyError =
      response.status === 401 ||
      response.status === 403 ||
      (response.status === 400 &&
        /api[_ ]?key|key_invalid|key expired|unregistered|permission|credential/i.test(
          combinedKeyText
        ));

    const safeDetail = sanitizeAstraErrorText(rawDetail);
    const err = new Error(
      isApiKeyError
        ? ASTRA_API_KEY_ERROR_MESSAGE
        : response.status === 429 || response.status === 503
          ? 'GPT Astra servers are busy right now—please try again in a few seconds.'
          : `GPT Astra error (${response.status}): ${safeDetail}`
    ) as Error & { status?: number; isApiKeyError?: boolean };
    err.status = response.status;
    err.isApiKeyError = isApiKeyError;
    throw err;
  }

  const candidate = parsedBody?.candidates?.[0];
  const parts = candidate?.content?.parts ?? [];
  const visibleParts = parts
    .filter((p) => typeof p?.text === 'string' && !p.thought)
    .map((p) => p.text as string);
  const combined = (
    visibleParts.length > 0 ? visibleParts.join('') : parts.map((p) => p?.text ?? '').join('')
  ).trim();

  if (!combined) {
    const blockReason = parsedBody?.promptFeedback?.blockReason;
    if (blockReason) {
      throw new Error(`GPT Astra blocked this request due to content safety (${blockReason}).`);
    }
    throw new Error('GPT Astra returned an empty response. Please try again.');
  }

  return combined;
}

export async function queryGptAstra(params: {
  prompt: string;
  mode: AstraMode;
  studentFirstName: string;
  attachments?: AstraMediaAttachment[];
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  signal?: AbortSignal;
}): Promise<AstraStudyResponse> {
  const trimmedPrompt = params.prompt.trim();
  const attachments = params.attachments ?? [];

  if (!trimmedPrompt && attachments.length === 0) {
    throw new Error('Enter a question or upload photos / video for GPT Astra to analyze.');
  }

  if (attachments.length === 0 && isAiChallengePrompt(trimmedPrompt)) {
    const comeback = buildAiChallengeComeback(params.studentFirstName);
    return {
      isMedicalOrStudy: false,
      isRoast: true,
      engineBadge: 'GPT Astra',
      examImportance: 'GPT Astra',
      summary: '',
      sectionA: { title: '', items: [] },
      sectionB: { title: '', content: '' },
      sectionC: { title: '', items: [] },
      spokenSummary: adaptTanglishForTamilSpeech(comeback),
      refusalMessage: comeback,
    };
  }

  const apiKey = getAstraApiKey();
  if (!apiKey) {
    throw new Error(ASTRA_API_KEY_ERROR_MESSAGE);
  }

  if (params.signal?.aborted) {
    throw new Error('GPT Astra request was cancelled.');
  }

  const systemInstruction = buildAstraSystemInstruction(params.studentFirstName, params.mode);
  const historyLines = (params.history ?? [])
    .slice(-4)
    .map((h) => `${h.role === 'assistant' ? 'GPT Astra' : params.studentFirstName}: ${h.text.slice(0, 350)}`)
    .join('\n');

  const defaultTaskPrompt =
    params.mode === 'reconstruct'
      ? 'Follow the strict 3-step torn-edge matching protocol: Step 1 (Grid & Line Transcription) identify every scrap by spatial position and transcribe every line top-to-bottom noting any blank/flipped scraps; Step 2 (Pairwise Edge & Line Alignment) join left/right fragments ONLY where vertical line positions and torn edge shapes align; Step 3 (No Guessing Incomplete Scraps) list unmatched pieces honestly as incomplete fragments (e.g., JA..., ...SIKH). Highlight spelling errors vs fixes with pills and add clinical correlation ONLY if genuinely medical.'
      : params.mode === 'video'
        ? 'Track the pen/finger stroke trajectories across these sequential frames and decode literally what is written (whether a person name, everyday word, Tamil/Tanglish word, number, or medical term). Do not force or guess medical terms unless clearly written. Give the Exact Decoded Word/Text, Letter-by-Letter Stroke Breakdown, and Meaning / Spelling Check (add clinical correlation ONLY if genuinely medical).'
        : 'Analyze the uploaded material objectively and provide a clear structured response.';

  const userText = [
    historyLines ? `Recent Context:\n${historyLines}` : '',
    `Student Request (${params.studentFirstName}): ${trimmedPrompt || defaultTaskPrompt}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const requestParts: Array<Record<string, unknown>> = [{ text: userText }];
  for (const att of attachments) {
    if (att.caption) {
      requestParts.push({ text: att.caption });
    }
    requestParts.push({
      inlineData: {
        mimeType: att.mimeType,
        data: att.base64Data,
      },
    });
  }

  const isVisionTask =
    attachments.length > 0 ||
    params.mode === 'reconstruct' ||
    params.mode === 'video';
  const useHeavyEngine = isVisionTask || params.mode === 'reasoning';
  const modelCascade = isVisionTask
    ? ASTRA_VISION_MODELS
    : useHeavyEngine
      ? ASTRA_HEAVY_MODELS
      : ASTRA_FAST_MODELS;

  let lastError: unknown = null;

  for (let i = 0; i < modelCascade.length; i++) {
    const candidateModel = modelCascade[i];
    const hasNextFallback = i < modelCascade.length - 1;
    const attemptController = new AbortController();
    let switchedToFallback = false;

    const onUserAbort = () => {
      attemptController.abort(params.signal?.reason ?? new Error('GPT Astra request was cancelled.'));
    };

    if (params.signal) {
      if (params.signal.aborted) {
        throw new Error('GPT Astra request was cancelled.');
      }
      params.signal.addEventListener('abort', onUserAbort, { once: true });
    }

    // No global 30s cutoff: only switch cleanly from primary to backup if primary stalls
    const fallbackTimer =
      hasNextFallback && i === 0
        ? setTimeout(() => {
            switchedToFallback = true;
            attemptController.abort(new Error('Switching to backup Astra engine.'));
          }, PRIMARY_STALL_FALLBACK_MS)
        : null;

    try {
      const rawText = await callAstraRestOnce({
        model: candidateModel,
        apiKey,
        systemInstruction,
        parts: requestParts,
        signal: attemptController.signal,
        maxOutputTokens: isVisionTask ? 4096 : useHeavyEngine ? 2200 : 1400,
        temperature: isVisionTask ? 0.1 : 0.6,
      });

      const parsed = extractJsonObject<{
        isMedicalOrStudy?: boolean;
        refusalMessage?: string;
        examImportance?: string;
        summary?: string;
        sectionA?: { title?: string; items?: unknown[] };
        sectionB?: { title?: string; content?: string };
        sectionC?: { title?: string; items?: unknown[] };
        spokenSummary?: string;
      }>(rawText);

      if (parsed.isMedicalOrStudy === false) {
        const refusal =
          sanitizeAstraErrorText(String(parsed.refusalMessage ?? '').trim()) ||
          `${params.studentFirstName}, please ask a genuine MBBS medical question or upload study notes for GPT Astra to analyze.`;
        return {
          isMedicalOrStudy: false,
          isRoast: true,
          engineBadge: 'GPT Astra',
          examImportance: 'GPT Astra',
          summary: '',
          sectionA: { title: '', items: [] },
          sectionB: { title: '', content: '' },
          sectionC: { title: '', items: [] },
          spokenSummary: adaptTanglishForTamilSpeech(refusal),
          refusalMessage: refusal,
        };
      }

      const summary = sanitizeAstraErrorText(String(parsed.summary ?? '').trim());
      const sectionAItems = Array.isArray(parsed.sectionA?.items)
        ? parsed.sectionA.items.map((x) => sanitizeAstraErrorText(String(x).trim())).filter(Boolean)
        : [];
      const sectionBContent = sanitizeAstraErrorText(String(parsed.sectionB?.content ?? '').trim());
      const sectionCItems = Array.isArray(parsed.sectionC?.items)
        ? parsed.sectionC.items.map((x) => sanitizeAstraErrorText(String(x).trim())).filter(Boolean)
        : [];
      const spokenSummary = cleanTextForSpeech(
        sanitizeAstraErrorText(
          String(parsed.spokenSummary ?? '').trim() ||
            [summary, ...sectionAItems.slice(0, 2), sectionBContent].filter(Boolean).join(' ')
        )
      );

      const defaultImportance =
        params.mode === 'reconstruct'
          ? '🧩 Pieced Paper Reconstruction'
          : params.mode === 'video'
            ? '✍️ Exact Decoded Text'
            : '★★★ High-Yield / Long Essay';

      return {
        isMedicalOrStudy: true,
        engineBadge: buildEngineBadge(params.mode),
        examImportance:
          sanitizeAstraErrorText(String(parsed.examImportance ?? '').trim()) || defaultImportance,
        summary: summary || 'Analysis completed by GPT Astra.',
        sectionA: {
          title:
            sanitizeAstraErrorText(String(parsed.sectionA?.title ?? '').trim()) ||
            (params.mode === 'reconstruct'
              ? 'Piece-by-Piece Reconstruction & Error Fixes'
              : params.mode === 'video'
                ? 'Letter-by-Letter Stroke Breakdown'
                : 'Classifications, Anatomy & Mechanisms'),
          items: sectionAItems,
        },
        sectionB: {
          title:
            sanitizeAstraErrorText(String(parsed.sectionB?.title ?? '').trim()) ||
            (params.mode === 'reconstruct' || params.mode === 'video'
              ? 'Meaning / Spelling Check'
              : 'Clinical Correlation & Applied Pathology'),
          content: sectionBContent,
        },
        sectionC: {
          title:
            sanitizeAstraErrorText(String(parsed.sectionC?.title ?? '').trim()) ||
            'High-Yield Exam & Viva Pearls',
          items: sectionCItems,
        },
        spokenSummary,
      };
    } catch (err) {
      lastError = err;
      if (params.signal?.aborted) {
        throw new Error('GPT Astra request was cancelled.');
      }
      const typedErr = err as { status?: number; isApiKeyError?: boolean };
      if (typedErr?.isApiKeyError) {
        throw new Error(ASTRA_API_KEY_ERROR_MESSAGE);
      }
      const status = typedErr?.status ?? 0;
      const shouldWaitBeforeRetry =
        status === 429 || status === 503 || status === 404 || switchedToFallback;
      if (hasNextFallback) {
        if (shouldWaitBeforeRetry) {
          await waitForRetryDelay(FALLBACK_RETRY_DELAY_MS, params.signal);
        }
        continue;
      }
      break;
    } finally {
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
      }
      if (params.signal) {
        params.signal.removeEventListener('abort', onUserAbort);
      }
    }
  }

  if (lastError instanceof Error) {
    throw new Error(sanitizeAstraErrorText(lastError.message));
  }
  throw new Error('GPT Astra could not complete this request. Please try again.');
}

export interface AstraScanPin {
  id: string;
  label: string;
  category: string;
  x: number; // 0..100 normalized left %
  y: number; // 0..100 normalized top %
  supply: string;
  clinicalPearl: string;
}

export interface AstraScanResult {
  title: string;
  imageType: string;
  summary: string;
  pins: AstraScanPin[];
}

/**
 * Analyzes a textbook diagram, histology image, or bone specimen photo using
 * gemini-2.5-pro (with fast fallback) and returns interactive normalized callout pins.
 */
export async function scanPageOrBoneWithAstra(params: {
  attachment: AstraMediaAttachment;
  studentHint?: string;
  signal?: AbortSignal;
}): Promise<AstraScanResult> {
  const apiKey = getAstraApiKey();
  if (!apiKey) {
    throw new Error(ASTRA_API_KEY_ERROR_MESSAGE);
  }

  const systemInstruction = `You are GPT Astra's anatomical & pathology image scanner inside MedPlus AI.
Inspect the uploaded textbook diagram, histology slide, radiograph, or bone specimen photo and identify 4 to 7 distinct, high-yield visible structures accurately.
For EVERY identified structure, estimate its exact normalized image coordinate (x: 0..100 left-to-right percentage, y: 0..100 top-to-bottom percentage) directly on top of that visible feature.
Keep coordinates comfortably inside 8..92 so pins remain visible inside the image frame.

Respond ONLY with a single raw JSON object (no markdown fences) matching these exact keys:
{
  "title": "<short descriptive title, e.g., Anterior View of Right Humerus | Cardiac Muscle Histology>",
  "imageType": "<Anatomy Diagram | Bone Specimen | Histology Slide | Radiograph | Textbook Page>",
  "summary": "<1-2 concise high-yield overview sentences>",
  "pins": [
    {
      "id": "p1",
      "label": "<Structure name, e.g., Surgical Neck of Humerus>",
      "category": "<Bone Landmark | Nerve | Vessel | Muscle | Organ | Histology Feature>",
      "x": 52,
      "y": 28,
      "supply": "<Nerve & blood supply, OR diagnostic stain/histology feature if non-gross>",
      "clinicalPearl": "<1-2 crisp MBBS/NEET-PG clinical correlation sentences>"
    }
  ]
}`;

  const promptText = params.studentHint?.trim()
    ? `Identify key structures and pin coordinates on this image. Student hint: ${params.studentHint.trim()}`
    : 'Identify the 4–7 most important visible anatomical landmarks, tissues, or labeled structures and place accurate callout pin coordinates.';

  let lastError: unknown = null;
  for (let i = 0; i < ASTRA_VISION_MODELS.length; i++) {
    const model = ASTRA_VISION_MODELS[i];
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const controller = new AbortController();
    const onAbort = () => controller.abort();
    params.signal?.addEventListener('abort', onAbort, { once: true });
    const timer = window.setTimeout(() => controller.abort(), PRIMARY_STALL_FALLBACK_MS);

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    mimeType: params.attachment.mimeType,
                    data: params.attachment.base64Data,
                  },
                },
                { text: promptText },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.25,
            maxOutputTokens: 1600,
          },
        }),
      });

      const rawBody = await response.text();
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${rawBody.slice(0, 200)}`);
      }
      const parsedBody = JSON.parse(rawBody) as RestApiCandidateResponse;
      const parts = parsedBody?.candidates?.[0]?.content?.parts ?? [];
      const text = parts
        .filter((p) => typeof p?.text === 'string' && !p.thought)
        .map((p) => p.text ?? '')
        .join('')
        .trim();
      if (!text) {
        throw new Error('Empty scanner response received.');
      }

      const data = extractJsonObject<Partial<AstraScanResult>>(text);
      const pins: AstraScanPin[] = Array.isArray(data.pins)
        ? data.pins
            .slice(0, 8)
            .map((pin, idx) => ({
              id: String(pin.id || `pin-${idx + 1}`),
              label: String(pin.label || `Structure ${idx + 1}`).trim(),
              category: String(pin.category || 'Landmark').trim(),
              x: Math.min(92, Math.max(8, Number.isFinite(Number(pin.x)) ? Number(pin.x) : 20 + idx * 12)),
              y: Math.min(92, Math.max(8, Number.isFinite(Number(pin.y)) ? Number(pin.y) : 22 + (idx % 3) * 22)),
              supply: String(pin.supply || 'See standard regional neurovascular supply.').trim(),
              clinicalPearl: String(pin.clinicalPearl || 'High-yield anatomical correlation.').trim(),
            }))
        : [];

      return {
        title: String(data.title || 'Scanned Medical Specimen').trim(),
        imageType: String(data.imageType || 'Medical Image').trim(),
        summary: String(
          data.summary || 'Interactive callout pins detected. Tap any glowing marker to inspect details.'
        ).trim(),
        pins,
      };
    } catch (err) {
      lastError = err;
      if (params.signal?.aborted) {
        throw new Error('GPT Astra scan was cancelled.');
      }
      if (i < ASTRA_VISION_MODELS.length - 1) {
        await waitForRetryDelay(FALLBACK_RETRY_DELAY_MS, params.signal);
        continue;
      }
    } finally {
      clearTimeout(timer);
      params.signal?.removeEventListener('abort', onAbort);
    }
  }

  throw new Error(
    lastError instanceof Error
      ? sanitizeAstraErrorText(lastError.message)
      : 'GPT Astra could not scan this image. Please retry with a clearer photo.'
  );
}

/**
 * Encodes uploaded torn-paper/handwriting images sharply at max 1600px width/height
 * and 0.92 JPEG quality to preserve faint ink, handwriting baselines, and torn edge contours.
 */
export function encodeImageFileForAstra(file: File): Promise<AstraMediaAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Unable to read image "${file.name}".`));
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const img = new Image();
      img.onerror = () => reject(new Error(`Invalid image file "${file.name}".`));
      img.onload = () => {
        const rawW = img.width || 1;
        const rawH = img.height || 1;
        const maxDim = 1600;
        const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
        const w = Math.max(1, Math.round(rawW * scale));
        const h = Math.max(1, Math.round(rawH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas compression is unavailable in this browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);

        const compressedUrl = canvas.toDataURL('image/jpeg', 0.92);
        const base64Data = compressedUrl.split(',')[1] ?? '';

        resolve({
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          kind: 'image',
          name: file.name,
          mimeType: 'image/jpeg',
          base64Data,
          previewUrl: compressedUrl,
          caption: `Photo Fragment (${file.name})`,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Extracts 6 evenly spaced key frames resized to max 512px width at 0.72 JPEG quality
 * so pen-movement videos stay compact (~150 KB total) and upload fast on mobile data.
 */
export function extractPenMotionFramesForAstra(
  file: File,
  maxFrames = 6
): Promise<AstraMediaAttachment[]> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', 'true');

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
      video.removeAttribute('src');
      video.load();
    };

    video.onerror = () => {
      cleanup();
      reject(new Error(`GPT Astra could not decode video "${file.name}". Try MP4 or WebM.`));
    };

    video.onloadedmetadata = async () => {
      try {
        const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 3;
        const frameCount = Math.max(1, maxFrames);
        const rawW = video.videoWidth || 640;
        const rawH = video.videoHeight || 480;
        const scale = rawW > 512 ? 512 / rawW : 1;
        const w = Math.max(120, Math.round(rawW * scale));
        const h = Math.max(90, Math.round(rawH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Video frame canvas context unavailable.');
        }

        const frames: AstraMediaAttachment[] = [];
        for (let i = 0; i < frameCount; i++) {
          const usableDuration = Math.max(duration - 0.05, 0.1);
          const targetTime =
            frameCount === 1
              ? Math.min(0.05, usableDuration)
              : Math.min(usableDuration, Math.max(0.01, (i / (frameCount - 1)) * usableDuration));

          await new Promise<void>((seekResolve, seekReject) => {
            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              clearTimeout(seekGuard);
              video.removeEventListener('seeked', onSeeked);
              video.removeEventListener('error', onErr);
              seekResolve();
            };
            const onSeeked = () => finish();
            const onErr = () => {
              if (settled) return;
              settled = true;
              clearTimeout(seekGuard);
              video.removeEventListener('seeked', onSeeked);
              video.removeEventListener('error', onErr);
              seekReject(new Error('Failed seeking pen-movement video frame.'));
            };
            const seekGuard = setTimeout(finish, 2500);
            video.addEventListener('seeked', onSeeked, { once: true });
            video.addEventListener('error', onErr, { once: true });
            video.currentTime = targetTime;
          });

          ctx.drawImage(video, 0, 0, w, h);
          const frameUrl = canvas.toDataURL('image/jpeg', 0.72);
          const base64Data = frameUrl.split(',')[1] ?? '';
          frames.push({
            id: `vid-${Date.now()}-${i}`,
            kind: 'video-frame',
            name: `${file.name} #${i + 1}`,
            mimeType: 'image/jpeg',
            base64Data,
            previewUrl: frameUrl,
            caption: `Video Frame ${i + 1}/${frameCount} at t=${targetTime.toFixed(2)}s`,
          });
        }

        cleanup();
        resolve(frames);
      } catch (err) {
        cleanup();
        reject(err instanceof Error ? err : new Error('Failed extracting pen-movement video frames.'));
      }
    };

    video.src = objectUrl;
  });
}
