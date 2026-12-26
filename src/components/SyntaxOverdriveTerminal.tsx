import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Loader2,
  Play,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { getAstraApiKey } from '../utils/astraClient';
import { getGeminiApiKey } from '../utils/geminiClient';

interface SyntaxOverdriveTerminalProps {
  onExit: () => void;
}

interface SyntaxMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  modelUsed?: string;
  ts: string;
}

interface CodeBlockSegment {
  type: 'code';
  lang: string;
  code: string;
}

interface TextSegment {
  type: 'text';
  text: string;
}

type MessageSegment = CodeBlockSegment | TextSegment;

const SYNTAX_MODELS = ['gemini-3.5-flash-lite'] as const;

const SYNTAX_SYSTEM_PROMPT = `You are SYNTAX, an ultra-clean, zero-fluff engineering and strategic reasoning workspace.
Rules:
- Give direct, precise, high-signal answers immediately. No greetings, no filler, no pleasantries, no disclaimers.
- Use clean Markdown with clear headings, concise bullet points, and complete runnable code blocks.
- When generating HTML/CSS/JS interfaces or tools, output a single self-contained fenced \`\`\`html code block so the user can run a live preview immediately.
- If a task is ambiguous, state the cleanest assumption in one short line and deliver the solution.`;

function nowTime(): string {
  return new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
}

function parseMessageSegments(raw: string): MessageSegment[] {
  const segments: MessageSegment[] = [];
  const regex = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null = null;

  while ((match = regex.exec(raw)) !== null) {
    if (match.index > lastIdx) {
      const textChunk = raw.slice(lastIdx, match.index);
      if (textChunk.trim()) segments.push({ type: 'text', text: textChunk });
    }
    segments.push({
      type: 'code',
      lang: (match[1] || 'text').toLowerCase(),
      code: match[2].replace(/\n$/, ''),
    });
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < raw.length) {
    const rest = raw.slice(lastIdx);
    if (rest.trim()) segments.push({ type: 'text', text: rest });
  }

  return segments.length > 0 ? segments : [{ type: 'text', text: raw }];
}

/**
 * Extracts runnable HTML/CSS/JS from an assistant reply for the sandboxed live preview.
 * Returns null when no HTML/CSS/JS web code is detected.
 */
function extractPreviewHtml(raw: string): string | null {
  const segments = parseMessageSegments(raw);
  const codeBlocks = segments.filter((s): s is CodeBlockSegment => s.type === 'code');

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
      return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;background:#09090b;color:#fafafa;display:flex;align-items:center;justify-content:center;min-height:100vh;}</style></head><body>${trimmed}</body></html>`;
    }
    return trimmed;
  }

  const cssBlock = codeBlocks.find((b) => b.lang === 'css');
  const jsBlock = codeBlocks.find((b) => b.lang === 'js' || b.lang === 'javascript');
  if (cssBlock && jsBlock) {
    return `<!doctype html><html><head><meta charset="utf-8"><style>${cssBlock.code}</style></head><body><script>${jsBlock.code}</script></body></html>`;
  }
  return null;
}

function speakSyntaxText(text: string, onDone: () => void): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onDone();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    // Strip markdown fences & symbols for clean spoken delivery
    const cleaned = text
      .replace(/```[\s\S]*?```/g, ' Code block provided. ')
      .replace(/[#*_`>~]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1200);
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

function triggerTextDownload(content: string, ext: 'md' | 'txt', id: string): void {
  const mime = ext === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8';
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `syntax-${id}.${ext}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 500);
}

async function callSyntaxGemini(
  history: SyntaxMessage[],
  userPrompt: string
): Promise<{ text: string; modelUsed: string }> {
  const apiKeys = Array.from(
    new Set([getAstraApiKey(), getGeminiApiKey()].filter((k) => Boolean(k)))
  );
  if (apiKeys.length === 0) {
    throw new Error('Missing API key (VITE_ASTRA_API_KEY or VITE_GEMINI_API_KEY).');
  }

  const contents = [
    ...history.slice(-12).map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    {
      role: 'user',
      parts: [{ text: userPrompt }],
    },
  ];

  let lastError = 'Model request failed.';

  for (const apiKey of apiKeys) {
    for (const model of SYNTAX_MODELS) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(apiKey)}`;

        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: SYNTAX_SYSTEM_PROMPT }],
            },
            contents,
            generationConfig: {
              temperature: 0.35,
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
          lastError = data?.error?.message || `HTTP ${resp.status} on ${model}`;
          continue;
        }

        const text = (data?.candidates?.[0]?.content?.parts ?? [])
          .map((p) => (typeof p.text === 'string' ? p.text : ''))
          .join('')
          .trim();

        if (text) {
          return { text, modelUsed: model };
        }
        lastError = `Empty response from ${model}.`;
      } catch (err) {
        lastError = err instanceof Error ? err.message : `Network error on ${model}`;
      }
    }
  }

  throw new Error(lastError);
}

