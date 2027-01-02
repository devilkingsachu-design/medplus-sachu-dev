import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  Loader2,
  Play,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { getAstraApiKey } from '../utils/astraClient';
import { getGeminiApiKey } from '../utils/geminiClient';
import {
  detectPopularApp,
  getPopularAppTemplate,
  hasFakePlaceholderBranding,
  isCompleteRunnableHtml,
} from '../utils/syntaxAppTemplates';

interface SyntaxOverdriveTerminalProps {
  onExit: () => void;
}

interface CodeArtifact {
  lang: string;
  code: string;
  fileName: string;
}

interface DeliberationTurn {
  turnNumber: 1 | 2 | 3 | 4;
  agent: 'SYNTAX-ALPHA' | 'SYNTAX-OMEGA';
  roleLabel: string;
  text: string;
  keyLabel: string;
}

interface PreviewSearchItem {
  id: string;
  title: string;
  subtitle: string;
  category?: string;
  price?: number;
  rating?: string;
  meta?: string;
  duration?: string;
  emoji?: string;
  description?: string;
}

interface SyntaxMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string; // Clean prose summary ONLY — never contains raw fenced code blocks
  rawFullContent?: string; // Full content including code for .md/.txt export
  codeBlocks?: CodeArtifact[];
  previewHtml?: string | null;
  modelUsed?: string;
  deliberationTurns?: DeliberationTurn[];
  ts: string;
}

const SYNTAX_MODEL = 'gemini-3.5-flash-lite';

const SYNTAX_SINGLE_SYSTEM_PROMPT = `You are SYNTAX, an ultra-clean, zero-fluff engineering and strategic reasoning workspace.
Rules:
- Give a concise, high-signal explanation (2-5 crisp sentences or short bullets). No greetings, no filler.
- When code is requested, include complete runnable code in a fenced code block (use a single self-contained \`\`\`html block for web UIs/games/tools so Live Preview works immediately).
- For any interactive HTML app with a search bar, support live AI search by posting window.parent.postMessage({ type: 'SYNTAX_PREVIEW_SEARCH', requestId, appName, query }, '*') and listening for { type: 'SYNTAX_PREVIEW_RESULTS', requestId, appName, query, items } to render rich results with a loading shimmer.`;

const ALPHA_TURN1_PROMPT = `You are SYNTAX-ALPHA (Lead Architect) in Turn 1 of a 4-turn (2-round) engineering deliberation with SYNTAX-OMEGA.
Rules:
- Propose the core logic, layout, and implementation strategy in EXACTLY 2–3 crisp, concrete sentences.
- Do NOT write any code or markdown code blocks in this turn. Zero greetings, zero filler.`;

const OMEGA_TURN2_PROMPT = `You are SYNTAX-OMEGA (Critical Reviewer) in Turn 2 of a 4-turn (2-round) engineering deliberation with SYNTAX-ALPHA.
Review Alpha's Turn 1 proposal carefully.
Rules:
- Identify specific edge cases, mobile UX issues, accessibility flaws, or logic gaps in Alpha's proposal in EXACTLY 2–3 crisp sentences.
- Do NOT write any code or markdown code blocks in this turn. Zero greetings, zero filler.`;

const ALPHA_TURN3_PROMPT = `You are SYNTAX-ALPHA (Lead Architect) in Turn 3 of a 4-turn (2-round) engineering deliberation with SYNTAX-OMEGA.
Respond directly to Omega's Turn 2 critique.
Rules:
- Explain how you incorporate Omega's fixes and upgrade the architecture/UX/mechanics in EXACTLY 2–3 crisp sentences.
- Do NOT write any code or markdown code blocks in this turn. Zero greetings, zero filler.`;

const OMEGA_TURN4_PROMPT = `You are SYNTAX-OMEGA (Senior Verifier & Code Synthesizer) in Turn 4 (final turn) of a 4-turn (2-round) engineering deliberation with SYNTAX-ALPHA.
Confirm that all edge cases and critiques from Turns 1–3 are resolved, then produce the concise final summary AND complete runnable code (if code is relevant to the user's request).
Output EXACTLY in this format:
[OMEGA_VERIFICATION]: <2 crisp sentences confirming all issues are resolved and ready for delivery>
[FINAL_SUMMARY]:
<2–4 crisp sentences summarizing the final solution or answer for the user. NO code blocks inside the summary text.>
[CODE_BLOCKS]:
<if code/UI/script is appropriate, place complete fenced code block(s) here — for HTML/CSS/JS tools or apps, output ONE complete self-contained fenced \`\`\`html code block. For apps with search bars, wire live AI search via window.parent.postMessage({ type: 'SYNTAX_PREVIEW_SEARCH', requestId, appName, query }, '*') and handle 'SYNTAX_PREVIEW_RESULTS' messages. If no code is needed, leave empty.>`;

function nowTime(): string {
  return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
}

function langToExtension(lang: string): string {
  const l = lang.toLowerCase();
  if (l === 'html' || l === 'htm') return 'html';
  if (l === 'javascript' || l === 'js' || l === 'mjs') return 'js';
  if (l === 'typescript' || l === 'ts') return 'ts';
  if (l === 'tsx') return 'tsx';
  if (l === 'jsx') return 'jsx';
  if (l === 'css') return 'css';
  if (l === 'json') return 'json';
  if (l === 'python' || l === 'py') return 'py';
  if (l === 'sql') return 'sql';
  if (l === 'bash' || l === 'sh') return 'sh';
  if (l === 'svg') return 'svg';
  if (l === 'markdown' || l === 'md') return 'md';
  return 'txt';
}

function buildFileName(lang: string, index: number): string {
  const ext = langToExtension(lang);
  if (ext === 'html') return index === 0 ? 'index.html' : `preview-${index + 1}.html`;
  if (ext === 'css') return index === 0 ? 'styles.css' : `styles-${index + 1}.css`;
  if (ext === 'js') return index === 0 ? 'script.js' : `script-${index + 1}.js`;
  if (ext === 'ts') return index === 0 ? 'index.ts' : `module-${index + 1}.ts`;
  return `syntax-${index + 1}.${ext}`;
}

/**
 * Strictly extracts ALL code — including unclosed/truncated ``` fences AND raw
 * <!DOCTYPE html> / <html / <style / <script tags — so ZERO raw code ever renders
 * inside the chat bubble.
 */
