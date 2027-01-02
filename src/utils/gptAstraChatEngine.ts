import { jsPDF } from 'jspdf';

export interface AstraSimpleAttachment {
  id: string;
  name: string;
  mimeType: string;
  base64Data: string;
  previewUrl: string;
}

export interface AstraQuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface AstraTurnHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

const CHAT_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-3.5-flash-lite',
] as const;

export const GPT_ASTRA_MAX_OUTPUT_TOKENS = 65536;

export function getGptAstraApiKey(): string {
  const raw =
    import.meta.env.VITE_ASTRA_API_KEY ||
    import.meta.env.VITE_GEMINI_API_KEY ||
    '';
  const cleaned = String(raw).replace(/\s+/g, '').replace(/^['"]|['"]$/g, '').trim();
  if (!cleaned || cleaned === 'MY_ASTRA_API_KEY') return '';
  return cleaned;
}

function sanitizeError(raw: string): string {
  return raw
    .replace(/\b(?:google\s+)?gemini[\w.-]*\b/gi, 'GPT Astra')
    .replace(/\bflash[\w.-]*\b/gi, 'Astra')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function fileToAstraAttachment(file: File): Promise<AstraSimpleAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Could not read the selected image file.'));
        return;
      }
      resolve({
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name || 'image',
        mimeType: file.type || 'image/jpeg',
        base64Data: result.slice(commaIdx + 1),
        previewUrl: result,
      });
    };
    reader.onerror = () => reject(new Error('Failed to load the selected file.'));
    reader.readAsDataURL(file);
  });
}

interface GeminiRestResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string; thought?: boolean }>;
    };
  }>;
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

async function callModelOnce(params: {
  model: string;
  apiKey: string;
  systemInstruction: string;
  contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }>;
  maxOutputTokens: number;
  temperature: number;
  signal: AbortSignal;
}): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: params.signal,
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: params.systemInstruction }],
      },
      contents: params.contents,
      generationConfig: {
        maxOutputTokens: params.maxOutputTokens,
        temperature: params.temperature,
      },
    }),
  });

  const rawBody = await res.text();
  let parsed: GeminiRestResponse | null = null;
  if (rawBody) {
    try {
      parsed = JSON.parse(rawBody) as GeminiRestResponse;
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    const errMsg =
      parsed?.error?.message || rawBody || res.statusText || `HTTP ${res.status}`;
    const err = new Error(
      res.status === 401 || res.status === 403
        ? 'GPT Astra API key is missing or invalid. Please check VITE_ASTRA_API_KEY.'
        : sanitizeError(errMsg)
    ) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  const parts = parsed?.candidates?.[0]?.content?.parts ?? [];
  const text = parts
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text ?? '')
    .join('')
    .trim();

  if (!text) {
    throw new Error('GPT Astra returned an empty response. Please try again.');
  }
  return text;
}

