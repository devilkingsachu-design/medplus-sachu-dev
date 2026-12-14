import { GoogleGenAI, Type } from '@google/genai';

declare const process: {
  env: {
    VITE_GEMINI_API_KEY?: string;
    GEMINI_API_KEY?: string;
  };
};

export { Type as GeminiSchemaType };

export const GEMINI_MODEL_CASCADE = [
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview',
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
      'Gemini API key is missing. Please add VITE_GEMINI_API_KEY (or GEMINI_API_KEY) in your Vercel/environment settings and redeploy.'
    );
  }
  return apiKey;
}

export function classifyGeminiClientError(err: unknown): {
  retryable: boolean;
  category: 'busy' | 'auth' | 'offline' | 'validation' | 'other';
} {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { retryable: false, category: 'offline' };
  }

  const record =
    err && typeof err === 'object'
      ? (err as { status?: unknown; code?: unknown; message?: unknown })
      : {};
  const statusNum = Number(record.status ?? record.code ?? 0);
  const rawMsg =
    err instanceof Error
      ? err.message
      : typeof record.message === 'string'
        ? record.message
        : String(err ?? '');

  if (
    statusNum === 404 ||
    statusNum === 429 ||
    statusNum === 503 ||
    statusNum === 502 ||
    statusNum === 504 ||
    /404|NOT_FOUND|not found for API version|503|429|502|504|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|quota|rate[- ]?limit|too many requests|temporarily unavailable/i.test(
      rawMsg
    )
  ) {
    return { retryable: true, category: 'busy' };
  }

  if (
    statusNum === 401 ||
    statusNum === 403 ||
    /API_KEY_INVALID|PERMISSION_DENIED|API key not valid|unauthorized/i.test(rawMsg)
  ) {
    return { retryable: false, category: 'auth' };
  }

  if (/Failed to fetch|NetworkError|Load failed|ERR_INTERNET_DISCONNECTED|network/i.test(rawMsg)) {
    return { retryable: true, category: 'offline' };
  }

  if (/between 1 and 2000 characters|Gemini API key is missing/i.test(rawMsg)) {
    return { retryable: false, category: 'validation' };
  }

  return { retryable: false, category: 'other' };
}

export function formatGeminiClientError(err: unknown): string {
  const { category } = classifyGeminiClientError(err);
  if (category === 'offline') {
    return 'Unable to reach MedPlus AI servers right now—please check your internet connection and try again.';
  }
  if (category === 'busy') {
    return 'MedPlus AI servers are busy right now—please try again in a few seconds.';
  }
  if (category === 'auth') {
    return 'Gemini API key authentication failed. Please verify VITE_GEMINI_API_KEY in your deployment environment variables.';
  }

  const rawMsg = err instanceof Error ? err.message.trim() : String(err ?? '').trim();
  if (!rawMsg || rawMsg.startsWith('{') || rawMsg.startsWith('[') || rawMsg.includes('"error"')) {
    return 'MedPlus AI servers are busy right now—please try again in a few seconds.';
  }
  return rawMsg;
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractJsonText<T>(rawText: string): T {
  const cleaned = rawText.replace(/```json|```/g, '').trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Gemini returned an unreadable JSON format. Please retry.');
    }
    return JSON.parse(jsonMatch[0]) as T;
  }
}

export async function generateGeminiJson<T>(
  options: GeminiClientCallOptions
): Promise<GeminiClientJsonResult<T>> {
  const apiKey = requireGeminiApiKey();
  const ai = new GoogleGenAI({ apiKey });
  const cascade =
    options.models && options.models.length > 0 ? options.models : GEMINI_MODEL_CASCADE;
  const retryDelay = options.retryPrimaryDelayMs ?? 900;

  let lastError: unknown = null;

  for (let i = 0; i < cascade.length; i++) {
    const candidateModel = cascade[i];
    const maxAttempts = i === 0 && retryDelay > 0 ? 2 : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const response = await ai.models.generateContent({
          model: candidateModel,
          contents: options.contents as never,
          config: {
            systemInstruction: options.systemInstruction,
            responseMimeType: 'application/json',
            ...(options.responseSchema ? { responseSchema: options.responseSchema } : {}),
          },
        });

        const rawText = (response.text ?? '').trim();
        if (!rawText) {
          throw new Error(`Empty response from ${candidateModel}.`);
        }

        const parsed = extractJsonText<T>(rawText);
        return {
          data: parsed,
          modelUsed: candidateModel,
          fallbackUsed: i > 0 || attempt > 0,
        };
      } catch (err) {
        lastError = err;
        const { retryable, category } = classifyGeminiClientError(err);
        if (!retryable) {
          throw new Error(formatGeminiClientError(err));
        }
        const canRetrySameModel = attempt < maxAttempts - 1 && category === 'busy';
        if (canRetrySameModel) {
          const msg = err instanceof Error ? err.message : String(err ?? '');
          // Skip delay retry on immediate 404 model-not-found and jump straight to next fallback
          if (!/404|NOT_FOUND|not found/i.test(msg)) {
            await delayMs(retryDelay);
            continue;
          }
        }
        break;
      }
    }
  }

  throw new Error(formatGeminiClientError(lastError));
}