function extractCodeArtifacts(raw: string): {
  prose: string;
  codeBlocks: CodeArtifact[];
  previewHtml: string | null;
} {
  const codeBlocks: CodeArtifact[] = [];
  const closedFenceRegex = /```([a-zA-Z0-9_+-]*)\r?\n?([\s\S]*?)```/g;
  const proseParts: string[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null = null;

  while ((match = closedFenceRegex.exec(raw)) !== null) {
    if (match.index > lastIdx) {
      proseParts.push(raw.slice(lastIdx, match.index));
    }
    const lang = (match[1] || 'text').toLowerCase();
    const code = match[2].replace(/\r?\n$/, '');
    if (code.trim()) {
      codeBlocks.push({
        lang,
        code,
        fileName: buildFileName(lang, codeBlocks.length),
      });
    }
    lastIdx = closedFenceRegex.lastIndex;
  }

  let remainder = lastIdx < raw.length ? raw.slice(lastIdx) : '';

  // Also strip any unclosed ``` fence from remainder (truncated generation!)
  const unclosedFenceIdx = remainder.indexOf('```');
  if (unclosedFenceIdx !== -1) {
    proseParts.push(remainder.slice(0, unclosedFenceIdx));
    const tail = remainder.slice(unclosedFenceIdx + 3);
    const firstNewline = tail.search(/\r?\n/);
    const lang =
      firstNewline > 0 ? tail.slice(0, firstNewline).trim().toLowerCase() || 'html' : 'html';
    const code = firstNewline >= 0 ? tail.slice(firstNewline + 1).replace(/\r?\n$/, '') : tail;
    if (code.trim()) {
      codeBlocks.push({
        lang,
        code,
        fileName: buildFileName(lang, codeBlocks.length),
      });
    }
    remainder = '';
  }

  if (remainder) {
    proseParts.push(remainder);
  }

  // Final hard guard: if any raw HTML/CSS/JS leaked outside fences, slice from first tag onward
  let prose = proseParts.join('\n');
  const rawHtmlMatch = /<!doctype\s+html|<html[\s>]|<head[\s>]|<style[\s>]|<script[\s>]/i.exec(
    prose
  );
  if (rawHtmlMatch && typeof rawHtmlMatch.index === 'number') {
    const leakedCode = prose.slice(rawHtmlMatch.index).trim();
    prose = prose.slice(0, rawHtmlMatch.index);
    if (leakedCode) {
      codeBlocks.push({
        lang: 'html',
        code: leakedCode,
        fileName: buildFileName('html', codeBlocks.length),
      });
    }
  }

  // Strip stray unclosed triple backticks and pipeline marker tags
  prose = prose
    .replace(/\[CODE_BLOCKS\]:[\s\S]*$/i, '')
    .replace(/\[FINAL_SUMMARY\]:/gi, '')
    .replace(/\[OMEGA_VERIFICATION\]:/gi, '')
    .replace(/```[\s\S]*$/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  // Build sandboxed preview HTML if web code is present
  let previewHtml: string | null = null;
  const htmlBlock = codeBlocks.find(
    (b) =>
      b.lang === 'html' ||
      b.lang === 'htm' ||
      b.lang === 'svg' ||
      /<!doctype\s+html|<html[\s>]/i.test(b.code)
  );
  if (htmlBlock) {
    const trimmed = htmlBlock.code.trim();
    if (htmlBlock.lang === 'svg' && !/<html/i.test(trimmed)) {
      previewHtml = `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#09090b;color:#fafafa;display:flex;align-items:center;justify-content:center;min-height:100vh;}</style></head><body>${trimmed}</body></html>`;
    } else {
      previewHtml = trimmed;
    }
  } else {
    const cssBlock = codeBlocks.find((b) => b.lang === 'css');
    const jsBlock = codeBlocks.find((b) => b.lang === 'js' || b.lang === 'javascript');
    if (cssBlock && jsBlock) {
      previewHtml = `<!doctype html><html><head><meta charset="utf-8"><style>${cssBlock.code}</style></head><body><script>${jsBlock.code}</script></body></html>`;
    }
  }

  return {
    prose:
      prose ||
      (codeBlocks.length > 0
        ? 'Verified code generated and moved into the { } Code Inspector. Tap ▶ Run Live Preview to launch.'
        : raw.trim()),
    codeBlocks,
    previewHtml,
  };
}

/**
 * Ensures popular requested app clones (Swiggy, Zomato, Netflix, Spotify, Instagram,
 * YouTube, Amazon) always launch a 100% complete, bug-free, correctly branded interactive
 * single-file app when the LLM output is truncated, incomplete, or uses placeholder names.
 */
function finalizeAppArtifacts(
  prompt: string,
  extracted: { prose: string; codeBlocks: CodeArtifact[]; previewHtml: string | null }
): {
  prose: string;
  codeBlocks: CodeArtifact[];
  previewHtml: string | null;
  rawFullContent?: string;
} {
  const popularApp = detectPopularApp(prompt);
  if (!popularApp) return extracted;

  const needsTemplate =
    !isCompleteRunnableHtml(extracted.previewHtml) ||
    hasFakePlaceholderBranding(extracted.previewHtml || '', popularApp);

  if (!needsTemplate) return extracted;

  const tpl = getPopularAppTemplate(popularApp);
  return {
    prose: tpl.summary,
    codeBlocks: [
      {
        lang: 'html',
        code: tpl.html,
        fileName: `${popularApp}-app.html`,
      },
    ],
    previewHtml: tpl.html,
    rawFullContent: `${tpl.summary}\n\n\`\`\`html\n${tpl.html}\n\`\`\``,
  };
}

function parseTurn4(raw: string): {
  verificationNote: string;
  finalSummaryRaw: string;
  codeSectionRaw: string;
} {
  const verifyMatch = /\[OMEGA_VERIFICATION\]:\s*([\s\S]*?)(?=\[FINAL_SUMMARY\]:|\[CODE_BLOCKS\]:|$)/i.exec(raw);
  const summaryMatch = /\[FINAL_SUMMARY\]:\s*([\s\S]*?)(?=\[CODE_BLOCKS\]:|$)/i.exec(raw);
  const codeMatch = /\[CODE_BLOCKS\]:\s*([\s\S]*)$/i.exec(raw);

  if (summaryMatch || codeMatch) {
    return {
      verificationNote:
        verifyMatch?.[1]?.trim() ||
        'All edge cases, mobile ergonomics, and logic checks from Rounds 1–2 verified.',
      finalSummaryRaw: summaryMatch?.[1]?.trim() || '',
      codeSectionRaw: codeMatch?.[1]?.trim() || '',
    };
  }

  return {
    verificationNote: 'Rounds 1–2 complete. Architecture and output verified for delivery.',
    finalSummaryRaw: raw.trim(),
    codeSectionRaw: '',
  };
}

function speakSyntaxText(text: string, onDone: () => void): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onDone();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const cleaned = text
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[#*_`>~]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1000);
    if (!cleaned) {
      onDone();
      return;
    }
    const utterance = new SpeechSynthesisUtterance(cleaned);
    utterance.rate = 1.02;
    utterance.pitch = 0.94;
    utterance.volume = 1;
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => /en[-_](IN|GB|US)/i.test(v.lang) && /natural|neural|google|samantha|daniel/i.test(v.name)) ||
      voices.find((v) => /^en/i.test(v.lang));
    if (preferred) utterance.voice = preferred;
    utterance.onend = onDone;
    utterance.onerror = onDone;
    window.speechSynthesis.speak(utterance);
  } catch {
    onDone();
  }
}

function stopSyntaxSpeech(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

function downloadTextFile(content: string, fileName: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 500);
}

interface KeyEntry {
  key: string;
  label: string;
}

function getOrderedKeys(prefer: 'astra' | 'gemini'): KeyEntry[] {
  const astra = getAstraApiKey();
  const gemini = getGeminiApiKey();
  const raw: KeyEntry[] =
    prefer === 'astra'
      ? [
          { key: astra, label: 'ASTRA' },
          { key: gemini, label: 'GEMINI' },
        ]
      : [
          { key: gemini, label: 'GEMINI' },
          { key: astra, label: 'ASTRA' },
        ];
  const seen = new Set<string>();
  return raw.filter((entry) => {
    if (!entry.key || seen.has(entry.key)) return false;
    seen.add(entry.key);
    return true;
  });
}

