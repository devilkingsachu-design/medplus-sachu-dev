declare const process: {
  env: {
    VITE_GEMINI_API_KEY?: string;
    GEMINI_API_KEY?: string;
  };
};

export enum GeminiSchemaType {
  TYPE_UNSPECIFIED = 'TYPE_UNSPECIFIED',
  STRING = 'STRING',
  NUMBER = 'NUMBER',
  INTEGER = 'INTEGER',
  BOOLEAN = 'BOOLEAN',
  ARRAY = 'ARRAY',
  OBJECT = 'OBJECT',
  NULL = 'NULL',
}

export const GEMINI_MODEL_CASCADE = [
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
] as const;

export type GeminiModelName = (typeof GEMINI_MODEL_CASCADE)[number];

export interface GeminiClientCallOptions {
  contents: unknown;
  systemInstruction: string;
  responseSchema?: Record<string, unknown>;
  models?: readonly string[];
  retryDelayMs?: number;
  maxRetriesPerModel?: number;
  timeoutMs?: number;
  maxOutputTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
}

export interface GeminiClientJsonResult<T> {
  data: T;
  modelUsed: string;
  fallbackUsed: boolean;
}

export interface GeminiErrorInfo {
  status: number;
  message: string;
  kind: 'busy' | 'not_found' | 'auth' | 'bad_request' | 'network' | 'other';
}

class GeminiHttpError extends Error {
  status: number;
  statusText: string;

  constructor(status: number, statusText: string, message: string) {
    super(message);
    this.name = 'GeminiHttpError';
    this.status = status;
    this.statusText = statusText;
  }
}

export function getGeminiApiKey(): string {
  const raw =
    import.meta.env.VITE_GEMINI_API_KEY ||
    process.env.VITE_GEMINI_API_KEY ||
    process.env.GEMINI_API_KEY ||
    '';
  const cleaned = String(raw).replace(/\s+/g, '').replace(/^['"]|['"]$/g, '').trim();
  if (!cleaned || cleaned === 'MY_GEMINI_API_KEY') {
    return '';
  }
  return cleaned;
}

export function requireGeminiApiKey(): string {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error(
      'Gemini API key is missing. Add VITE_GEMINI_API_KEY in your environment settings and redeploy.'
    );
  }
  return apiKey;
}

export function extractGeminiErrorInfo(err: unknown): GeminiErrorInfo {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      status: 0,
      message: 'You appear to be offline. Please check your internet connection.',
      kind: 'network',
    };
  }

  const record =
    err && typeof err === 'object'
      ? (err as {
          status?: unknown;
          code?: unknown;
          statusCode?: unknown;
          statusText?: unknown;
          message?: unknown;
        })
      : {};

  let status = Number(record.status ?? record.code ?? record.statusCode ?? 0);
  if (!Number.isFinite(status)) status = 0;
  const statusText = typeof record.statusText === 'string' ? record.statusText.trim() : '';

  let rawMessage =
    err instanceof Error
      ? err.message
      : typeof record.message === 'string'
        ? record.message
        : String(err ?? '');
  rawMessage = rawMessage.trim();

  let cleanMessage = rawMessage;
  let apiStatusText = '';

  const jsonStart = rawMessage.indexOf('{');
  if (jsonStart !== -1) {
    const candidateJson = rawMessage.slice(jsonStart);
    try {
      const parsed = JSON.parse(candidateJson) as {
        error?: { code?: unknown; message?: unknown; status?: unknown };
        message?: unknown;
      };
      if (parsed && typeof parsed === 'object') {
        if (parsed.error && typeof parsed.error === 'object') {
          const innerCode = Number(parsed.error.code ?? 0);
          if (innerCode > 0 && status === 0) status = innerCode;
          if (typeof parsed.error.status === 'string') {
            apiStatusText = parsed.error.status.trim();
          }
          if (typeof parsed.error.message === 'string' && parsed.error.message.trim()) {
            cleanMessage = parsed.error.message.trim();
          }
        } else if (typeof parsed.message === 'string' && parsed.message.trim()) {
          cleanMessage = parsed.message.trim();
        }
      }
    } catch {
      // Keep original message if not parseable JSON
    }
  }

  if (status === 0) {
    const statusMatch = rawMessage.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    if (statusMatch) {
      status = Number(statusMatch[1]);
    }
  }

  const combined = `${apiStatusText} ${statusText} ${cleanMessage} ${rawMessage}`;

  if (
    status === 503 ||
    status === 429 ||
    /RESOURCE_EXHAUSTED|UNAVAILABLE|rate[- ]?limit|too many requests|quota exceeded|overloaded/i.test(
      combined
    )
  ) {
    return {
      status: status || 503,
      message: formatWithStatus(status || 503, apiStatusText || statusText, cleanMessage),
      kind: 'busy',
    };
  }

  if (
    (err instanceof DOMException && err.name === 'AbortError') ||
    (err && typeof err === 'object' && (err as { name?: unknown }).name === 'AbortError') ||
    /timed out|aborted/i.test(combined)
  ) {
    return {
      status: 408,
      message:
        cleanMessage && /timed out/i.test(cleanMessage)
          ? cleanMessage
          : 'MedPlus AI request timed out after 20 seconds. Please check your connection and try again.',
      kind: 'network',
    };
  }

  if (
    err instanceof TypeError ||
    /Failed to fetch|NetworkError|Load failed|ERR_INTERNET_DISCONNECTED|network request failed/i.test(
      combined
    )
  ) {
    return {
      status,
      message: cleanMessage || 'Failed to fetch from Gemini API. Check network connectivity.',
      kind: 'network',
    };
  }

  if (status === 404 || /\bNOT_FOUND\b|not found for API version|is not found/i.test(combined)) {
    return {
      status: status || 404,
      message: formatWithStatus(status || 404, apiStatusText || statusText, cleanMessage),
      kind: 'not_found',
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    /PERMISSION_DENIED|API_KEY_INVALID|API key not valid|referer.*blocked|unauthorized/i.test(
      combined
    )
  ) {
    return {
      status: status || 403,
      message: formatWithStatus(status || 403, apiStatusText || statusText, cleanMessage),
      kind: 'auth',
    };
  }

  if (status === 400 || /\bINVALID_ARGUMENT\b/i.test(combined)) {
    return {
      status: status || 400,
      message: formatWithStatus(status || 400, apiStatusText || statusText, cleanMessage),
      kind: 'bad_request',
    };
  }

  return {
    status,
    message:
      formatWithStatus(status, apiStatusText || statusText, cleanMessage) ||
      'Unexpected error while calling Gemini API.',
    kind: 'other',
  };
}