/**
 * Clean, zero-fluff React markdown renderer (no dangerouslySetInnerHTML).
 */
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
    <div className="space-y-1.5 text-[14px] leading-relaxed text-zinc-200">
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={idx} className="text-[13px] font-semibold uppercase tracking-wide text-[#f59e0b] pt-2">
              {renderInlineText(trimmed.slice(4))}
            </h4>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={idx} className="text-[15px] font-semibold text-[#fafafa] pt-2">
              {renderInlineText(trimmed.slice(3))}
            </h3>
          );
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h2 key={idx} className="text-[17px] font-semibold text-[#fafafa] pt-2">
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
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [downloadMenuId, setDownloadMenuId] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Switch viewport to crisp Android mobile mode while SYNTAX is open, and restore on exit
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
  }, [messages, loading]);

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
      const reply = await callSyntaxGemini(messages, prompt);
      const assistantMsg: SyntaxMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: reply.text,
        modelUsed: reply.modelUsed,
        ts: nowTime(),
      };
      setMessages([...nextHistory, assistantMsg]);
      if (voiceEnabled) {
        speakSyntaxText(reply.text, () => undefined);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach SYNTAX engine.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleVoice = () => {
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    if (!next) stopSyntaxSpeech();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#09090b] text-[#fafafa] flex flex-col font-sans">
      {/* Minimalist Top Bar */}
      <header className="h-14 px-4 sm:px-6 border-b border-[#27272a] flex items-center justify-between shrink-0 bg-[#09090b]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-2 h-2 rounded-full bg-[#f59e0b] shrink-0" aria-hidden="true" />
          <h1 className="text-sm font-semibold tracking-[0.22em] text-[#fafafa] uppercase truncate">
            SYNTAX
          </h1>
          <span className="hidden sm:inline text-[11px] font-mono text-zinc-500 border-l border-[#27272a] pl-3">
            Direct Reasoning · Code · Preview
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                stopSyntaxSpeech();
                setMessages([]);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#27272a] text-xs text-zinc-400 hover:text-[#fafafa] hover:border-zinc-600 transition-colors cursor-pointer"
              title="Clear thread"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          )}
              <button
                type="button"
                onClick={handleToggleVoice}
                className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  voiceEnabled
                    ? 'border-[#f59e0b] text-[#f59e0b] bg-[#f59e0b]/10'
                    : 'border-[#27272a] text-zinc-400 hover:text-[#fafafa] hover:border-zinc-600'
                }`}
                title={voiceEnabled ? 'Voice on (rate 1.02, pitch 0.94)' : 'Voice off'}
                aria-label={voiceEnabled ? 'Mute voice output' : 'Enable voice output'}
              >
                {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                <span className="hidden sm:inline">Voice</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  stopSyntaxSpeech();
                  onExit();
                }}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[#27272a] text-xs font-medium text-[#fafafa] hover:border-[#f59e0b] hover:text-[#f59e0b] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
                Exit
              </button>
            </div>
          </header>

      {/* Main Message Stream */}
      <main className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6">
        <div className="max-w-3xl mx-auto py-5 sm:py-8 space-y-6">
          {messages.length === 0 && (
            <div className="py-10 sm:py-20 space-y-6">
              <div className="space-y-2.5">
                <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#f59e0b]">
                  SYNTAX Workspace
                </p>
                <h2 className="text-2xl sm:text-3xl font-medium tracking-tight text-[#fafafa]">
                  Direct answers. Clean code. Zero clutter.
                </h2>
                <p className="text-sm text-zinc-400 max-w-lg leading-relaxed">
                  Ask for architecture plans, scripts, structured notes, or single-file HTML/CSS/JS tools with instant sandboxed live preview.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                {[
                  'Build a minimal dark pomodoro timer in one HTML file',
                  'Write a clean TypeScript debounce utility with types',
                  'Draft a crisp 1-page technical spec template in Markdown',
                ].map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => {
                      setInput(prompt);
                      textareaRef.current?.focus();
                    }}
                    className="text-left text-xs text-zinc-300 px-3 py-2 rounded-lg border border-[#27272a] bg-[#0f0f12] hover:border-[#f59e0b]/70 hover:text-[#fafafa] transition-colors cursor-pointer"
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

            const segments = parseMessageSegments(msg.content);
            const runnableHtml = extractPreviewHtml(msg.content);

            return (
              <article key={msg.id} className="border-b border-[#27272a] pb-6 space-y-4">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-zinc-500 uppercase tracking-wider">
                  <div className="flex items-center gap-2">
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
                </div>

                <div className="space-y-3">
                  {segments.map((seg, i) => {
                    if (seg.type === 'text') {
                      return <FormattedProse key={i} text={seg.text} />;
                    }
                    const blockId = `${msg.id}-code-${i}`;
                    return (
                      <div
                        key={blockId}
                        className="rounded-lg border border-[#27272a] bg-[#0e0e11] overflow-hidden"
                      >
                        <div className="px-3 py-1.5 border-b border-[#27272a] bg-[#141418] flex items-center justify-between text-[11px] font-mono text-zinc-400">
                          <span className="uppercase">{seg.lang}</span>
                          <button
                            type="button"
                            onClick={() => void handleCopy(blockId, seg.code)}
                            className="inline-flex items-center gap-1 hover:text-[#fafafa] transition-colors cursor-pointer"
                          >
                            {copiedId === blockId ? (
                              <>
                                <Check className="w-3 h-3 text-[#f59e0b]" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" /> Copy code
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="p-3.5 overflow-x-auto text-[12.5px] leading-relaxed font-mono text-zinc-200">
                          <code>{seg.code}</code>
                        </pre>
                      </div>
                    );
                  })}
                </div>

                {/* Practical Mobile-Friendly Workspace Actions on Every Reply */}
                <div className="flex flex-wrap items-center gap-2 pt-1 relative">
                  <button
                    type="button"
                    onClick={() => void handleCopy(msg.id, msg.content)}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#27272a] text-xs font-medium text-zinc-300 hover:text-[#fafafa] hover:border-zinc-500 transition-colors cursor-pointer"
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
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg border border-[#27272a] text-xs font-medium text-zinc-300 hover:text-[#fafafa] hover:border-zinc-500 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Download
                    </button>
                    {downloadMenuId === msg.id && (
                      <div className="absolute left-0 top-full mt-1 z-20 flex bg-[#111114] border border-[#27272a] rounded-lg overflow-hidden shadow-xl">
                        <button
                          type="button"
                          onClick={() => {
                            triggerTextDownload(msg.content, 'md', msg.id);
                            setDownloadMenuId(null);
                          }}
                          className="min-h-[36px] px-3.5 py-1.5 text-xs font-mono text-zinc-200 hover:bg-[#1e1e24] hover:text-[#f59e0b] cursor-pointer"
                        >
                          .md
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            triggerTextDownload(msg.content, 'txt', msg.id);
                            setDownloadMenuId(null);
                          }}
                          className="min-h-[36px] px-3.5 py-1.5 text-xs font-mono text-zinc-200 border-l border-[#27272a] hover:bg-[#1e1e24] hover:text-[#f59e0b] cursor-pointer"
                        >
                          .txt
                        </button>
                      </div>
                    )}
                  </div>

                  {runnableHtml && (
                    <button
                      type="button"
                      onClick={() => setPreviewHtml(runnableHtml)}
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-lg border border-[#f59e0b]/70 bg-[#f59e0b]/10 text-xs font-semibold text-[#f59e0b] hover:bg-[#f59e0b]/20 transition-colors cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" /> ▶ Run Live Preview
                    </button>
                  )}
                </div>
              </article>
            );
          })}

          {loading && (
            <div className="flex items-center gap-2 text-xs font-mono text-zinc-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#f59e0b]" />
              <span>SYNTAX is reasoning...</span>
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

      {/* Sandboxed HTML/CSS/JS Live Preview Modal (no allow-same-origin) */}
      {previewHtml && (
        <div
          className="fixed inset-0 z-[75] bg-black/85 flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Sandboxed Live Preview"
          onClick={() => setPreviewHtml(null)}
        >
          <div
            className="w-full max-w-5xl h-[85vh] bg-[#09090b] border border-[#27272a] rounded-xl flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-11 px-4 border-b border-[#27272a] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 text-xs font-mono text-zinc-300">
                <span className="w-2 h-2 rounded-full bg-[#f59e0b]" />
                <span>Sandboxed Live Preview</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewHtml(null)}
                className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-[#fafafa] cursor-pointer"
              >
                <X className="w-4 h-4" /> Close
              </button>
            </div>
            <iframe
              title="SYNTAX Live Preview"
              sandbox="allow-scripts"
              srcDoc={previewHtml}
              className="flex-1 w-full bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
}