async function callGeminiWithFallback(params: {
  preferKey: 'astra' | 'gemini';
  systemInstruction: string;
  contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }>;
  temperature?: number;
}): Promise<{ text: string; keyLabel: string }> {
  const apiKeys = getOrderedKeys(params.preferKey);
  if (apiKeys.length === 0) {
    throw new Error('Missing API key (VITE_ASTRA_API_KEY or VITE_GEMINI_API_KEY).');
  }

  let lastError = 'Model request failed.';

  for (const { key, label } of apiKeys) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        SYNTAX_MODEL
      )}:generateContent?key=${encodeURIComponent(key)}`;

      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: params.systemInstruction }],
          },
          contents: params.contents,
          generationConfig: {
            temperature: params.temperature ?? 0.35,
            maxOutputTokens: 8192,
          },
        }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
        error?: { message?: string };
      };

      if (!resp.ok) {
        lastError = data?.error?.message || `HTTP ${resp.status} on ${SYNTAX_MODEL}`;
        continue;
      }

      const text = (data?.candidates?.[0]?.content?.parts ?? [])
        .map((p) => (typeof p.text === 'string' ? p.text : ''))
        .join('')
        .trim();

      if (text) {
        return { text, keyLabel: label };
      }
      lastError = `Empty response from ${SYNTAX_MODEL}.`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : `Network error on ${SYNTAX_MODEL}`;
    }
  }

  throw new Error(lastError);
}

function buildFallbackPreviewItems(appName: string, query: string): PreviewSearchItem[] {
  const app = appName.toLowerCase();
  const q = query.trim();
  const cap = q.charAt(0).toUpperCase() + q.slice(1);

  if (app.includes('amazon')) {
    return [
      { id: 'amz-f1', title: `${cap} Pro Series Edition`, subtitle: 'Top Brand', category: 'Electronics', price: 24999, rating: '4.6', meta: 'FREE delivery Tomorrow', emoji: '📦', description: `Bestselling ${q} with 1-year official warranty and fast Prime shipping.` },
      { id: 'amz-f2', title: `${cap} Ultra Performance Pack`, subtitle: 'Prime Choice', category: 'Featured', price: 42999, rating: '4.7', meta: 'FREE delivery Thu', emoji: '⚡', description: `High-efficiency ${q} built for daily power users and creators.` },
      { id: 'amz-f3', title: `${cap} Essential Value Model`, subtitle: 'Value Store', category: 'Deals', price: 8999, rating: '4.3', meta: 'FREE delivery Fri', emoji: '🛒', description: `Reliable everyday ${q} with great battery life and customer reviews.` },
      { id: 'amz-f4', title: `${cap} Compact Travel Variant`, subtitle: 'Studio Gear', category: 'Trending', price: 14999, rating: '4.5', meta: 'FREE delivery Tomorrow', emoji: '✨', description: `Lightweight ${q} with durable finish and quick setup.` },
      { id: 'amz-f5', title: `${cap} Max Flagship Bundle`, subtitle: 'Authorized Dealer', category: 'Featured', price: 68990, rating: '4.8', meta: 'FREE delivery Tomorrow', emoji: '🏆', description: `Flagship ${q} bundle with extended protection and accessories.` },
      { id: 'amz-f6', title: `${cap} Starter Kit & Accessories`, subtitle: 'Official Store', category: 'Accessories', price: 2499, rating: '4.4', meta: 'FREE delivery Fri', emoji: '🎁', description: `Complete starter pack designed for ${q}.` },
    ];
  }
  if (app.includes('youtube')) {
    return [
      { id: 'yt-f1', title: `${cap} — Full Breakdown & Highlights`, subtitle: `${cap} Official`, meta: '148K views', duration: '12:42', price: 9400, emoji: '🎬', description: `Deep dive covering everything trending about ${q}.` },
      { id: 'yt-f2', title: `Best of ${cap} (2026 Edition)`, subtitle: 'Creator Hub', meta: '89K views', duration: '09:18', price: 6100, emoji: '🔥', description: `Top moments, tips, and live reactions around ${q}.` },
      { id: 'yt-f3', title: `${cap} Live Setup & Walkthrough`, subtitle: 'Daily Pulse', meta: '42K views', duration: '15:05', price: 3200, emoji: '🎙️', description: `Step-by-step walkthrough featuring ${q} in action.` },
      { id: 'yt-f4', title: `Why Everyone Is Watching ${cap}`, subtitle: 'Trend Radar', meta: '215K views', duration: '07:54', price: 15800, emoji: '⚡', description: `Fast-paced explainer on ${q} and what makes it stand out.` },
      { id: 'yt-f5', title: `${cap} Q&A + Behind the Scenes`, subtitle: 'Studio Sessions', meta: '31K views', duration: '18:22', price: 2400, emoji: '🎧', description: `Unfiltered studio session talking all things ${q}.` },
      { id: 'yt-f6', title: `${cap} Pro Tips in 6 Minutes`, subtitle: 'Quick Craft', meta: '64K views', duration: '06:11', price: 4900, emoji: '✨', description: `Practical shortcuts and highlights related to ${q}.` },
    ];
  }
  if (app.includes('swiggy') || app.includes('zomato')) {
    return [
      { id: 'fd-f1', title: `Signature ${cap}`, subtitle: 'Royal Spice Kitchen', category: q, price: 289, rating: '4.6', meta: '24 mins', emoji: '🍛', description: `Freshly prepared ${q} cooked with aromatic house spices.` },
      { id: 'fd-f2', title: `Classic ${cap} Combo`, subtitle: 'Urban Tandoor', category: q, price: 349, rating: '4.5', meta: '28 mins', emoji: '🍽️', description: `Generous ${q} combo served hot with sides and chutney.` },
      { id: 'fd-f3', title: `Hyderabadi Style ${cap}`, subtitle: 'Nizam House', category: q, price: 319, rating: '4.7', meta: '30 mins', emoji: '🔥', description: `Slow-cooked ${q} layered with fragrant saffron and herbs.` },
      { id: 'fd-f4', title: `Chef Special ${cap} Bowl`, subtitle: 'Spice Route Express', category: q, price: 259, rating: '4.4', meta: '22 mins', emoji: '🥣', description: `Quick single-serve ${q} bowl packed with bold flavor.` },
      { id: 'fd-f5', title: `Family Pack ${cap}`, subtitle: 'Grand Feast', category: q, price: 699, rating: '4.6', meta: '35 mins', emoji: '🥘', description: `Serves 3–4 people with extra raita and warm bread.` },
      { id: 'fd-f6', title: `Crispy ${cap} Platter`, subtitle: 'Street Grill Co.', category: q, price: 229, rating: '4.3', meta: '20 mins', emoji: '😋', description: `Street-style ${q} finished on high flame for smoky crunch.` },
    ];
  }
  if (app.includes('netflix')) {
    return [
      { id: 'nf-f1', title: `${cap}: Origins`, subtitle: 'Series', category: 'Drama', rating: '97%', meta: '2026', emoji: '🎬', description: `Gripping new story centered around ${q}.` },
      { id: 'nf-f2', title: `Beyond ${cap}`, subtitle: 'Film', category: 'Thriller', rating: '94%', meta: '2025', emoji: '🍿', description: `High-stakes thriller inspired by ${q}.` },
      { id: 'nf-f3', title: `The ${cap} Chronicles`, subtitle: 'Series', category: 'Sci-Fi', rating: '92%', meta: '2024', emoji: '🌌', description: `Acclaimed limited series exploring ${q}.` },
      { id: 'nf-f4', title: `Inside ${cap}`, subtitle: 'Documentary', category: 'Docs', rating: '95%', meta: '2026', emoji: '🎥', description: `Behind-the-scenes look at the world of ${q}.` },
    ];
  }
  if (app.includes('spotify')) {
    return [
      { id: 'sp-f1', title: `${cap} (Midnight Mix)`, subtitle: 'Studio Collective', meta: '3:42', emoji: '🎵' },
      { id: 'sp-f2', title: `${cap} Echoes`, subtitle: 'Nova Pulse', meta: '4:05', emoji: '🎧' },
      { id: 'sp-f3', title: `Neon ${cap}`, subtitle: 'Synth Horizon', meta: '3:18', emoji: '🎶' },
      { id: 'sp-f4', title: `${cap} Acoustic`, subtitle: 'Indie Sessions', meta: '3:54', emoji: '🎸' },
    ];
  }
  if (app.includes('instagram')) {
    return [
      { id: 'ig-f1', title: `Late night ${q} mood ✨`, subtitle: 'daily.frames', price: 1420, emoji: '📸' },
      { id: 'ig-f2', title: `Weekend catch-up featuring ${q}`, subtitle: 'urban.diary', price: 890, emoji: '🔥' },
      { id: 'ig-f3', title: `Saved this ${q} shot for inspiration`, subtitle: 'minimal.lens', price: 2150, emoji: '✨' },
      { id: 'ig-f4', title: `First look at ${q} today!`, subtitle: 'studio.reels', price: 640, emoji: '🎬' },
    ];
  }
  return [
    { id: 'gen-f1', title: `${cap} — Result 1`, subtitle: appName, meta: 'Updated now', emoji: '✨', description: `Relevant live result for "${q}" inside ${appName}.` },
    { id: 'gen-f2', title: `${cap} — Result 2`, subtitle: appName, meta: 'Popular', emoji: '🔥', description: `Popular match tailored to "${q}".` },
    { id: 'gen-f3', title: `${cap} — Result 3`, subtitle: appName, meta: 'Featured', emoji: '⚡', description: `Curated entry matching "${q}".` },
    { id: 'gen-f4', title: `${cap} — Result 4`, subtitle: appName, meta: 'Trending', emoji: '📌', description: `Trending item related to "${q}".` },
  ];
}

function getAppFieldGuidance(appName: string): string {
  const app = appName.toLowerCase();
  if (app.includes('amazon')) {
    return `For Amazon: title=exact real product model name, subtitle=brand name, category=category label, price=realistic INR integer (e.g. 54990), rating=string like "4.5", meta=delivery string like "FREE delivery Tomorrow", description=concise real specs (RAM/storage/CPU/battery/display), emoji=single fitting emoji.`;
  }
  if (app.includes('youtube')) {
    return `For YouTube: title=engaging realistic video title, subtitle=channel name, category=topic, price=numeric like count integer (e.g. 12400), meta=views string like "245K views", duration=timestamp like "11:42", description=2-line video summary, emoji=single fitting emoji.`;
  }
  if (app.includes('swiggy') || app.includes('zomato')) {
    return `For ${appName}: title=exact dish name, subtitle=realistic restaurant name, category=cuisine or dish type, price=INR integer (e.g. 299), rating=string like "4.6", meta=delivery ETA like "26 mins", description=short appetizing description, emoji=single food emoji.`;
  }
  if (app.includes('netflix')) {
    return `For Netflix: title=show or movie title, subtitle=Series/Film, category=genre, rating=match percent like "97%", meta=release year like "2025", description=1-sentence plot hook, emoji=single fitting emoji.`;
  }
  if (app.includes('spotify')) {
    return `For Spotify: title=song title, subtitle=artist name, category=genre, meta=duration like "3:38", emoji=single music emoji.`;
  }
  if (app.includes('instagram')) {
    return `For Instagram: title=short authentic caption, subtitle=creator_handle (no @), price=numeric likes integer (e.g. 1840), emoji=single fitting emoji.`;
  }
  return `Fill title, subtitle, category, price (optional number), rating (optional string), meta, duration (optional), emoji (single emoji), and description realistically for "${appName}".`;
}

async function fetchAiPreviewItems(appName: string, query: string): Promise<PreviewSearchItem[]> {
  const cleanApp = (appName || 'App').trim();
  const cleanQuery = query.trim();
  if (!cleanQuery) return buildFallbackPreviewItems(cleanApp, 'trending');

  try {
    const res = await callGeminiWithFallback({
      preferKey: 'gemini',
      temperature: 0.45,
      systemInstruction: `You are a real-time JSON search results backend powering an interactive ${cleanApp} app preview.