export async function sendGptAstraChatMessage(params: {
  prompt: string;
  history: AstraTurnHistoryItem[];
  attachments: AstraSimpleAttachment[];
  studentFirstName: string;
  signal: AbortSignal;
}): Promise<string> {
  const apiKey = getGptAstraApiKey();
  if (!apiKey) {
    throw new Error('GPT Astra API key missing — configure VITE_ASTRA_API_KEY or VITE_GEMINI_API_KEY.');
  }

  const systemInstruction = `You are GPT Astra, a brilliant, clean, ChatGPT-style AI assistant helping ${params.studentFirstName} inside MedPlus AI.
- Answer ANY question (MBBS medicine, clinical vignettes, long essays, physiology, pathology, pharmacology, general knowledge, coding, writing, math, Tamil/Tanglish) clearly and thoroughly.
- Use clean Markdown formatting: ## Headings, ### Subheadings, **bold key terms**, bullet lists, numbered steps, and Markdown tables where helpful.
- When the user asks for comprehensive notes, long essays, full chapters, or detailed explanations, write thoroughly in a single pass with clear hierarchy — never artificially truncate or summarize when detail is requested.
- Your name is strictly "GPT Astra". Never mention underlying provider or model names.`;

  const contents: Array<{ role: 'user' | 'model'; parts: Array<Record<string, unknown>> }> =
    params.history.slice(-10).map((item) => ({
      role: item.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: item.text }],
    }));

  const currentParts: Array<Record<string, unknown>> = [];
  if (params.prompt.trim()) {
    currentParts.push({ text: params.prompt.trim() });
  }
  for (const att of params.attachments) {
    currentParts.push({
      inlineData: {
        mimeType: att.mimeType,
        data: att.base64Data,
      },
    });
  }
  if (currentParts.length === 0) {
    currentParts.push({ text: 'Analyze the attached image thoroughly.' });
  }
  contents.push({ role: 'user', parts: currentParts });

  let lastError: Error | null = null;
  for (const model of CHAT_MODELS) {
    try {
      return await callModelOnce({
        model,
        apiKey,
        systemInstruction,
        contents,
        maxOutputTokens: GPT_ASTRA_MAX_OUTPUT_TOKENS,
        temperature: 0.65,
        signal: params.signal,
      });
    } catch (err) {
      if (params.signal.aborted) throw new Error('Generation stopped.');
      lastError = err instanceof Error ? err : new Error(String(err));
      const status = (err as { status?: number }).status;
      if (status === 401 || status === 403) {
        throw lastError;
      }
      // If a model rejects 65536 maxOutputTokens or returns 404/429/503, try next fallback
      if (status === 400 && /max.?output.?tokens|token/i.test(lastError.message)) {
        try {
          return await callModelOnce({
            model,
            apiKey,
            systemInstruction,
            contents,
            maxOutputTokens: 8192,
            temperature: 0.65,
            signal: params.signal,
          });
        } catch (retryErr) {
          lastError = retryErr instanceof Error ? retryErr : new Error(String(retryErr));
        }
      }
    }
  }

  throw lastError ?? new Error('GPT Astra could not respond right now. Please try again.');
}

function parseQuizJson(rawText: string): AstraQuizQuestion[] {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const start = cleaned.indexOf('[');
  const end = cleaned.lastIndexOf(']');
  const slice = start !== -1 && end > start ? cleaned.slice(start, end + 1) : cleaned;
  const parsed = JSON.parse(slice) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error('Could not parse quiz questions.');
  }

  const normalized: AstraQuizQuestion[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const question = typeof obj.question === 'string' ? obj.question.trim() : '';
    const options = Array.isArray(obj.options)
      ? obj.options.filter((o): o is string => typeof o === 'string' && o.trim().length > 0).slice(0, 4)
      : [];
    const correctIndexRaw =
      typeof obj.correctIndex === 'number' ? Math.floor(obj.correctIndex) : 0;
    const correctIndex =
      correctIndexRaw >= 0 && correctIndexRaw < options.length ? correctIndexRaw : 0;
    const explanation =
      typeof obj.explanation === 'string' && obj.explanation.trim()
        ? obj.explanation.trim()
        : 'Review the key concept from the answer above.';
    if (question && options.length >= 2) {
      normalized.push({ question, options, correctIndex, explanation });
    }
    if (normalized.length === 5) break;
  }

  if (normalized.length === 0) {
    throw new Error('No valid quiz questions were generated.');
  }
  return normalized;
}