function formatWithStatus(status: number, apiStatusText: string, message: string): string {
  const trimmed = message.trim();
  if (!trimmed) {
    return status ? `Gemini API error (${status}${apiStatusText ? ` ${apiStatusText}` : ''})` : '';
  }
  if (status > 0 && !trimmed.includes(String(status))) {
    const tag = apiStatusText ? `${status} ${apiStatusText}` : `${status}`;
    return `Gemini error (${tag}): ${trimmed}`;
  }
  return trimmed;
}

export function classifyGeminiClientError(err: unknown): {
  retryable: boolean;
  category: 'busy' | 'not_found' | 'auth' | 'offline' | 'validation' | 'other';
} {
  const info = extractGeminiErrorInfo(err);
  if (info.kind === 'busy') return { retryable: true, category: 'busy' };
  if (info.kind === 'network') return { retryable: true, category: 'offline' };
  if (info.kind === 'not_found') return { retryable: true, category: 'not_found' };
  if (info.kind === 'auth') return { retryable: false, category: 'auth' };
  if (info.kind === 'bad_request') return { retryable: false, category: 'validation' };
  return { retryable: false, category: 'other' };
}

export function formatGeminiClientError(err: unknown): string {
  const info = extractGeminiErrorInfo(err);
  if (info.kind === 'busy') {
    return 'MedPlus AI servers are busy right now—please try again in a few seconds.';
  }
  return info.message || 'Unable to complete Gemini request.';
}

