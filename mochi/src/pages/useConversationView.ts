import { useEffect, useRef, useState } from 'react';
import type { ChatThread } from '../store/socialTypes';

export function useConversationView(threads: ChatThread[], initialId?: string | null) {
  const [selected, setSelected] = useState(initialId);
  const [open, setOpen] = useState(Boolean(initialId));
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const stream = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const activeId = selected || threads[0]?.id;
  const activeThread = threads.find(thread => thread.id === activeId);
  const messages = activeThread?.messages;
  const lastId = messages?.[messages.length - 1]?.id;

  useEffect(() => {
    setSelected(initialId);
    setOpen(Boolean(initialId));
  }, [initialId]);

  useEffect(() => {
    if (open && activeThread) back.current?.focus({ preventScroll: true });
  }, [open, activeThread?.id]);

  useEffect(() => {
    if (stream.current) stream.current.scrollTop = stream.current.scrollHeight;
  }, [activeId, lastId, open]);

  function showList() {
    setOpen(false);
    requestAnimationFrame(() => list.current?.querySelector<HTMLButtonElement>('[aria-current]')?.focus());
  }

  function select(id: string) {
    setSelected(id);
    setOpen(true);
  }

  const draft = activeId ? drafts[activeId] ?? '' : '';
  function setDraft(text: string) {
    if (activeId) setDrafts(previous => ({ ...previous, [activeId]: text }));
  }

  return { activeId, activeThread, draft, setDraft, select, showList, back, list, stream, open: open && !!activeThread };
}
