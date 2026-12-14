import { GoogleGenAI, Type } from '@google/genai';

declare const process: {
  env: {
    VITE_GEMINI_API_KEY?: string;
    GEMINI_API_KEY?: string;
  };
};

export { Type as GeminiSchemaType };

export const GEMINI_MODEL_CASCADE = [
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
  'gemini-2.5-pro',
] as const;

export type GeminiModelName = (typeof GEMINI_MODEL_CASCADE)[number];

export interface GeminiClientCallOptions {
  contents: unknown;
  systemInstruction: string;
  responseSchema?: Record<string, unknown>;
  models?: readonly string[];
  retryPrimaryDelayMs?: number;
}

export interface GeminiClientJsonResult<T> {
  data: T;
  modelUsed: string;
  fallbackUsed: boolean;
}

export interface GeminiErrorInfo {
  status: number;
  message: string;
  kind: 'busy' | 'not_found' | 'auth' | 'bad_request' | 'offline' | 'other';
}

export function getGeminiApiKey(): string {
  const raw =
    import.meta.env.VITE_GEMINI_API_KEY ||
    process.env.VITE_GEMINI_API_KEY ||
    process.env.GEMINI_API_KEY ||
    '';
  const cleaned = String(raw).trim();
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
      message:
        err instanceof Error && err.message.trim()
          ? err.message.trim()
          : 'You appear to be offline. Please check your internet connection.',
      kind: 'offline',
    };
  }

  const record =
    err && typeof err === 'object'
      ? (err as { status?: unknown; code?: unknown; statusCode?: unknown; message?: unknown })
      : {};

  let status = Number(record.status ?? record.code ?? record.statusCode ?? 0);
  if (!Number.isFinite(status)) status = 0;

  let rawMessage =
    err instanceof Error
      ? err.message
      : typeof record.message === 'string'
        ? record.message
        : String(err ?? '');
  rawMessage = rawMessage.trim();

  let cleanMessage = rawMessage;
  let apiStatusText = '';

  // Unwrap JSON error payloads embedded in SDK error.message (e.g. {"error":{"code":403,"message":"..."}})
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
      // Keep original rawMessage if not parseable JSON
    }
  }

  if (status === 0) {
    const statusMatch = rawMessage.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    if (statusMatch) {
      status = Number(statusMatch[1]);
    }
  }

  const combined = `${apiStatusText} ${cleanMessage} ${rawMessage}`;

  if (
    status === 503 ||
    status === 429 ||
    /RESOURCE_EXHAUSTED|UNAVAILABLE|rate[- ]?limit|too many requests|quota exceeded|overloaded/i.test(
      combined
    )
  ) {
    return {
      status: status || 503,
      message: cleanMessage || rawMessage || 'Gemini API rate limit or service unavailable.',
      kind: 'busy',
    };
  }

  if (status === 404 || /\bNOT_FOUND\b|not found for API version|is not found/i.test(combined)) {
    return {
      status: status || 404,
      message: formatWithStatus(status || 404, apiStatusText, cleanMessage),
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
      message: formatWithStatus(status || 403, apiStatusText, cleanMessage),
      kind: 'auth',
    };
  }

  if (status === 400 || /\bINVALID_ARGUMENT\b/i.test(combined)) {
    return {
      status: status || 400,
      message: formatWithStatus(status || 400, apiStatusText, cleanMessage),
      kind: 'bad_request',
    };
  }

  if (/Failed to fetch|NetworkError|Load failed|ERR_INTERNET_DISCONNECTED/i.test(combined)) {
    return {
      status,
      message: cleanMessage || 'Network error while contacting Gemini API.',
      kind: 'offline',
    };
  }

  return {
    status,
    message:
      formatWithStatus(status, apiStatusText, cleanMessage) ||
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
  if (info.kind === 'not_found') return { retryable: true, category: 'not_found' };
  if (info.kind === 'auth') return { retryable: false, category: 'auth' };
  if (info.kind === 'offline') return { retryable: false, category: 'offline' };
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

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
  const cleanBase = baseInstruction.trim() || 'You are a helpful medical science assistant.';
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

export async function generateGeminiJson<T>(
  options: GeminiClientCallOptions
): Promise<GeminiClientJsonResult<T>> {
  const apiKey = requireGeminiApiKey();
  const promptText = normalizePromptContents(options.contents);
  const effectiveSystemInstruction = buildEffectiveSystemInstruction(
    options.systemInstruction,
    options.responseSchema
  );

  const ai = new GoogleGenAI({ apiKey });
  const cascade =
    options.models && options.models.length > 0 ? options.models : GEMINI_MODEL_CASCADE;
  const retryDelay = options.retryPrimaryDelayMs ?? 2000;

  let lastError: unknown = null;

  for (let i = 0; i < cascade.length; i++) {
    const candidateModel = cascade[i];
    const maxAttempts = i === 0 && retryDelay > 0 ? 2 : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: candidateModel,
          contents: promptText,
          config: {
            systemInstruction: effectiveSystemInstruction,
          },
        });

        const rawText = (response.text ?? '').trim();
        if (!rawText) {
          throw new Error(`Empty response returned by ${candidateModel}.`);
        }

        const parsed = extractJsonText<T>(rawText);
        return {
          data: parsed,
          modelUsed: candidateModel,
          fallbackUsed: i > 0 || attempt > 0,
        };
      } catch (err) {
        lastError = err;
        const info = extractGeminiErrorInfo(err);

        // Only 503/429 triggers the 2-second busy retry; 404 falls back immediately to next model.
        if (info.kind === 'busy') {
          if (attempt < maxAttempts - 1) {
            await delayMs(retryDelay);
            continue;
          }
          break;
        }

        if (info.kind === 'not_found') {
          break;
        }

        // For 400, 403, 401, network errors, or any other concrete failure, surface the exact error immediately.
        throw new Error(formatGeminiClientError(err));
      }
    }
  }

  throw new Error(formatGeminiClientError(lastError));
}
