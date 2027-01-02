import { useEffect, useRef, useState } from 'react';
import { Loader2, MessageSquare, Send, ShieldCheck, X } from 'lucide-react';
import {
  DeveloperChatMessage,
  formatChatTimestamp,
  markThreadRepliesSeenByStudent,
  sendStudentChatMessage,
} from '../services/developerChatService';

interface DeveloperChatModalProps {
  studentName: string;
  studentEmail: string;
  messages: DeveloperChatMessage[];
  loading: boolean;
  error: string | null;
  onClose: () => void;
}

export function DeveloperChatModal({
  studentName,
  studentEmail,
  messages,
  loading,
  error,
  onClose,
}: DeveloperChatModalProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  // Immediately mark any unread developer/admin replies as seen by student when chat opens
  useEffect(() => {
    const hasUnread = messages.some((m) => m.senderRole === 'admin' && !m.seenByStudent);
    if (hasUnread) {
      void markThreadRepliesSeenByStudent(messages);
    }
  }, [messages]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;

    setSending(true);
    setSendError(null);
    setDraft('');
    try {
      await sendStudentChatMessage({
        studentName,
        studentEmail,
        message: text,
      });
    } catch (err) {
      setDraft(text);
      setSendError(
        err instanceof Error
          ? err.message
          : 'Could not send message. Please check your connection and try again.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Chat with Developer"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg h-[82dvh] sm:h-[620px] max-h-[90dvh] bg-white sm:rounded-2xl rounded-t-3xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <header className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-slate-900 font-display truncate">
                Chat with Developer
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Direct private thread · Developer (Sachu)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close developer chat"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Live Two-Way Message Stream */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 bg-slate-50 space-y-3">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 break-words">
              {error}
            </div>
          )}

          {loading ? (
            <div className="h-full flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
              <span>Loading your conversation...</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 text-teal-700 flex items-center justify-center">
                <MessageSquare className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-slate-900">
                Need help or have a suggestion?
              </p>
              <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                Send a message here. Developer replies appear right inside this thread in real time.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isStudent = msg.senderRole === 'student';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isStudent ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 space-y-1 shadow-xs ${
                      isStudent
                        ? 'bg-teal-700 text-white rounded-br-md'
                        : 'bg-white border border-slate-200 text-slate-900 rounded-bl-md'
                    }`}
                  >
                    {!isStudent && (
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-teal-700">
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>Developer</span>
                      </div>
                    )}
                    <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                      {msg.message}
                    </p>
                    <div
                      className={`text-[10.5px] tabular-nums ${
                        isStudent ? 'text-teal-100 text-right' : 'text-slate-400'
                      }`}
                    >
                      {formatChatTimestamp(msg.createdAtMs)}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={scrollEndRef} />
        </div>

        {/* Composer */}
        <footer className="border-t border-slate-200 bg-white px-3.5 sm:px-4 py-3 shrink-0 space-y-2">
          {sendError && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5 break-words">
              {sendError}
            </div>
          )}
          <form onSubmit={(e) => void handleSend(e)} className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder="Write a message to the developer..."
              className="flex-1 min-h-[44px] max-h-28 resize-none px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 text-sm text-slate-900 placeholder:text-slate-400 outline-none"
            />
            <button
              type="submit"
              disabled={!draft.trim() || sending}
              aria-label="Send message"
              className="min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer"
            >
              {sending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>Send</span>
            </button>
          </form>
        </footer>
      </div>
    </div>
  );
}