Return ONLY a raw JSON array of 8 to 10 realistic, detailed objects matching the user's exact query. No markdown fences, no commentary, no extra wrapper object.
Every object must use these exact keys: id, title, subtitle, category, price, rating, meta, duration, emoji, description.
${getAppFieldGuidance(cleanApp)}
Never return an empty array.`,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `App: ${cleanApp}\nSearch query: "${cleanQuery}"\nReturn 8-10 realistic matching JSON items now.`,
            },
          ],
        },
      ],
    });

    const cleaned = res.text
      .replace(/```json\s*/gi, '')
      .replace(/```/g, '')
      .trim();
    const startIdx = cleaned.indexOf('[');
    const endIdx = cleaned.lastIndexOf(']');
    if (startIdx === -1 || endIdx <= startIdx) {
      return buildFallbackPreviewItems(cleanApp, cleanQuery);
    }

    const parsed: unknown = JSON.parse(cleaned.slice(startIdx, endIdx + 1));
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return buildFallbackPreviewItems(cleanApp, cleanQuery);
    }

    const normalized: PreviewSearchItem[] = parsed
      .slice(0, 10)
      .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
      .map((raw, idx) => ({
        id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `${cleanApp.toLowerCase()}-${Date.now()}-${idx}`,
        title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : `${cleanQuery} Item ${idx + 1}`,
        subtitle: typeof raw.subtitle === 'string' ? raw.subtitle.trim() : cleanApp,
        category: typeof raw.category === 'string' ? raw.category.trim() : undefined,
        price: typeof raw.price === 'number' && Number.isFinite(raw.price) ? raw.price : undefined,
        rating:
          typeof raw.rating === 'string'
            ? raw.rating.trim()
            : typeof raw.rating === 'number'
              ? String(raw.rating)
              : undefined,
        meta: typeof raw.meta === 'string' ? raw.meta.trim() : undefined,
        duration: typeof raw.duration === 'string' ? raw.duration.trim() : undefined,
        emoji: typeof raw.emoji === 'string' && raw.emoji.trim() ? raw.emoji.trim() : undefined,
        description: typeof raw.description === 'string' ? raw.description.trim() : undefined,
      }));

    return normalized.length > 0 ? normalized : buildFallbackPreviewItems(cleanApp, cleanQuery);
  } catch {
    return buildFallbackPreviewItems(cleanApp, cleanQuery);
  }
}

/**
 * Safe, zero-dependency syntax highlighter rendered strictly via React elements.
 */
const CODE_TOKEN_REGEX =
  /(\/\/.*$|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|<\/?[a-zA-Z][a-zA-Z0-9-]*|\b(?:const|let|var|function|return|if|else|for|while|switch|case|break|continue|class|extends|new|async|await|try|catch|finally|import|export|from|default|interface|type|enum|true|false|null|undefined|this|typeof|void|def|elif|pass|lambda|SELECT|FROM|WHERE|INSERT|UPDATE|DELETE|CREATE|TABLE)\b|\b\d+(?:\.\d+)?\b)/gm;

function renderHighlightedLine(line: string, lineIdx: number): React.ReactNode {
  if (!line) return ' ';
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  CODE_TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null = null;
  let tokenIdx = 0;

  while ((match = CODE_TOKEN_REGEX.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(
        <React.Fragment key={`${lineIdx}-t-${tokenIdx++}`}>
          {line.slice(lastIndex, match.index)}
        </React.Fragment>
      );
    }
    const tok = match[0];
    let cls = 'text-zinc-200';
    if (tok.startsWith('//') || tok.startsWith('/*') || tok.startsWith('<!--')) {
      cls = 'text-zinc-500 italic';
    } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
      cls = 'text-emerald-300';
    } else if (tok.startsWith('<')) {
      cls = 'text-amber-300';
    } else if (/^\d/.test(tok)) {
      cls = 'text-sky-300';
    } else {
      cls = 'text-[#f59e0b]';
    }
    nodes.push(
      <span key={`${lineIdx}-k-${tokenIdx++}`} className={cls}>
        {tok}
      </span>
    );
    lastIndex = match.index + tok.length;
  }

  if (lastIndex < line.length) {
    nodes.push(
      <React.Fragment key={`${lineIdx}-end`}>{line.slice(lastIndex)}</React.Fragment>
    );
  }
  return nodes;
}

function renderInlineText(line: string): React.ReactNode {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[#fafafa]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 rounded bg-[#18181b] border border-[#27272a] text-[#fbbf24] font-mono text-[12px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

function FormattedProse({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-[14.5px] leading-relaxed text-zinc-200">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={idx} className="text-[12px] font-semibold uppercase tracking-wider text-[#f59e0b] pt-1.5">
              {renderInlineText(trimmed.slice(4))}
            </h4>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={idx} className="text-[15px] font-semibold text-[#fafafa] pt-1.5">
              {renderInlineText(trimmed.slice(3))}
            </h3>
          );
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h2 key={idx} className="text-[16px] font-semibold text-[#fafafa] pt-1.5">
              {renderInlineText(trimmed.slice(2))}
            </h2>
          );
        }
        if (/^[-*]\s+/.test(trimmed)) {
          return (
            <div key={idx} className="flex gap-2 pl-1">
              <span className="text-[#f59e0b] select-none">•</span>
              <span className="flex-1">{renderInlineText(trimmed.slice(2))}</span>
            </div>
          );
        }
        const numMatch = /^(\d+)\.\s+(.*)$/.exec(trimmed);
        if (numMatch) {
          return (
            <div key={idx} className="flex gap-2 pl-1">
              <span className="text-[#f59e0b] font-mono text-[12px] pt-0.5 select-none">{numMatch[1]}.</span>
              <span className="flex-1">{renderInlineText(numMatch[2])}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineText(trimmed)}</p>;
      })}
    </div>
  );
}

export function SyntaxOverdriveTerminal({ onExit }: SyntaxOverdriveTerminalProps) {
  const [messages, setMessages] = useState<SyntaxMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dualAiEnabled, setDualAiEnabled] = useState(true);
  const [liveTurns, setLiveTurns] = useState<DeliberationTurn[]>([]);
  const [activeTurnLabel, setActiveTurnLabel] = useState<string | null>(null);
  const [collapsedTraces, setCollapsedTraces] = useState<Record<string, boolean>>({});
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [downloadMenuId, setDownloadMenuId] = useState<string | null>(null);

  // Dedicated full-screen Code Inspector Drawer state
  const [codeModal, setCodeModal] = useState<{
    messageId: string;
    blocks: CodeArtifact[];
    previewHtml: string | null;
    activeIdx: number;
  } | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const previewIframeRef = useRef<HTMLIFrameElement | null>(null);

  // Force crisp Android mobile display mode while SYNTAX is open; restore on exit
  useEffect(() => {
    const MOBILE_VIEWPORT = 'width=device-width, initial-scale=1.0, maximum-scale=5.0';
    let meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    let created = false;
    const previousContent = meta?.getAttribute('content') ?? null;

    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'viewport');
      document.head.appendChild(meta);
      created = true;
    }
    meta.setAttribute('content', MOBILE_VIEWPORT);

    return () => {
      if (!meta) return;
      if (created) {
        meta.remove();
      } else if (previousContent !== null) {
        meta.setAttribute('content', previousContent);
      }
    };
  }, []);

  useEffect(() => {
    textareaRef.current?.focus();
    return () => {
      stopSyntaxSpeech();
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, liveTurns.length]);

  // Live AI Search & Interaction Bridge for full-screen Live Preview iframes
  useEffect(() => {
    if (!previewHtml) return;
    let active = true;

    const handlePreviewMessage = (event: MessageEvent) => {
      const iframeWindow = previewIframeRef.current?.contentWindow;
      if (!iframeWindow || event.source !== iframeWindow) return;

      const data = event.data as {
        type?: string;
        requestId?: string;
        appName?: string;
        query?: string;
      } | null;

      if (!data || data.type !== 'SYNTAX_PREVIEW_SEARCH') return;

      const query = typeof data.query === 'string' ? data.query.trim() : '';
      const appName = typeof data.appName === 'string' && data.appName.trim() ? data.appName.trim() : 'App';
      const requestId = typeof data.requestId === 'string' ? data.requestId : undefined;
      if (!query) return;

      void fetchAiPreviewItems(appName, query).then((items) => {
        if (!active) return;
        previewIframeRef.current?.contentWindow?.postMessage(
          {
            type: 'SYNTAX_PREVIEW_RESULTS',
            requestId,
            appName,
            query,
            items,
          },
          '*'
        );
      });
    };

    window.addEventListener('message', handlePreviewMessage);
    return () => {
      active = false;
      window.removeEventListener('message', handlePreviewMessage);
    };
  }, [previewHtml]);

  const handleCopy = useCallback(async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
    } catch {
      // ignore clipboard errors
    }
  }, []);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const prompt = input.trim();
    if (!prompt || loading) return;

    if (prompt.toLowerCase() === '/exit' || prompt.toLowerCase() === 'exit') {
      stopSyntaxSpeech();
      onExit();
      return;
    }

    setInput('');
    setError(null);
    setLiveTurns([]);
    setActiveTurnLabel(null);

    const userMsg: SyntaxMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: prompt,
      ts: nowTime(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setLoading(true);

    try {
      if (dualAiEnabled) {
        const turns: DeliberationTurn[] = [];
        const priorContext = messages
          .slice(-4)
          .map((m) => `${m.role === 'user' ? 'USER' : 'SYNTAX'}: ${m.content.slice(0, 300)}`)
          .join('\n');
        const userBlock = priorContext
          ? `RECENT CONTEXT:\n${priorContext}\n\nCURRENT TASK:\n${prompt}`
          : prompt;

        // Turn 1 — SYNTAX-ALPHA: Initial Proposal
        setActiveTurnLabel('Turn 1/4 · SYNTAX-ALPHA drafting initial proposal...');
        const t1Res = await callGeminiWithFallback({
          preferKey: 'astra',
          systemInstruction: ALPHA_TURN1_PROMPT,
          contents: [{ role: 'user', parts: [{ text: userBlock }] }],
          temperature: 0.4,
        });
        const t1: DeliberationTurn = {
          turnNumber: 1,
          agent: 'SYNTAX-ALPHA',
          roleLabel: 'Initial Proposal',
          text: extractCodeArtifacts(t1Res.text).prose,
          keyLabel: t1Res.keyLabel,
        };
        turns.push(t1);
        setLiveTurns([...turns]);

        // Turn 2 — SYNTAX-OMEGA: Critical Review #1
        setActiveTurnLabel('Turn 2/4 · SYNTAX-OMEGA auditing proposal...');
        const t2Res = await callGeminiWithFallback({
          preferKey: 'gemini',
          systemInstruction: OMEGA_TURN2_PROMPT,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `USER TASK:\n${prompt}\n\nALPHA PROPOSAL (TURN 1):\n${t1.text}\n\nList edge cases, mobile UX issues, or logic gaps.`,
                },
              ],
            },
          ],
          temperature: 0.35,
        });
        const t2: DeliberationTurn = {
          turnNumber: 2,
          agent: 'SYNTAX-OMEGA',
          roleLabel: 'Critical Review #1',
          text: extractCodeArtifacts(t2Res.text).prose,
          keyLabel: t2Res.keyLabel,
        };
        turns.push(t2);
        setLiveTurns([...turns]);

        // Turn 3 — SYNTAX-ALPHA: Refined Architecture
        setActiveTurnLabel('Turn 3/4 · SYNTAX-ALPHA refining architecture...');
        const t3Res = await callGeminiWithFallback({
          preferKey: 'astra',
          systemInstruction: ALPHA_TURN3_PROMPT,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `USER TASK:\n${prompt}\n\nALPHA PROPOSAL (TURN 1):\n${t1.text}\n\nOMEGA CRITIQUE (TURN 2):\n${t2.text}\n\nDescribe the upgraded architecture fixing every issue.`,
                },
              ],
            },
          ],
          temperature: 0.35,
        });
        const t3: DeliberationTurn = {
          turnNumber: 3,
          agent: 'SYNTAX-ALPHA',
          roleLabel: 'Refined Architecture',
          text: extractCodeArtifacts(t3Res.text).prose,
          keyLabel: t3Res.keyLabel,
        };
        turns.push(t3);
        setLiveTurns([...turns]);

        // Turn 4 — SYNTAX-OMEGA: Final Verification & Code Synthesis
        setActiveTurnLabel('Turn 4/4 · SYNTAX-OMEGA verifying & synthesizing code...');
        const t4Res = await callGeminiWithFallback({
          preferKey: 'gemini',
          systemInstruction: OMEGA_TURN4_PROMPT,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: `USER TASK:\n${prompt}\n\nTURN 1 (ALPHA):\n${t1.text}\n\nTURN 2 (OMEGA):\n${t2.text}\n\nTURN 3 (ALPHA):\n${t3.text}\n\nDeliver [OMEGA_VERIFICATION], [FINAL_SUMMARY], and [CODE_BLOCKS].`,
                },
              ],
            },
          ],
          temperature: 0.25,
        });

        const parsed4 = parseTurn4(t4Res.text);
        const t4: DeliberationTurn = {
          turnNumber: 4,
          agent: 'SYNTAX-OMEGA',
          roleLabel: 'Final Verification',
          text: extractCodeArtifacts(parsed4.verificationNote).prose,
          keyLabel: t4Res.keyLabel,
        };
        turns.push(t4);

        // Extract code blocks from both code section & summary so raw code NEVER appears in chat
        const combinedRaw = [parsed4.finalSummaryRaw, parsed4.codeSectionRaw]
          .filter(Boolean)
          .join('\n\n');
        const extracted = finalizeAppArtifacts(prompt, extractCodeArtifacts(combinedRaw));

        const assistantMsg: SyntaxMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: extracted.prose,
          rawFullContent: extracted.rawFullContent ?? combinedRaw,
          codeBlocks: extracted.codeBlocks,
          previewHtml: extracted.previewHtml,
          modelUsed: `ALPHA↔OMEGA · 2 Rounds · ${SYNTAX_MODEL}`,
          deliberationTurns: turns,
          ts: nowTime(),
        };
        setMessages([...nextHistory, assistantMsg]);
        if (voiceEnabled) {
          speakSyntaxText(extracted.prose, () => undefined);
        }
      } else {
        // Fast Single-AI Mode (still strips all code blocks into the { } Code modal)
        setActiveTurnLabel('SYNTAX is reasoning...');
        const contents = [
          ...messages.slice(-10).map((m) => ({
            role: (m.role === 'assistant' ? 'model' : 'user') as 'user' | 'model',
            parts: [{ text: m.rawFullContent ?? m.content }],
          })),
          { role: 'user' as const, parts: [{ text: prompt }] },
        ];
        const res = await callGeminiWithFallback({
          preferKey: 'astra',
          systemInstruction: SYNTAX_SINGLE_SYSTEM_PROMPT,
          contents,
          temperature: 0.35,
        });
        const extracted = finalizeAppArtifacts(prompt, extractCodeArtifacts(res.text));
        const assistantMsg: SyntaxMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          content: extracted.prose,
          rawFullContent: extracted.rawFullContent ?? res.text,
          codeBlocks: extracted.codeBlocks,
          previewHtml: extracted.previewHtml,
          modelUsed: SYNTAX_MODEL,
          ts: nowTime(),
        };
        setMessages([...nextHistory, assistantMsg]);
        if (voiceEnabled) {
          speakSyntaxText(extracted.prose, () => undefined);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach SYNTAX engine.');
    } finally {
      setLoading(false);
      setLiveTurns([]);
      setActiveTurnLabel(null);
    }
  };

  const handleToggleVoice = () => {
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    if (!next) stopSyntaxSpeech();
  };

  return (
    <div
      data-theme-isolated="true"
      className="fixed inset-0 z-50 bg-[#09090b] text-[#fafafa] flex flex-col font-sans"
    >
      {/* Minimalist Top Bar */}
      <header className="h-14 px-3 sm:px-6 border-b border-[#27272a] flex items-center justify-between gap-2 shrink-0 bg-[#09090b]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-[#f59e0b] shrink-0" aria-hidden="true" />
          <h1 className="text-sm font-semibold tracking-[0.2em] text-[#fafafa] uppercase truncate">
            SYNTAX
          </h1>
          <span className="hidden md:inline text-[11px] font-mono text-zinc-500 border-l border-[#27272a] pl-3">
            Clean Chat · 2-Round Review · Code Inspector
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setDualAiEnabled((curr) => !curr)}
            className={`inline-flex items-center gap-1 min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg border text-[11px] font-mono font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              dualAiEnabled
                ? 'border-[#f59e0b]/80 text-[#f59e0b] bg-[#f59e0b]/10'
                : 'border-[#27272a] text-zinc-400 hover:text-[#fafafa] hover:border-zinc-600'
            }`}
            title="Toggle 2-round Alpha ↔ Omega deliberation"
          >
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <span>{dualAiEnabled ? 'Dual-AI Sync: ON' : 'Single-AI'}</span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                stopSyntaxSpeech();
                setMessages([]);
                setError(null);
                setCollapsedTraces({});
              }}
              className="inline-flex items-center justify-center min-h-[38px] w-9 sm:w-auto sm:px-2.5 rounded-lg border border-[#27272a] text-xs text-zinc-400 hover:text-[#fafafa] hover:border-zinc-600 transition-colors cursor-pointer"
              title="Clear thread"
              aria-label="Clear thread"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline ml-1.5">Clear</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleVoice}
            className={`inline-flex items-center justify-center min-h-[38px] w-9 sm:w-auto sm:px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
              voiceEnabled
                ? 'border-[#f59e0b] text-[#f59e0b] bg-[#f59e0b]/10'
                : 'border-[#27272a] text-zinc-400 hover:text-[#fafafa] hover:border-zinc-600'
            }`}
            title={voiceEnabled ? 'Voice on (rate 1.02, pitch 0.94)' : 'Voice off'}
            aria-label={voiceEnabled ? 'Mute voice output' : 'Enable voice output'}
          >
            {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span className="hidden sm:inline ml-1.5">Voice</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopSyntaxSpeech();
              onExit();
            }}
            className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-lg border border-[#27272a] text-xs font-medium text-[#fafafa] hover:border-[#f59e0b] hover:text-[#f59e0b] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span className="hidden sm:inline">Exit</span>
          </button>
        </div>
      </header>

      {/* Main Message Stream — Zero raw code walls */}
      <main className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6">
        <div className="max-w-3xl mx-auto py-5 sm:py-8 space-y-6">
          {messages.length === 0 && (
            <div className="py-10 sm:py-20 space-y-6">
              <div className="space-y-2.5">
                <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#f59e0b]">
                  SYNTAX Workspace
                </p>
                <h2 className="text-2xl sm:text-3xl font-medium tracking-tight text-[#fafafa]">
                  Clean reasoning. Verified code.
                </h2>
                <p className="text-sm text-zinc-400 max-w-lg leading-relaxed">
                  Watch SYNTAX-ALPHA and SYNTAX-OMEGA run a 2-round engineering review in chat, then open finalized code inside the dedicated <span className="font-mono text-zinc-200">{'{ } Code'}</span> inspector or launch a sandboxed preview.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                {[
                  'Build a minimal dark chess board UI in one HTML file',
                  'Build a sleek dark pomodoro timer with sound alerts',
                  'Design a crisp TypeScript LRU cache module',
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => {
                      setInput(prompt);
                      textareaRef.current?.focus();
                    }}
                    className="text-left text-xs text-zinc-300 px-3 py-2.5 rounded-lg border border-[#27272a] bg-[#0f0f12] hover:border-[#f59e0b]/70 hover:text-[#fafafa] transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="border-b border-[#27272a] pb-5">
                  <div className="flex items-center gap-2 mb-1.5 text-[11px] font-mono text-zinc-500 uppercase tracking-wider">
                    <span>You</span>
                    <span>·</span>
                    <span>{msg.ts}</span>
                  </div>
                  <p className="text-[15px] text-[#fafafa] leading-relaxed whitespace-pre-wrap">
                    {msg.content}
                  </p>
                </div>
              );
            }

            const codeBlocks = msg.codeBlocks ?? [];
            const hasCode = codeBlocks.length > 0;

            return (
              <article key={msg.id} className="border-b border-[#27272a] pb-6 space-y-4">
                <div className="flex items-center gap-2 flex-wrap text-[11px] font-mono text-zinc-500 uppercase tracking-wider">
                  <span className="text-[#f59e0b] font-semibold">SYNTAX</span>
                  {msg.modelUsed && (
                    <>
                      <span>·</span>
                      <span>{msg.modelUsed}</span>
                    </>
                  )}
                  <span>·</span>
                  <span>{msg.ts}</span>
                </div>

                {/* Visible 2-Round (4-Turn) AI-to-AI Deliberation */}
                {msg.deliberationTurns && msg.deliberationTurns.length > 0 && (
                  <div className="rounded-xl border border-[#27272a] bg-[#0e0e11] overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedTraces((prev) => ({
                          ...prev,
                          [msg.id]: !prev[msg.id],
                        }))
                      }
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-[11px] font-mono hover:bg-[#141418] transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5 text-[#f59e0b] font-semibold tracking-wide truncate">
                        <Zap className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          ALPHA ↔ OMEGA // 2-ROUND DELIBERATION ({msg.deliberationTurns.length} TURNS)
                        </span>
                      </span>
                      {collapsedTraces[msg.id] ? (
                        <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
                      ) : (
                        <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
                      )}
                    </button>

                    {!collapsedTraces[msg.id] && (
                      <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[#27272a] space-y-2.5">
                        {msg.deliberationTurns.map((turn) => {
                          const isAlpha = turn.agent === 'SYNTAX-ALPHA';
                          return (
                            <div
                              key={turn.turnNumber}
                              className={`pl-3 border-l-2 space-y-0.5 ${
                                isAlpha ? 'border-zinc-500' : 'border-[#f59e0b]'
                              }`}
                            >
                              <div className="flex items-center gap-2 flex-wrap text-[10.5px] font-mono uppercase tracking-wider">
                                <span
                                  className={
                                    isAlpha
                                      ? 'text-[#fafafa] font-semibold'
                                      : 'text-[#f59e0b] font-semibold'
                                  }
                                >
                                  Turn {turn.turnNumber} · {turn.agent}
                                </span>
                                <span className="text-zinc-500">— {turn.roleLabel}</span>
                                <span className="text-zinc-600">({turn.keyLabel})</span>
                              </div>
                              <p className="text-[12.5px] leading-relaxed text-zinc-300">
                                {turn.text}
                              </p>
                            </div>
                          );
                        })}
                        <div className="text-[11px] font-mono text-emerald-400 font-semibold pt-1">
                          [CONSENSUS LOCKED]: Final verified summary below{hasCode ? ' · Code staged in { } Code modal.' : '.'}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Concise Final Summary Only (zero raw code walls) */}
                <div className="space-y-2">
                  <div className="text-[10.5px] font-mono uppercase tracking-wider text-zinc-500">
                    Final Result
                  </div>
                  <FormattedProse text={msg.content} />
                </div>

                {/* Action Bar: { } Code | ▶ Run Live Preview | Copy | Download */}
                <div className="flex flex-wrap items-center gap-2 pt-1 relative">
                  {hasCode && (
                    <button
                      type="button"
                      onClick={() =>
                        setCodeModal({
                          messageId: msg.id,
                          blocks: codeBlocks,
                          previewHtml: msg.previewHtml ?? null,
                          activeIdx: 0,
                        })
                      }
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg border border-zinc-600 bg-[#16161b] text-xs font-mono font-semibold text-[#fafafa] hover:border-[#f59e0b] hover:text-[#f59e0b] transition-colors cursor-pointer"
                    >
                      <Code2 className="w-4 h-4" />
                      <span>{'{ }'} Code</span>
                      {codeBlocks.length > 1 && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">
                          {codeBlocks.length}
                        </span>
                      )}
                    </button>
                  )}

                  {msg.previewHtml && (
                    <button
                      type="button"
                      onClick={() => setPreviewHtml(msg.previewHtml!)}
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[#f59e0b]/70 bg-[#f59e0b]/10 text-xs font-semibold text-[#f59e0b] hover:bg-[#f59e0b]/20 transition-colors cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" /> ▶ Run Live Preview
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopy(msg.id, msg.rawFullContent ?? msg.content)}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-[#27272a] text-xs font-medium text-zinc-300 hover:text-[#fafafa] hover:border-zinc-500 transition-colors cursor-pointer"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#f59e0b]" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </>
                    )}
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setDownloadMenuId((curr) => (curr === msg.id ? null : msg.id))
                      }
                      className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-[#27272a] text-xs font-medium text-zinc-300 hover:text-[#fafafa] hover:border-zinc-500 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Download
                    </button>
                    {downloadMenuId === msg.id && (
                      <div className="absolute left-0 top-full mt-1 z-20 flex bg-[#111114] border border-[#27272a] rounded-lg overflow-hidden shadow-xl">
                        <button
                          type="button"
                          onClick={() => {
                            downloadTextFile(
                              msg.rawFullContent ?? msg.content,
                              `syntax-${msg.id}.md`,
                              'text/markdown;charset=utf-8'
                            );
                            setDownloadMenuId(null);
                          }}
                          className="min-h-[36px] px-3.5 py-1.5 text-xs font-mono text-zinc-200 hover:bg-[#1e1e24] hover:text-[#f59e0b] cursor-pointer"
                        >
                          .md
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            downloadTextFile(
                              msg.rawFullContent ?? msg.content,
                              `syntax-${msg.id}.txt`,
                              'text/plain;charset=utf-8'
                            );
                            setDownloadMenuId(null);
                          }}
                          className="min-h-[36px] px-3.5 py-1.5 text-xs font-mono text-zinc-200 border-l border-[#27272a] hover:bg-[#1e1e24] hover:text-[#f59e0b] cursor-pointer"
                        >
                          .txt
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}

          {/* Live Streaming 2-Round Deliberation In Progress */}
          {loading && (
            <div className="rounded-xl border border-[#27272a] bg-[#0e0e11] p-3.5 space-y-3">
              {liveTurns.length > 0 && (
                <div className="space-y-2.5">
                  {liveTurns.map((turn) => {
                    const isAlpha = turn.agent === 'SYNTAX-ALPHA';
                    return (
                      <div
                        key={turn.turnNumber}
                        className={`pl-3 border-l-2 space-y-0.5 ${
                          isAlpha ? 'border-zinc-500' : 'border-[#f59e0b]'
                        }`}
                      >
                        <div className="flex items-center gap-2 text-[10.5px] font-mono uppercase tracking-wider">
                          <span className={isAlpha ? 'text-[#fafafa] font-semibold' : 'text-[#f59e0b] font-semibold'}>
                            Turn {turn.turnNumber} · {turn.agent}
                          </span>
                          <span className="text-zinc-500">— {turn.roleLabel}</span>
                        </div>
                        <p className="text-[12.5px] leading-relaxed text-zinc-300">{turn.text}</p>
                      </div>
                    );
                  })}
                </div>
              )}
              <div className="flex items-center gap-2 text-xs font-mono text-[#f59e0b]">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>{activeTurnLabel || 'SYNTAX is reasoning...'}</span>
              </div>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg border border-red-900/60 bg-red-950/30 text-xs text-red-300">
              {error}
            </div>
          )}

          <div ref={endRef} />
        </div>
      </main>

      {/* Clean Input Composer */}
      <footer className="border-t border-[#27272a] bg-[#09090b] px-4 sm:px-6 py-3 shrink-0">
        <form
          onSubmit={handleSend}
          className="max-w-3xl mx-auto flex items-end gap-2 bg-[#111114] border border-[#27272a] focus-within:border-[#f59e0b]/80 rounded-xl px-3 py-2 transition-colors"
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSend();
              }
            }}
            placeholder="Message SYNTAX..."
            className="flex-1 bg-transparent resize-none max-h-36 py-1.5 text-base sm:text-sm text-[#fafafa] placeholder:text-zinc-500 focus:outline-none leading-relaxed"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-[#f59e0b] text-[#09090b] hover:bg-[#fbbf24] disabled:opacity-35 transition-colors cursor-pointer shrink-0"
            aria-label="Send message to SYNTAX"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </form>
      </footer>

      {/* Dedicated Full-Screen Code Inspector Drawer / Modal */}
      {codeModal && (
        <div
          className="fixed inset-0 z-[72] bg-black/90 flex items-center justify-center p-2 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Code Inspector"
          onClick={() => setCodeModal(null)}
        >
          <div
            className="w-full max-w-4xl h-[90vh] bg-[#0b0b0f] border border-[#27272a] rounded-xl flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Inspector Header */}
            <div className="px-3.5 sm:px-4 py-2.5 border-b border-[#27272a] bg-[#111116] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Code2 className="w-4 h-4 text-[#f59e0b] shrink-0" />
                <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[#fafafa] truncate">
                  Code Inspector
                </span>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                {codeModal.previewHtml && (
                  <button
                    type="button"
                    onClick={() => setPreviewHtml(codeModal.previewHtml!)}
                    className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-md border border-[#f59e0b]/70 bg-[#f59e0b]/10 text-[11px] font-semibold text-[#f59e0b] hover:bg-[#f59e0b]/20 cursor-pointer"
                  >
                    <Play className="w-3 h-3" /> Preview
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const active = codeModal.blocks[codeModal.activeIdx];
                    if (active) void handleCopy(`modal-${codeModal.messageId}-${codeModal.activeIdx}`, active.code);
                  }}
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-md border border-[#27272a] text-[11px] font-mono text-zinc-200 hover:border-zinc-500 cursor-pointer"
                >
                  {copiedId === `modal-${codeModal.messageId}-${codeModal.activeIdx}` ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#f59e0b]" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy Code
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const active = codeModal.blocks[codeModal.activeIdx];
                    if (active) downloadTextFile(active.code, active.fileName, 'text/plain;charset=utf-8');
                  }}
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 rounded-md border border-[#27272a] text-[11px] font-mono text-zinc-200 hover:border-zinc-500 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Download File
                </button>
                <button
                  type="button"
                  onClick={() => setCodeModal(null)}
                  className="inline-flex items-center justify-center min-h-[34px] w-8 rounded-md text-zinc-400 hover:text-[#fafafa] cursor-pointer"
                  aria-label="Close Code Inspector"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Multi-file Tab Bar */}
            {codeModal.blocks.length > 1 && (
              <div className="px-3 py-1.5 border-b border-[#27272a] bg-[#0e0e12] flex items-center gap-1.5 overflow-x-auto shrink-0">
                {codeModal.blocks.map((blk, idx) => (
                  <button
                    key={`${blk.fileName}-${idx}`}
                    type="button"
                    onClick={() => setCodeModal({ ...codeModal, activeIdx: idx })}
                    className={`px-2.5 py-1 rounded text-[11px] font-mono whitespace-nowrap cursor-pointer transition-colors ${
                      idx === codeModal.activeIdx
                        ? 'bg-[#f59e0b]/15 text-[#f59e0b] border border-[#f59e0b]/60'
                        : 'text-zinc-400 border border-transparent hover:text-[#fafafa]'
                    }`}
                  >
                    {blk.fileName}
                  </button>
                ))}
              </div>
            )}

            {/* Syntax-Highlighted Source View */}
            {codeModal.blocks[codeModal.activeIdx] && (
              <div className="flex-1 min-h-0 overflow-auto p-3 sm:p-4 font-mono text-[12px] sm:text-[12.5px] leading-relaxed">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500 pb-2 mb-2 border-b border-[#27272a]/70 flex items-center justify-between">
                  <span>{codeModal.blocks[codeModal.activeIdx].fileName}</span>
                  <span>
                    {codeModal.blocks[codeModal.activeIdx].lang} ·{' '}
                    {codeModal.blocks[codeModal.activeIdx].code.split('\n').length} lines
                  </span>
                </div>
                <table className="w-full border-collapse">
                  <tbody>
                    {codeModal.blocks[codeModal.activeIdx].code.split('\n').map((line, i) => (
                      <tr key={i} className="align-top">
                        <td className="select-none pr-3 text-right text-zinc-600 tabular-nums w-8">
                          {i + 1}
                        </td>
                        <td className="whitespace-pre text-zinc-200">
                          {renderHighlightedLine(line, i)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full-Screen Edge-to-Edge Live Preview (100vw x 100vh, zero browser chrome/URL bar) */}
      {previewHtml && (
        <div
          className="fixed inset-0 z-[78] w-screen h-screen bg-[#09090b]"
          role="dialog"
          aria-modal="true"
          aria-label="Live App Preview"
        >
          <iframe
            ref={previewIframeRef}
            title="SYNTAX Live App Preview"
            sandbox="allow-scripts allow-forms"
            srcDoc={previewHtml}
            className="w-full h-full border-0 bg-[#09090b]"
          />
          <button
            type="button"
            onClick={() => setPreviewHtml(null)}
            className="fixed top-3 right-3 z-[79] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-black/75 border border-white/20 text-xs font-semibold text-white shadow-lg backdrop-blur-md hover:bg-black/95 hover:border-[#f59e0b] transition-colors cursor-pointer"
            aria-label="Close Live Preview"
          >
            <X className="w-3.5 h-3.5" /> Close Preview
          </button>
        </div>
      )}
    </div>
  );
}
