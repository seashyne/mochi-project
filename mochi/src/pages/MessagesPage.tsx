// Direct Messages workspace backed by real D1 threads, friend quick-pick, and zero mock seed threads

import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Hash, Loader2, MessageSquare, Plus, RefreshCw, Send, UserPlus } from 'lucide-react';
import { PageHeader } from '../components/pages/PageHeader';
import { AvatarFrame } from '../components/common/AvatarFrame';
import { useI18n } from '../i18n/context';
import { useAuthStore } from '../store/useAuthStore';
import { useSocialStore } from '../store/useSocialStore';

export interface MessagesPageProps {
  initialThreadId?: string | null;
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export const MessagesPage: React.FC<MessagesPageProps> = ({ initialThreadId }) => {
  const { t } = useI18n();
  const p = t.pages;
  const token = useAuthStore((state) => state.token);
  const friends = useSocialStore((state) => state.friends);
  const threads = useSocialStore((state) => state.threads);
  const isSyncing = useSocialStore((state) => state.isSyncing);
  const syncFromCloud = useSocialStore((state) => state.syncFromCloud);
  const openPeerConversation = useSocialStore((state) => state.openPeerConversation);
  const sendCloudMessage = useSocialStore((state) => state.sendCloudMessage);
  const markThreadReadCloud = useSocialStore((state) => state.markThreadReadCloud);
  const sendLocalMessage = useSocialStore((state) => state.sendMessage);

  const [activeId, setActiveId] = useState<string | null>(initialThreadId || threads[0]?.id || null);
  const [draft, setDraft] = useState('');
  const [newName, setNewName] = useState('');
  const [threadError, setThreadError] = useState<string | null>(null);
  const [isOpening, setIsOpening] = useState(false);
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    if (token) void syncFromCloud(token);
  }, [token, syncFromCloud]);

  useEffect(() => {
    if (initialThreadId) setActiveId(initialThreadId);
    else if (!activeId && threads.length > 0) setActiveId(threads[0].id);
  }, [initialThreadId, threads, activeId]);

  const activeThread = useMemo(
    () => threads.find((thread) => thread.id === activeId) || null,
    [threads, activeId]
  );

  const selectThread = (id: string) => {
    setActiveId(id);
    setThreadError(null);
    void markThreadReadCloud(id, token);
  };

  const handleSend = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!activeId || !draft.trim() || isSending) return;
    if (!token) {
      sendLocalMessage(activeId, draft);
      setDraft('');
      return;
    }
    setIsSending(true);
    const ok = await sendCloudMessage(activeId, draft, token);
    if (ok) setDraft('');
    else setThreadError(p.friendNotFound);
    setIsSending(false);
  };

  const handleStartThread = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newName.trim() || isOpening) return;
    setThreadError(null);
    setIsOpening(true);
    const res = await openPeerConversation(newName);
    setIsOpening(false);
    if (!res.id) {
      setThreadError(p.friendNotFound);
      return;
    }
    setNewName('');
    selectThread(res.id);
  };

  return (
    <div className="mochi-page">
      <PageHeader
        title={p.messagesTitle}
        subtitle={p.messagesSubtitle}
        icon={MessageSquare}
        badge={<span className="mochi-chip tabular-nums">{threads.length}</span>}
        actions={
          token ? (
            <button
              type="button"
              onClick={() => void syncFromCloud(token)}
              title={p.shopRefresh}
              className="mochi-btn-ghost p-2"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin text-[color:var(--mochi-blue)]' : ''}`} />
            </button>
          ) : undefined
        }
      />

      {/* Unified 2-Pane Inbox Workspace */}
      <div className="rounded-2xl border border-[color:var(--mochi-border)] bg-[var(--mochi-panel)] overflow-hidden shadow-xl grid grid-cols-1 lg:grid-cols-[320px_1fr] min-h-[540px] lg:h-[min(74dvh,42rem)]">
        {/* Left Conversation Rail */}
        <aside className="border-b lg:border-b-0 lg:border-e border-[color:var(--mochi-border)] bg-[var(--mochi-surface)]/55 flex flex-col min-h-0">
          <form onSubmit={handleStartThread} className="p-3.5 border-b border-[color:var(--mochi-border)] space-y-2.5">
            <div className="flex gap-2">
              <input
                value={newName}
                onChange={(event) => { setNewName(event.target.value); setThreadError(null); }}
                placeholder="@username / #10002"
                aria-label={p.threadNamePlaceholder}
                className="mochi-input-soft flex-1 min-w-0"
              />
              <button
                type="submit"
                disabled={!newName.trim() || isOpening}
                title={p.startChat}
                className="mochi-btn-primary inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold shrink-0 disabled:opacity-45"
              >
                {isOpening ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{p.startChat}</span>
              </button>
            </div>
            {threadError && (
              <p role="alert" className="text-xs text-rose-400 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{threadError}</span>
              </p>
            )}
            {friends.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
                {friends.slice(0, 5).map((friend) => (
                  <button
                    key={friend.id}
                    type="button"
                    onClick={() => void openPeerConversation(friend.id).then((r) => { if (r.id) selectThread(r.id); })}
                    className="mochi-chip mochi-chip-muted hover:border-[color:var(--mochi-blue)] whitespace-nowrap text-[11px] shrink-0"
                  >
                    <UserPlus className="w-3 h-3" aria-hidden="true" />
                    <span>{friend.name}</span>
                  </button>
                ))}
              </div>
            )}
          </form>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
            {threads.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-2">
                <MessageSquare className="w-6 h-6 mx-auto text-[color:var(--mochi-text-muted)]" />
                <p className="text-xs font-semibold text-[color:var(--mochi-text-sub)]">{p.messagesEmpty}</p>
              </div>
            ) : (
              threads.map((thread) => {
                const last = thread.messages[thread.messages.length - 1];
                const isSelected = thread.id === activeId;
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => selectThread(thread.id)}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-xl border text-start transition-mochi-ui ${
                      isSelected
                        ? 'border-[color:var(--mochi-blue)] bg-[var(--mochi-glow-cyan)] shadow-sm'
                        : 'border-transparent hover:bg-[var(--mochi-card)]'
                    }`}
                  >
                    <AvatarFrame initials={thread.name.slice(0, 2)} size="sm" tier="cyber" status="online" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-[color:var(--mochi-text)] truncate">{thread.name}</p>
                        {thread.unread > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-sky-500 text-white text-[10px] font-bold tabular-nums">
                            {thread.unread}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[color:var(--mochi-text-sub)] truncate mt-0.5">
                        {last ? last.body : p.conversationEmpty}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Active Conversation Stream */}
        <section className="flex flex-col min-h-0 bg-[var(--mochi-card)]/40">
          {activeThread ? (
            <>
              <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[color:var(--mochi-border)] bg-[var(--mochi-surface)]/45 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <AvatarFrame initials={activeThread.name.slice(0, 2)} size="sm" tier="cyber" status="online" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[color:var(--mochi-text)] truncate">{activeThread.name}</p>
                    <div className="flex items-center gap-2 text-xs text-[color:var(--mochi-text-sub)] font-mono">
                      {activeThread.username && <span>@{activeThread.username}</span>}
                      {activeThread.numericId && (
                        <span className="inline-flex items-center gap-0.5 text-[color:var(--mochi-blue)]">
                          <Hash className="w-3 h-3" aria-hidden="true" />
                          {activeThread.numericId}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3">
                {activeThread.messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-center">
                    <p className="text-xs text-[color:var(--mochi-text-sub)]">{p.conversationEmpty}</p>
                  </div>
                ) : (
                  activeThread.messages.map((message) => (
                    <div
                      key={message.id}
                      className={`max-w-[78%] px-3.5 py-2.5 rounded-2xl text-xs shadow-sm ${
                        message.self
                          ? 'ms-auto bg-[var(--mochi-glow-cyan)] border border-[color:var(--mochi-blue)]/40 text-[color:var(--mochi-text)]'
                          : 'bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] text-[color:var(--mochi-text)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 mb-1">
                        <span className="font-bold text-[11px] text-[color:var(--mochi-blue)]">
                          {message.self ? p.you : message.author}
                        </span>
                        <span className="text-[10px] text-[color:var(--mochi-text-muted)] font-mono">
                          {formatTime(message.at)}
                        </span>
                      </div>
                      <p className="whitespace-pre-wrap break-words leading-relaxed">{message.body}</p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSend} className="flex items-center gap-2.5 px-5 py-3.5 border-t border-[color:var(--mochi-border)] bg-[var(--mochi-surface)]/45 shrink-0">
                <input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder={p.messagePlaceholder}
                  aria-label={p.messagePlaceholder}
                  className="mochi-input-soft flex-1"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || isSending}
                  className="mochi-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-45 shrink-0"
                >
                  {isSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>{p.sendMessage}</span>
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <span className="mochi-icon-badge w-12 h-12 rounded-2xl">
                <MessageSquare className="w-6 h-6" />
              </span>
              <h3 className="text-base font-bold text-[color:var(--mochi-text)]">{p.messagesEmpty}</h3>
              <p className="text-xs text-[color:var(--mochi-text-sub)] max-w-sm">{p.messagesHint}</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default MessagesPage;
