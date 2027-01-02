import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Loader2,
  MessageSquare,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  DeveloperChatThreadSummary,
  FIRESTORE_CHAT_RULES_SNIPPET,
  formatChatTimestamp,
  markThreadMessagesSeenByAdmin,
  sendAdminChatReply,
} from '../services/developerChatService';

interface AdminStudentChatInboxProps {
  threads: DeveloperChatThreadSummary[];
  loading: boolean;
  error: string | null;
}

export function AdminStudentChatInbox({
  threads,
  loading,
  error,
}: AdminStudentChatInboxProps) {
  const [selectedEmail, setSelectedEmail] = useState<string | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(false);
  const [replyDraft, setReplyDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [copiedRules, setCopiedRules] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  // Keep a valid selected thread automatically on desktop
  useEffect(() => {
    if (threads.length === 0) {
      setSelectedEmail(null);
      return;
    }
    if (!selectedEmail || !threads.some((t) => t.threadEmail === selectedEmail)) {
      setSelectedEmail(threads[0].threadEmail);
    }
  }, [threads, selectedEmail]);

  const activeThread = threads.find((t) => t.threadEmail === selectedEmail) ?? null;

  // Mark student messages seen when admin opens that thread
  useEffect(() => {
    if (!activeThread) return;
    if (activeThread.unreadForAdmin > 0) {
      void markThreadMessagesSeenByAdmin(activeThread.messages);
    }
  }, [activeThread]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.messages.length, activeThread?.threadEmail]);

  const handleSelectThread = (threadEmail: string) => {
    setSelectedEmail(threadEmail);
    setMobileShowThread(true);
    setSendError(null);
  };

  const handleSendReply = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeThread) return;
    const text = replyDraft.trim();
    if (!text || sending) return;

    setSending(true);
    setSendError(null);
    setReplyDraft('');
    try {
      await sendAdminChatReply({
        threadEmail: activeThread.threadEmail,
        studentName: activeThread.studentName,
        studentEmail: activeThread.studentEmail,
        message: text,
        senderName: 'Developer (Sachu)',
      });
    } catch (err) {
      setReplyDraft(text);
      setSendError(
        err instanceof Error
          ? err.message
          : 'Failed to send reply. Please check Firestore rules or connection.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      aria-label="Student Chat Inbox"
      className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs"
    >
      {error && (
        <div className="m-4 p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">{error}</p>
            {error.includes('Firestore Security Rules') && (
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(FIRESTORE_CHAT_RULES_SNIPPET).then(() => {
                    setCopiedRules(true);
                    window.setTimeout(() => setCopiedRules(false), 1800);
                  });
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100 cursor-pointer"
              >
                {copiedRules ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedRules ? 'Copied Rules' : 'Copy Firestore Rules'}</span>
              </button>
            )}
          </div>
          {error.includes('Firestore Security Rules') && (
            <pre className="p-3 rounded-lg bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto leading-relaxed">
              {FIRESTORE_CHAT_RULES_SNIPPET}
            </pre>
          )}
        </div>
      )}

      {loading ? (
        <div className="h-[460px] flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
          <span>Loading live student chats...</span>
        </div>
      ) : threads.length === 0 ? (
        <div className="h-[420px] flex flex-col items-center justify-center text-center px-6 space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 text-slate-400 flex items-center justify-center">
            <MessageSquare className="w-6 h-6" />
          </div>
          <p className="text-sm font-semibold text-slate-900">No student chats yet</p>
          <p className="text-xs text-slate-500 max-w-sm">
            As soon as a student opens “Chat with Developer” from their Home screen and sends a message, their live thread will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-[320px_1fr] h-[560px] max-h-[75dvh]">
          {/* Left Thread List */}
          <aside
            className={`border-b md:border-b-0 md:border-r border-slate-200 overflow-y-auto flex-col ${
              mobileShowThread ? 'hidden md:flex' : 'flex'
            }`}
          >
            <div className="px-4 py-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">
                Active Threads ({threads.length})
              </span>
              <span className="text-[11px] font-medium text-teal-700">Live</span>
            </div>

            <div className="divide-y divide-slate-100">
              {threads.map((thread) => {
                const isSelected = thread.threadEmail === selectedEmail;
                return (
                  <button
                    key={thread.threadEmail}
                    type="button"
                    onClick={() => handleSelectThread(thread.threadEmail)}
                    className={`w-full text-left px-4 py-3.5 transition-colors cursor-pointer space-y-1 ${
                      isSelected ? 'bg-teal-50/75' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 truncate flex items-center gap-2">
                        {thread.unreadForAdmin > 0 && (
                          <span
                            className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0"
                            aria-label={`${thread.unreadForAdmin} unread message${thread.unreadForAdmin === 1 ? '' : 's'}`}
                          />
                        )}
                        <span className="truncate">{thread.studentName}</span>
                      </span>
                      <span className="text-[10.5px] text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
                        {formatChatTimestamp(thread.latestAtMs)}
                      </span>
                    </div>
                    <div className="text-[11.5px] text-slate-500 truncate">
                      {thread.studentEmail}
                    </div>
                    <div className="text-xs text-slate-600 truncate">
                      {thread.latestSenderRole === 'admin' ? 'You: ' : ''}
                      {thread.latestMessage}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right Live Conversation */}
          <div
            className={`flex-col min-h-0 bg-slate-50 ${
              mobileShowThread ? 'flex' : 'hidden md:flex'
            }`}
          >
            {activeThread ? (
              <>
                <header className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setMobileShowThread(false)}
                      aria-label="Back to thread list"
                      className="md:hidden min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">
                        {activeThread.studentName}
                      </div>
                      <div className="text-xs text-slate-500 truncate">
                        {activeThread.studentEmail}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-semibold shrink-0">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Replying as Developer</span>
                  </span>
                </header>

                <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3">
                  {activeThread.messages.map((msg) => {
                    const isAdminMsg = msg.senderRole === 'admin';
                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isAdminMsg ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 space-y-1 shadow-xs ${
                            isAdminMsg
                              ? 'bg-teal-700 text-white rounded-br-md'
                              : 'bg-white border border-slate-200 text-slate-900 rounded-bl-md'
                          }`}
                        >
                          <div
                            className={`text-[11px] font-semibold ${
                              isAdminMsg ? 'text-teal-100' : 'text-slate-600'
                            }`}
                          >
                            {isAdminMsg ? 'Developer (Sachu)' : msg.studentName}
                          </div>
                          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                            {msg.message}
                          </p>
                          <div
                            className={`text-[10.5px] tabular-nums ${
                              isAdminMsg ? 'text-teal-100 text-right' : 'text-slate-400'
                            }`}
                          >
                            {formatChatTimestamp(msg.createdAtMs)}
                            {isAdminMsg && (
                              <span className="ml-1.5">
                                {msg.seenByStudent ? '· Seen' : '· Sent'}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={endRef} />
                </div>

                <footer className="bg-white border-t border-slate-200 px-3.5 py-3 shrink-0 space-y-2">
                  {sendError && (
                    <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5 break-words">
                      {sendError}
                    </div>
                  )}
                  <form
                    onSubmit={(e) => void handleSendReply(e)}
                    className="flex items-end gap-2"
                  >
                    <textarea
                      rows={1}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void handleSendReply();
                        }
                      }}
                      placeholder={`Reply to ${activeThread.studentName}...`}
                      className="flex-1 min-h-[44px] max-h-28 resize-none px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15 text-sm text-slate-900 placeholder:text-slate-400 outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!replyDraft.trim() || sending}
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
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
                Select a student thread to reply
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