function delayMs(ms: number, signal?: AbortSignal, timeoutSeconds = 20): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(
      new Error(`MedPlus AI request timed out after ${timeoutSeconds} seconds.`)
    );
  }
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error(`MedPlus AI request timed out after ${timeoutSeconds} seconds.`));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function normalizePromptContents(contents: unknown): string {
  if (typeof contents === 'string') {
    const trimmed = contents.trim();
    if (!trimmed) {
      throw new Error('Prompt cannot be empty.');
    }
    return trimmed;
  }

  if (Array.isArray(contents)) {
    const lines: string[] = [];
    for (const item of contents) {
      if (typeof item === 'string') {
        const s = item.trim();
        if (s) lines.push(s);
      } else if (item && typeof item === 'object') {
        const rec = item as { role?: unknown; text?: unknown; parts?: unknown };
        const rolePrefix =
          typeof rec.role === 'string' && rec.role.trim()
            ? `${rec.role === 'model' ? 'Assistant' : 'User'}: `
            : '';
        if (typeof rec.text === 'string' && rec.text.trim()) {
          lines.push(`${rolePrefix}${rec.text.trim()}`);
        } else if (Array.isArray(rec.parts)) {
          const partTexts = rec.parts
            .map((p) =>
              p && typeof p === 'object' && typeof (p as { text?: unknown }).text === 'string'
                ? (p as { text: string }).text.trim()
                : ''
            )
            .filter(Boolean);
          if (partTexts.length > 0) {
            lines.push(`${rolePrefix}${partTexts.join('\n')}`);
          }
        }
      }
    }
    const joined = lines.join('\n\n').trim();
    if (!joined) {
      throw new Error('Prompt cannot be empty.');
    }
    return joined;
  }

  throw new Error('Invalid prompt content provided to Gemini client.');
}

function describeSchemaValue(schema: Record<string, unknown>, depth = 0): unknown {
  if (depth > 4) return 'value';
  const rawType = String(schema.type ?? '').toUpperCase();
  if (rawType === 'OBJECT' || schema.properties) {
    const props = (schema.properties ?? {}) as Record<string, Record<string, unknown>>;
    const out: Record<string, unknown> = {};
    for (const [key, propSchema] of Object.entries(props)) {
      out[key] = describeSchemaValue(propSchema, depth + 1);
    }
    return out;
  }
  if (rawType === 'ARRAY' || schema.items) {
    const itemSchema = (schema.items ?? {}) as Record<string, unknown>;
    return [describeSchemaValue(itemSchema, depth + 1)];
  }
  if (rawType === 'BOOLEAN') return true;
  if (rawType === 'INTEGER' || rawType === 'NUMBER') return 0;
  const desc = typeof schema.description === 'string' ? schema.description.trim() : '';
  return desc ? `<string: ${desc.slice(0, 120)}>` : '<string>';
}

function buildEffectiveSystemInstruction(
  baseInstruction: string,
  responseSchema?: Record<string, unknown>
): string {
  const cleanBase =
    baseInstruction.trim() ||
    'You are a helpful, accurate AI assistant. Answer all questions clearly across MBBS medicine, science, general knowledge, coding, daily tasks, casual chat, and Tamil/Tanglish with zero roasts or refusals.';
  if (!responseSchema) {
    return cleanBase;
  }
  const shape = JSON.stringify(describeSchemaValue(responseSchema), null, 2);
  return `${cleanBase}

RESPONSE FORMAT REQUIREMENT:
Respond ONLY with a single valid raw JSON object (no markdown fences, no commentary outside the JSON) matching these exact keys and types:
${shape}`;
}

function extractJsonText<T>(rawText: string): T {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .replace(/```json|```/gi, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
      throw new Error('Gemini returned an unreadable JSON format. Please retry.');
    }
    const slice = cleaned.slice(firstBrace, lastBrace + 1);
    return JSON.parse(slice) as T;
  }
}

interface GeminiRestResponse {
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
  };
}

async function callGeminiRestOnce(
  model: string,
  apiKey: string,
  promptText: string,
  systemInstruction: string,
  signal: AbortSignal,
  maxOutputTokens: number,
  temperature: number
): Promise<string> {
  const cleanModel = model.replace(/^models\//i, '').trim();
  const safeEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    cleanModel
  )}:generateContent`;
  const url = `${safeEndpoint}?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    signal,
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: promptText }],
        },
      ],
      generationConfig: {
        maxOutputTokens,
        temperature,
      },
    }),
  });

  const rawBody = await response.text();
  let parsedBody: GeminiRestResponse | null = null;
  if (rawBody) {
    try {
      parsedBody = JSON.parse(rawBody) as GeminiRestResponse;
    } catch {
      parsedBody = null;
    }
  }

  if (!response.ok) {
    const detail =
      parsedBody?.error?.message?.trim() ||
      rawBody.trim() ||
      response.statusText ||
      `HTTP ${response.status}`;
    const apiStatus = parsedBody?.error?.status?.trim() || response.statusText || '';

    console.error('[GeminiClient] HTTP error', {
      endpoint: safeEndpoint,
      model,
      status: response.status,
      statusText: response.statusText,
      apiStatus,
      detail,
    });

    throw new GeminiHttpError(
      response.status,
      apiStatus,
      `HTTP ${response.status}${apiStatus ? ` (${apiStatus})` : ''}: ${detail}`
    );
  }

  const candidate = parsedBody?.candidates?.[0];
  const parts = candidate?.content?.parts ?? [];
  const textParts = parts
    .filter((p) => typeof p?.text === 'string' && !p.thought)
    .map((p) => p.text as string);
  const combinedText = (
    textParts.length > 0
      ? textParts.join('')
      : parts.map((p) => p?.text ?? '').join('')
  ).trim();

  if (!combinedText) {
    const blockReason = parsedBody?.promptFeedback?.blockReason;
    const finishReason = candidate?.finishReason;
    console.warn('[GeminiClient] Empty candidate text', {
      endpoint: safeEndpoint,
      model,
      blockReason,
      finishReason,
    });
    if (blockReason) {
      throw new Error(`Request was blocked by safety filters (${blockReason}).`);
    }
    throw new Error(`Empty response returned by ${model}${finishReason ? ` (${finishReason})` : ''}.`);
  }

  return combinedText;
}

