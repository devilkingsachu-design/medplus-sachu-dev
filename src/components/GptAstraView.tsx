import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  FileDown,
  FileQuestion,
  Loader2,
  Mic,
  MicOff,
  Moon,
  Paperclip,
  Plus,
  RotateCcw,
  Square,
  Sun,
  X,
  XCircle,
} from 'lucide-react';
import { auth } from '../firebase';
import {
  AstraQuizQuestion,
  AstraSimpleAttachment,
  exportAnswerToPdf,
  fileToAstraAttachment,
  generateQuizFromAnswer,
  getGptAstraApiKey,
  sendGptAstraChatMessage,
} from '../utils/gptAstraChatEngine';
import {
  JarvisIsolateTarget,
  JarvisNavTarget,
  parseJarvisVoiceCommand,
} from '../utils/jarvisVoiceCommands';
import { extractStudentFirstName } from '../utils/userNameParser';
import { useVoiceInput } from '../utils/useVoiceInput';
import { SatanOverdriveTerminal } from './SatanOverdriveTerminal';
import { SyntaxOverdriveTerminal } from './SyntaxOverdriveTerminal';

interface GptAstraViewProps {
  studentName?: string;
  studentEmail?: string;
  theme?: AstraTheme;
  onToggleTheme?: () => void;
  onVoiceNavigate?: (tab: JarvisNavTarget, isolateTarget?: JarvisIsolateTarget) => void;
  onVoiceActiveChange?: (active: boolean) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  topicPrompt?: string;
  attachments?: Array<{ id: string; name: string; previewUrl: string }>;
  isError?: boolean;
  quizLoading?: boolean;
  quizError?: string | null;
  quizQuestions?: AstraQuizQuestion[];
  quizAnswers?: Record<number, number>;
  quizOpen?: boolean;
}

type AstraTheme = 'dark' | 'light';

const THEME_STORAGE_KEY = 'medplus_gpt_astra_theme';