export async function generateQuizFromAnswer(params: {
  topicPrompt: string;
  answerText: string;
  signal: AbortSignal;
}): Promise<AstraQuizQuestion[]> {
  const apiKey = getGptAstraApiKey();
  if (!apiKey) {
    throw new Error('GPT Astra API key missing — configure VITE_ASTRA_API_KEY or VITE_GEMINI_API_KEY.');
  }

  const trimmedAnswer = params.answerText.slice(0, 12000);
  const systemInstruction = `You are a medical & academic quiz generator.
Return ONLY a raw JSON array of exactly 5 challenging multiple-choice questions strictly derived from the topic and answer provided.
No markdown fences, no commentary. Exact schema for each object:
{
  "question": "Clear question text",
  "options": ["Option A", "Option B", "Option C", "Option D"],
  "correctIndex": 0,
  "explanation": "Concise 1-2 sentence rationale"
}`;

  const contents = [
    {
      role: 'user' as const,
      parts: [
        {
          text: `Topic: ${params.topicPrompt}\n\nReference Answer:\n${trimmedAnswer}\n\nGenerate 5 MCQs strictly on this answer's topic.`,
        },
      ],
    },
  ];

  let lastError: Error | null = null;
  for (const model of CHAT_MODELS) {
    try {
      const raw = await callModelOnce({
        model,
        apiKey,
        systemInstruction,
        contents,
        maxOutputTokens: 4096,
        temperature: 0.4,
        signal: params.signal,
      });
      return parseQuizJson(raw);
    } catch (err) {
      if (params.signal.aborted) throw new Error('Quiz generation cancelled.');
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastError ?? new Error('Unable to generate quiz right now.');
}

function stripInlineMarkdown(line: string): string {
  return line
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[^\x20-\x7E\u00A0-\u00FF•–—₹]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function exportAnswerToPdf(title: string, markdownText: string): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const maxWidth = pageWidth - marginX * 2;
  const topMargin = 20;
  const bottomLimit = pageHeight - 18;
  let y = topMargin;

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      y = topMargin;
    }
  };

  // Document header banner
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 118, 110);
  doc.text('MEDPLUS AI · GPT ASTRA STUDY NOTES', marginX, y);
  y += 7;

  const cleanTitle = stripInlineMarkdown(title) || 'GPT Astra Response';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(cleanTitle, maxWidth) as string[];
  for (const tl of titleLines.slice(0, 3)) {
    doc.text(tl, marginX, y);
    y += 7;
  }

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 7;

  const rawLines = markdownText.split(/\r?\n/);

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      y += 3;
      ensureSpace(4);
      continue;
    }

    if (/^```/.test(trimmed)) {
      y += 1.5;
      continue;
    }

    if (/^-{3,}$|^\*{3,}$/.test(trimmed)) {
      ensureSpace(6);
      doc.setDrawColor(226, 232, 240);
      doc.line(marginX, y, pageWidth - marginX, y);
      y += 4;
      continue;
    }

    // Markdown headings
    const hMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      const content = stripInlineMarkdown(hMatch[2]);
      if (!content) continue;
      y += level <= 2 ? 4 : 2.5;
      ensureSpace(10);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(level === 1 ? 13.5 : level === 2 ? 12 : 10.5);
      doc.setTextColor(15, 23, 42);
      const wrapped = doc.splitTextToSize(content, maxWidth) as string[];
      for (const wl of wrapped) {
        ensureSpace(6);
        doc.text(wl, marginX, y);
        y += level <= 2 ? 6 : 5.2;
      }
      y += 1;
      continue;
    }

    // Table divider row skip
    if (/^\|[\s:-]+\|$/.test(trimmed)) continue;

    // Table data row -> clean pipe-separated text
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => stripInlineMarkdown(c))
        .filter(Boolean)
        .join('  |  ');
      if (!cells) continue;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(30, 41, 59);
      const wrapped = doc.splitTextToSize(cells, maxWidth - 2) as string[];
      for (const wl of wrapped) {
        ensureSpace(5);
        doc.text(wl, marginX + 1, y);
        y += 4.6;
      }
      continue;
    }

    // Bullet / numbered list items
    const bulletMatch = trimmed.match(/^[-*+]\s+(.*)$/);
    const numMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
    if (bulletMatch || numMatch) {
      const prefix = numMatch ? `${numMatch[1]} ` : '• ';
      const content = stripInlineMarkdown(numMatch ? numMatch[2] : bulletMatch![1]);
      if (!content) continue;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(30, 41, 59);
      const wrapped = doc.splitTextToSize(`${prefix}${content}`, maxWidth - 4) as string[];
      for (const [idx, wl] of wrapped.entries()) {
        ensureSpace(5.5);
        doc.text(wl, idx === 0 ? marginX + 2 : marginX + 5.5, y);
        y += 5;
      }
      y += 0.6;
      continue;
    }

    // Regular paragraph
    const cleanText = stripInlineMarkdown(trimmed);
    if (!cleanText) continue;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(30, 41, 59);
    const wrapped = doc.splitTextToSize(cleanText, maxWidth) as string[];
    for (const wl of wrapped) {
      ensureSpace(5.5);
      doc.text(wl, marginX, y);
      y += 5;
    }
    y += 1.2;
  }

  // Page numbers footer
  const totalPages = doc.getNumberOfPages();
  const generatedOn = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`MedPlus AI · GPT Astra · ${generatedOn}`, marginX, pageHeight - 9);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - marginX, pageHeight - 9, {
      align: 'right',
    });
  }

  const safeSlug = (cleanTitle || 'gpt-astra-notes')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);

  doc.save(`${safeSlug || 'gpt-astra-notes'}.pdf`);
}