export async function generateGeminiJson<T>(
  options: GeminiClientCallOptions
): Promise<GeminiClientJsonResult<T>> {
  const apiKey = requireGeminiApiKey();
  const promptText = normalizePromptContents(options.contents);
  const effectiveSystemInstruction = buildEffectiveSystemInstruction(
    options.systemInstruction,
    options.responseSchema
  );

  const cascade =
    options.models && options.models.length > 0 ? options.models : GEMINI_MODEL_CASCADE;
  const retryDelayMs = options.retryDelayMs ?? 500;
  const maxRetriesPerModel = options.maxRetriesPerModel ?? 1;
  const timeoutMs = options.timeoutMs ?? 20000;
  const timeoutSeconds = Math.max(1, Math.round(timeoutMs / 1000));
  const maxOutputTokens = options.maxOutputTokens ?? 700;
  const temperature = options.temperature ?? 0.7;

  const masterController = new AbortController();
  let timedOut = false;
  const deadline = Date.now() + timeoutMs;

  const timeoutId = setTimeout(() => {
    timedOut = true;
    masterController.abort(
      new Error(`MedPlus AI request timed out after ${timeoutSeconds} seconds.`)
    );
  }, timeoutMs);

  const onExternalAbort = () => {
    masterController.abort(
      options.signal?.reason ?? new Error('MedPlus AI request was cancelled.')
    );
  };

  if (options.signal) {
    if (options.signal.aborted) {
      clearTimeout(timeoutId);
      throw new Error(`MedPlus AI request timed out after ${timeoutSeconds} seconds.`);
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  let lastError: unknown = null;

  try {
    for (let i = 0; i < cascade.length; i++) {
      const candidateModel = cascade[i];
      const maxAttempts = 1 + maxRetriesPerModel;

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        if (masterController.signal.aborted) {
          throw new Error(
            timedOut
              ? `MedPlus AI request timed out after ${timeoutSeconds} seconds. Please check your connection and try again.`
              : 'MedPlus AI request was cancelled.'
          );
        }

        try {
          const rawText = await callGeminiRestOnce(
            candidateModel,
            apiKey,
            promptText,
            effectiveSystemInstruction,
            masterController.signal,
            maxOutputTokens,
            temperature
          );
          const parsed = extractJsonText<T>(rawText);
          return {
            data: parsed,
            modelUsed: candidateModel,
            fallbackUsed: i > 0 || attempt > 0,
          };
        } catch (err) {
          lastError = err;

          if (masterController.signal.aborted) {
            throw new Error(
              timedOut
                ? `MedPlus AI request timed out after ${timeoutSeconds} seconds. Please check your connection and try again.`
                : 'MedPlus AI request was cancelled.'
            );
          }

          const info = extractGeminiErrorInfo(err);

          console.warn('[GeminiClient] Attempt failed', {
            model: candidateModel,
            attempt: attempt + 1,
            maxAttempts,
            kind: info.kind,
            status: info.status,
            message: info.message,
          });

          const remainingMs = deadline - Date.now();
          if (info.kind === 'network' || info.kind === 'busy') {
            if (attempt < maxAttempts - 1 && remainingMs > retryDelayMs + 1500) {
              await delayMs(retryDelayMs, masterController.signal, timeoutSeconds);
              continue;
            }
            break;
          }

          if (info.kind === 'not_found') {
            break;
          }

          throw new Error(formatGeminiClientError(err));
        }
      }
    }

    throw new Error(formatGeminiClientError(lastError));
  } finally {
    clearTimeout(timeoutId);
    if (options.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}