function readInitialTheme(): AstraTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function renderInlineMarkdown(text: string, isDark: boolean, keyPrefix: string): React.ReactNode {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
  return tokens.map((token, idx) => {
    if (token.startsWith('**') && token.endsWith('**') && token.length > 4) {
      return (
        <strong
          key={`${keyPrefix}-b-${idx}`}
          className={isDark ? 'font-semibold text-white' : 'font-semibold text-neutral-950'}
        >
          {token.slice(2, -2)}
        </strong>
      );
    }
    if (token.startsWith('`') && token.endsWith('`') && token.length > 2) {
      return (
        <code
          key={`${keyPrefix}-c-${idx}`}
          className={`px-1.5 py-0.5 rounded font-mono text-[0.88em] ${
            isDark
              ? 'bg-white/10 text-neutral-100'
              : 'bg-neutral-100 text-neutral-900 border border-neutral-200'
          }`}
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    if (token.startsWith('*') && token.endsWith('*') && token.length > 2) {
      return (
        <em key={`${keyPrefix}-i-${idx}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{token}</React.Fragment>;
  });
}

function MarkdownMessage({ content, isDark }: { content: string; isDark: boolean }) {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(
        <div
          key={`code-${i}`}
          className={`my-3 rounded-xl overflow-hidden border ${
            isDark
              ? 'bg-[#141414] border-white/10 text-neutral-100'
              : 'bg-neutral-900 border-neutral-800 text-neutral-100'
          }`}
        >
          {lang && (
            <div className="px-3.5 py-1.5 text-[11px] font-mono text-neutral-400 border-b border-white/10">
              {lang}
            </div>
          )}
          <pre className="p-3.5 overflow-x-auto text-xs sm:text-[13px] font-mono leading-relaxed">
            <code>{codeLines.join('\n')}</code>
          </pre>
        </div>
      );
      continue;
    }

    // Horizontal rule
    if (/^-{3,}$|^\*{3,}$/.test(trimmed)) {
      blocks.push(
        <hr
          key={`hr-${i}`}
          className={isDark ? 'my-4 border-white/10' : 'my-4 border-neutral-200'}
        />
      );
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const headingClass =
        level === 1
          ? 'text-xl sm:text-2xl font-bold mt-5 mb-2 tracking-tight'
          : level === 2
            ? 'text-lg sm:text-xl font-bold mt-4 mb-2 tracking-tight'
            : level === 3
              ? 'text-base sm:text-lg font-semibold mt-3.5 mb-1.5'
              : 'text-sm sm:text-base font-semibold mt-3 mb-1';
      blocks.push(
        <h3
          key={`h-${i}`}
          className={`${headingClass} ${isDark ? 'text-white' : 'text-neutral-950'}`}
        >
          {renderInlineMarkdown(text, isDark, `h-${i}`)}
        </h3>
      );
      i += 1;
      continue;
    }

    // Markdown table
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      const tableRows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const rowText = lines[i].trim();
        if (!/^\|[\s:|-]+\|$/.test(rowText)) {
          tableRows.push(
            rowText
              .slice(1, -1)
              .split('|')
              .map((cell) => cell.trim())
          );
        }
        i += 1;
      }
      if (tableRows.length > 0) {
        const [head, ...body] = tableRows;
        blocks.push(
          <div key={`tbl-${i}`} className="my-3 overflow-x-auto">
            <table
              className={`w-full text-left border-collapse text-xs sm:text-sm rounded-lg overflow-hidden border ${
                isDark ? 'border-white/15' : 'border-neutral-200'
              }`}
            >
              <thead>
                <tr className={isDark ? 'bg-white/5' : 'bg-neutral-100'}>
                  {head.map((cell, cIdx) => (
                    <th
                      key={`th-${cIdx}`}
                      className={`px-3 py-2 font-semibold border-b ${
                        isDark
                          ? 'border-white/15 text-white'
                          : 'border-neutral-200 text-neutral-900'
                      }`}
                    >
                      {renderInlineMarkdown(cell, isDark, `th-${i}-${cIdx}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {body.map((row, rIdx) => (
                  <tr
                    key={`tr-${rIdx}`}
                    className={
                      isDark
                        ? 'border-b border-white/10 last:border-b-0'
                        : 'border-b border-neutral-100 last:border-b-0'
                    }
                  >
                    {row.map((cell, cIdx) => (
                      <td
                        key={`td-${cIdx}`}
                        className={`px-3 py-2 align-top ${
                          isDark ? 'text-neutral-200' : 'text-neutral-800'
                        }`}
                      >
                        {renderInlineMarkdown(cell, isDark, `td-${i}-${rIdx}-${cIdx}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      }
      continue;
    }

    // Bullet list
    if (/^[-*+]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^[-*+]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-2 pl-5 space-y-1.5 list-disc">
          {items.map((item, idx) => (
            <li key={`li-${idx}`} className="leading-relaxed">
              {renderInlineMarkdown(item, isDark, `ul-${i}-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-2 pl-5 space-y-1.5 list-decimal">
          {items.map((item, idx) => (
            <li key={`oli-${idx}`} className="leading-relaxed">
              {renderInlineMarkdown(item, isDark, `ol-${i}-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (gather contiguous non-special lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^```|^#{1,4}\s+|^\|.+\|$|^[-*+]\s+|^\d+\.\s+|^-{3,}$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push(
      <p key={`p-${i}`} className="my-2 leading-7">
        {renderInlineMarkdown(paraLines.join(' '), isDark, `p-${i}`)}
      </p>
    );
  }

  return <div className="space-y-0.5 text-[15px]">{blocks}</div>;
}

export function GptAstraView({
  studentName,
  studentEmail,
  theme: controlledTheme,
  onToggleTheme,
  onVoiceActiveChange,
}: GptAstraViewProps) {
  const studentFirstName = extractStudentFirstName(
    studentName ?? auth.currentUser?.displayName ?? undefined,
    studentEmail ?? auth.currentUser?.email ?? undefined
  );

  const [localTheme, setLocalTheme] = useState<AstraTheme>(readInitialTheme);
  const theme: AstraTheme = controlledTheme ?? localTheme;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<AstraSimpleAttachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [satanActive, setSatanActive] = useState(false);
  const [satanMuted, setSatanMuted] = useState(false);
  const [syntaxActive, setSyntaxActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const quizAbortMapRef = useRef<Record<string, AbortController>>({});
  const mountedRef = useRef(true);

  const isDark = theme === 'dark';

  const openSecretProtocol = (protocol: 'satan' | 'syntax') => {
    setInput('');
    if (protocol === 'satan') {
      setSyntaxActive(false);
      setSatanActive(true);
    } else {
      setSatanActive(false);
      setSyntaxActive(true);
    }
  };

  const voiceInput = useVoiceInput((transcript) => {
    const spokenCmd = parseJarvisVoiceCommand(transcript);
    if (spokenCmd?.kind === 'call_satan') {
      openSecretProtocol('satan');
      return;
    }
    if (spokenCmd?.kind === 'call_syntax') {
      openSecretProtocol('syntax');
      return;
    }
    setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
  });

  useEffect(() => {
    onVoiceActiveChange?.(voiceInput.isListening);
  }, [voiceInput.isListening, onVoiceActiveChange]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
      for (const ctrl of Object.values(quizAbortMapRef.current)) {
        ctrl.abort();
      }
      onVoiceActiveChange?.(false);
    };
  }, [onVoiceActiveChange]);

  useEffect(() => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, loading]);

  // Auto-resize composer textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  const handleToggleTheme = () => {
    if (onToggleTheme) {
      onToggleTheme();
      return;
    }
    setLocalTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleNewChat = () => {
    abortRef.current?.abort();
    for (const ctrl of Object.values(quizAbortMapRef.current)) {
      ctrl.abort();
    }
    quizAbortMapRef.current = {};
    setMessages([]);
    setInput('');
    setAttachments([]);
    setLoading(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    try {
      const encoded = await Promise.all(files.slice(0, 6).map(fileToAstraAttachment));
      if (!mountedRef.current) return;
      setAttachments((prev) => [...prev, ...encoded].slice(0, 6));
    } catch {
      // Ignore unreadable files silently
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();

    if (trimmed.toLowerCase() === '/satan') {
      openSecretProtocol('satan');
      return;
    }
    if (trimmed.toLowerCase() === '/syntax') {
      openSecretProtocol('syntax');
      return;
    }

    if ((!trimmed && attachments.length === 0) || loading) return;

    const currentAttachments = [...attachments];
    const displayPrompt = trimmed || 'Analyze the attached image thoroughly.';

    const historyPayload = messages
      .filter((m) => !m.isError)
      .map((m) => ({ role: m.role, text: m.text }));

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: displayPrompt,
      attachments: currentAttachments.map((a) => ({
        id: a.id,
        name: a.name,
        previewUrl: a.previewUrl,
      })),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setAttachments([]);
    setLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const answer = await sendGptAstraChatMessage({
        prompt: displayPrompt,
        history: historyPayload,
        attachments: currentAttachments,
        studentFirstName,
        signal: controller.signal,
      });

      if (!mountedRef.current) return;
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: answer,
          topicPrompt: displayPrompt,
        },
      ]);
    } catch (err) {
      if (!mountedRef.current) return;
      const msg =
        controller.signal.aborted
          ? 'Generation stopped.'
          : err instanceof Error
            ? err.message
            : 'Unable to reach GPT Astra right now. Please try again.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: msg,
          isError: true,
        },
      ]);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      if (mountedRef.current) setLoading(false);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const handleCopyMessage = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === msg.id ? null : curr));
      }, 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadPdf = (msg: ChatMessage) => {
    exportAnswerToPdf(msg.topicPrompt || 'GPT Astra Notes', msg.text);
  };

  const handleGenerateQuiz = async (msg: ChatMessage) => {
    if (msg.quizQuestions && msg.quizQuestions.length > 0) {
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, quizOpen: !m.quizOpen } : m))
      );
      return;
    }

    quizAbortMapRef.current[msg.id]?.abort();
    const controller = new AbortController();
    quizAbortMapRef.current[msg.id] = controller;

    setMessages((prev) =>
      prev.map((m) =>
        m.id === msg.id
          ? { ...m, quizOpen: true, quizLoading: true, quizError: null, quizAnswers: {} }
          : m
      )
    );

    try {
      const questions = await generateQuizFromAnswer({
        topicPrompt: msg.topicPrompt || 'Topic from GPT Astra answer',
        answerText: msg.text,
        signal: controller.signal,
      });
      if (!mountedRef.current) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? { ...m, quizLoading: false, quizQuestions: questions, quizAnswers: {} }
            : m
        )
      );
    } catch (err) {
      if (!mountedRef.current || controller.signal.aborted) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? {
                ...m,
                quizLoading: false,
                quizError:
                  err instanceof Error ? err.message : 'Could not generate quiz right now.',
              }
            : m
        )
      );
    } finally {
      delete quizAbortMapRef.current[msg.id];
    }
  };

  const handleSelectQuizOption = (msgId: string, qIndex: number, optIndex: number) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== msgId) return m;
        const currentAnswers = m.quizAnswers ?? {};
        if (currentAnswers[qIndex] !== undefined) return m;
        return { ...m, quizAnswers: { ...currentAnswers, [qIndex]: optIndex } };
      })
    );
  };

  const handleRetryQuiz = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, quizAnswers: {} } : m))
    );
  };

  const hasApiKey = Boolean(getGptAstraApiKey());

  return (
    <div
      data-theme-isolated="true"
      className={`flex flex-col h-[calc(100dvh-8rem)] md:h-[calc(100dvh-4rem)] w-full transition-colors duration-200 ${
        isDark ? 'bg-[#212121] text-[#ececec]' : 'bg-white text-neutral-900'
      }`}
    >
      {/* Clean Minimal Top Header */}
      <header
        className={`shrink-0 h-14 px-4 sm:px-6 flex items-center justify-between border-b ${
          isDark
            ? 'bg-[#212121] border-white/10'
            : 'bg-white border-neutral-200'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`text-base sm:text-lg font-semibold tracking-tight ${
              isDark ? 'text-white' : 'text-neutral-950'
            }`}
          >
            GPT Astra
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleNewChat}
              className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                isDark
                  ? 'border-white/15 bg-white/5 text-neutral-200 hover:bg-white/10'
                  : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New chat</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              isDark
                ? 'border-white/15 bg-white/5 text-neutral-200 hover:bg-white/10'
                : 'border-neutral-200 bg-neutral-50 text-neutral-800 hover:bg-neutral-100'
            }`}
          >
            {isDark ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-300" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-neutral-700" />
                <span>Dark</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Chat Stream */}
      <main className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6">
        {!hasApiKey && (
          <div className="max-w-3xl mx-auto mt-4 rounded-xl border border-amber-400/40 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm text-amber-600 dark:text-amber-200">
            GPT Astra API key is missing — add VITE_ASTRA_API_KEY (or VITE_GEMINI_API_KEY) to your environment variables.
          </div>
        )}

        {messages.length === 0 ? (
          <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-4">
            <h1
              className={`text-2xl sm:text-3xl font-semibold tracking-tight ${
                isDark ? 'text-white' : 'text-neutral-900'
              }`}
            >
              What can I help with?
            </h1>
          </div>
        ) : (
          <div className="max-w-3xl mx-auto py-6 sm:py-8 space-y-7">
            {messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex flex-col items-end gap-2">
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="flex flex-wrap justify-end gap-2 max-w-[85%]">
                        {msg.attachments.map((att) => (
                          <img
                            key={att.id}
                            src={att.previewUrl}
                            alt={att.name}
                            className="w-24 h-24 object-cover rounded-xl border border-white/15"
                          />
                        ))}
                      </div>
                    )}
                    <div
                      className={`max-w-[85%] sm:max-w-[78%] rounded-3xl px-4 sm:px-5 py-2.5 sm:py-3 text-[15px] leading-relaxed whitespace-pre-wrap break-words ${
                        isDark
                          ? 'bg-[#2f2f2f] text-[#ececec]'
                          : 'bg-[#f4f4f4] text-neutral-900'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>
                );
              }

              const answeredCount = Object.keys(msg.quizAnswers ?? {}).length;
              const totalQuestions = msg.quizQuestions?.length ?? 0;
              const scoreCount = msg.quizQuestions
                ? msg.quizQuestions.reduce(
                    (acc, q, idx) =>
                      msg.quizAnswers?.[idx] === q.correctIndex ? acc + 1 : acc,
                    0
                  )
                : 0;

              return (
                <div key={msg.id} className="space-y-3">
                  {msg.isError ? (
                    <div
                      className={`rounded-2xl px-4 py-3 text-sm border ${
                        isDark
                          ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                          : 'bg-rose-50 border-rose-200 text-rose-800'
                      }`}
                    >
                      {msg.text}
                    </div>
                  ) : (
                    <>
                      <div className={isDark ? 'text-[#ececec]' : 'text-neutral-900'}>
                        <MarkdownMessage content={msg.text} isDark={isDark} />
                      </div>

                      {/* Action Bar at bottom of every AI response */}
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleCopyMessage(msg)}
                          className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            isDark
                              ? 'border-white/10 text-neutral-300 hover:bg-white/10 hover:text-white'
                              : 'border-neutral-200 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
                          }`}
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(msg)}
                          className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            isDark
                              ? 'border-white/15 bg-white/5 text-neutral-200 hover:bg-white/10 hover:text-white'
                              : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950'
                          }`}
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          <span>Download PDF</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleGenerateQuiz(msg)}
                          className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            msg.quizOpen
                              ? isDark
                                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                                : 'border-teal-600 bg-teal-50 text-teal-800'
                              : isDark
                                ? 'border-white/15 bg-white/5 text-neutral-200 hover:bg-white/10 hover:text-white'
                                : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950'
                          }`}
                        >
                          {msg.quizLoading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <FileQuestion className="w-3.5 h-3.5" />
                          )}
                          <span>Quiz</span>
                        </button>
                      </div>

                      {/* Interactive 5-MCQ Quiz Card */}
                      {msg.quizOpen && (
                        <div
                          className={`mt-3 rounded-2xl border p-4 sm:p-5 space-y-4 ${
                            isDark
                              ? 'bg-[#2a2a2a] border-white/10'
                              : 'bg-neutral-50 border-neutral-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-current/10">
                            <div className="text-sm font-semibold">
                              Topic Quiz (5 MCQs)
                            </div>
                            <div className="flex items-center gap-2">
                              {totalQuestions > 0 && answeredCount === totalQuestions && (
                                <span
                                  className={`text-xs font-bold tabular-nums ${
                                    isDark ? 'text-emerald-300' : 'text-teal-700'
                                  }`}
                                >
                                  Score: {scoreCount} / {totalQuestions}
                                </span>
                              )}
                              {totalQuestions > 0 && answeredCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleRetryQuiz(msg.id)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                                    isDark
                                      ? 'border-white/15 text-neutral-200 hover:bg-white/10'
                                      : 'border-neutral-300 text-neutral-700 hover:bg-white'
                                  }`}
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Retry</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setMessages((prev) =>
                                    prev.map((m) =>
                                      m.id === msg.id ? { ...m, quizOpen: false } : m
                                    )
                                  )
                                }
                                aria-label="Close quiz"
                                className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          {msg.quizLoading && (
                            <div className="flex items-center gap-2 text-sm py-4 opacity-80">
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Generating 5 MCQs strictly from this answer...</span>
                            </div>
                          )}

                          {msg.quizError && (
                            <div className="text-xs text-rose-500">{msg.quizError}</div>
                          )}

                          {msg.quizQuestions && (
                            <div className="space-y-5">
                              {msg.quizQuestions.map((q, qIdx) => {
                                const picked = msg.quizAnswers?.[qIdx];
                                const hasAnswered = picked !== undefined;
                                return (
                                  <div key={`q-${qIdx}`} className="space-y-2.5">
                                    <p className="text-sm font-medium leading-snug">
                                      <span className="font-bold mr-1.5">{qIdx + 1}.</span>
                                      {q.question}
                                    </p>
                                    <div className="grid grid-cols-1 gap-2">
                                      {q.options.map((opt, optIdx) => {
                                        const isCorrect = optIdx === q.correctIndex;
                                        const isPicked = picked === optIdx;
                                        let cls = isDark
                                          ? 'bg-[#212121] border-white/15 text-neutral-200 hover:border-white/35'
                                          : 'bg-white border-neutral-200 text-neutral-800 hover:border-neutral-400';

                                        if (hasAnswered) {
                                          if (isCorrect) {
                                            cls = isDark
                                              ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-100'
                                              : 'bg-emerald-50 border-emerald-500 text-emerald-900';
                                          } else if (isPicked && !isCorrect) {
                                            cls = isDark
                                              ? 'bg-rose-500/20 border-rose-400/60 text-rose-100'
                                              : 'bg-rose-50 border-rose-500 text-rose-900';
                                          } else {
                                            cls = isDark
                                              ? 'bg-[#212121]/60 border-white/10 text-neutral-500'
                                              : 'bg-white/60 border-neutral-200 text-neutral-400';
                                          }
                                        }

                                        return (
                                          <button
                                            key={`opt-${optIdx}`}
                                            type="button"
                                            disabled={hasAnswered}
                                            onClick={() =>
                                              handleSelectQuizOption(msg.id, qIdx, optIdx)
                                            }
                                            className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm flex items-start justify-between gap-2 transition-colors ${
                                              hasAnswered ? 'cursor-default' : 'cursor-pointer'
                                            } ${cls}`}
                                          >
                                            <span>{opt}</span>
                                            {hasAnswered && isCorrect && (
                                              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500 mt-0.5" />
                                            )}
                                            {hasAnswered && isPicked && !isCorrect && (
                                              <XCircle className="w-4 h-4 shrink-0 text-rose-500 mt-0.5" />
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>
                                    {hasAnswered && (
                                      <p
                                        className={`text-xs leading-relaxed pt-0.5 ${
                                          isDark ? 'text-neutral-300' : 'text-neutral-600'
                                        }`}
                                      >
                                        <span className="font-semibold">Explanation: </span>
                                        {q.explanation}
                                      </p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}

            {loading && (
              <div className="flex items-center gap-2.5 text-sm opacity-75">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Thinking...</span>
              </div>
            )}

            <div ref={scrollEndRef} className="h-2" />
          </div>
        )}
      </main>

      {/* Sticky Bottom Rounded Composer Bar */}
      <footer
        className={`shrink-0 px-3 sm:px-6 pt-2 pb-3 sm:pb-4 ${
          isDark ? 'bg-[#212121]' : 'bg-white'
        }`}
      >
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="max-w-3xl mx-auto"
        >
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-2 px-1">
              {attachments.map((att) => (
                <div key={att.id} className="relative group">
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className={`w-14 h-14 object-cover rounded-xl border ${
                      isDark ? 'border-white/20' : 'border-neutral-300'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                    }
                    aria-label={`Remove ${att.name}`}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-neutral-900 text-white border border-white/25 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div
            className={`flex items-end gap-2 rounded-3xl px-3 py-2 border shadow-sm transition-colors ${
              isDark
                ? 'bg-[#2f2f2f] border-white/10 focus-within:border-white/25'
                : 'bg-[#f4f4f4] border-neutral-200 focus-within:border-neutral-400'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => void handleFileChange(e)}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach image"
              title="Attach image"
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                isDark
                  ? 'text-neutral-300 hover:bg-white/10 hover:text-white'
                  : 'text-neutral-600 hover:bg-neutral-200 hover:text-neutral-900'
              }`}
            >
              <Paperclip className="w-4 h-4" />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message GPT Astra"
              className={`flex-1 max-h-[180px] resize-none bg-transparent py-2 px-1 text-[15px] leading-snug outline-none ${
                isDark
                  ? 'text-[#ececec] placeholder:text-neutral-400'
                  : 'text-neutral-900 placeholder:text-neutral-500'
              }`}
            />

            <button
              type="button"
              onClick={voiceInput.toggleListening}
              aria-label={voiceInput.isListening ? 'Stop voice input' : 'Voice input'}
              title={voiceInput.isListening ? 'Stop voice input' : 'Voice input'}
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                voiceInput.isListening
                  ? 'bg-rose-600 text-white'
                  : isDark
                    ? 'text-neutral-300 hover:bg-white/10 hover:text-white'
                    : 'text-neutral-600 hover:bg-neutral-200 hover:text-neutral-900'
              }`}
            >
              {voiceInput.isListening ? (
                <MicOff className="w-4 h-4" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>

            {loading ? (
              <button
                type="button"
                onClick={handleStop}
                aria-label="Stop generating"
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  isDark
                    ? 'bg-white text-black hover:bg-neutral-200'
                    : 'bg-neutral-900 text-white hover:bg-neutral-700'
                }`}
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() && attachments.length === 0}
                aria-label="Send message"
                className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed ${
                  isDark
                    ? 'bg-white text-black hover:bg-neutral-200'
                    : 'bg-neutral-900 text-white hover:bg-neutral-700'
                }`}
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            )}
          </div>
        </form>
      </footer>

      {/* Secret /satan and /syntax terminals preserved */}
      {satanActive && (
        <SatanOverdriveTerminal
          muted={satanMuted}
          onToggleMute={() => setSatanMuted((prev) => !prev)}
          onExit={() => setSatanActive(false)}
        />
      )}
      {syntaxActive && (
        <SyntaxOverdriveTerminal
          onExit={() => setSyntaxActive(false)}
        />
      )}
    </div>
  );
}
