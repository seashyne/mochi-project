// Top-Left Translucent Floating Chat Window (opens via Chat button or `/` hotkey)

import React, { useEffect, useRef, useState } from 'react';
import { Send, X, Crown } from 'lucide-react';
import { RealtimeRoomClient } from '../../api/rooms';
import type { RoomEvent } from '../../api/types';
import { useI18n } from '../../i18n/context';
import { useAuthStore } from '../../store/useAuthStore';

export interface PlayerChatDrawerProps {
  roomId: string;
  isOpen: boolean;
  onClose: () => void;
  roomClient?: RealtimeRoomClient | null;
  mutedPeerIds?: Set<string>;
  creatorId?: string | null;
  creatorName?: string | null;
  className?: string;
}

interface ChatMessage {
  id: string;
  senderId?: string;
  sender: string;
  text: string;
  isSystem?: boolean;
  isCreator?: boolean;
}

export const PlayerChatDrawer: React.FC<PlayerChatDrawerProps> = ({
  isOpen,
  onClose,
  roomClient,
  mutedPeerIds,
  creatorId,
  creatorName,
  className
}) => {
  const { t } = useI18n();
  const user = useAuthStore((s) => s.user);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMessages([]);
    if (!roomClient) return;

    const unsubscribe = roomClient.subscribe((event: RoomEvent) => {
      if (event.type === 'chat') {
        const data = event.data as { senderId?: string; username?: string; text?: string } | undefined;
        const senderId = data?.senderId || event.senderId;
        if (senderId && mutedPeerIds?.has(senderId)) return;
        const msgText = data?.text;
        if (!msgText) return;
        const senderName = data?.username || senderId || 'Player';
        const isCreator = Boolean(
          (creatorId && senderId === creatorId) ||
          (creatorName && senderName.toLowerCase() === creatorName.toLowerCase())
        );
        setMessages((prev) => [
          ...prev.slice(-60),
          {
            id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            senderId,
            sender: senderName,
            text: msgText,
            isCreator
          }
        ]);
      } else if (event.type === 'player_joined') {
        const joined = event.data as { username?: string } | undefined;
        if (joined?.username) {
          setMessages((prev) => [
            ...prev.slice(-60),
            {
              id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              sender: 'SYSTEM',
              text: `${joined.username} joined the experience`,
              isSystem: true
            }
          ]);
        }
      } else if (event.type === 'player_left') {
        const left = event.data as { username?: string } | undefined;
        if (left?.username) {
          setMessages((prev) => [
            ...prev.slice(-60),
            {
              id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              sender: 'SYSTEM',
              text: `${left.username} left the experience`,
              isSystem: true
            }
          ]);
        }
      }
    });

    return () => { unsubscribe(); };
  }, [roomClient, mutedPeerIds, creatorId, creatorName]);

  useEffect(() => {
    if (isOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [messages.length, isOpen]);

  const submitChat = () => {
    const trimmed = inputValue.trim();
    if (!trimmed) return;
    const myName = user?.displayName || user?.username || 'Player';
    const isSelfCreator = Boolean(creatorId && user?.id === creatorId);

    if (roomClient && roomClient.isConnected()) {
      roomClient.send({ type: 'chat', data: { text: trimmed } });
    }
    setMessages((prev) => [
      ...prev.slice(-60),
      {
        id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        senderId: user?.id,
        sender: myName,
        text: trimmed,
        isCreator: isSelfCreator
      }
    ]);
    setInputValue('');
  };

  if (!isOpen) return null;

  return (
    <aside
      aria-label={t.pages.messagesTitle}
      className={`absolute top-14 start-3 z-30 w-[min(24rem,calc(100%-1.5rem))] mochi-hud-pill rounded-2xl flex flex-col overflow-hidden mochi-hud-text ${
        className ?? ''
      }`}
    >
      {/* Compact translucent message log */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[color:var(--player-hud-border)]">
        <span className="text-[11px] font-bold tracking-wide mochi-hud-text-sub uppercase">
          {t.pages.messagesTitle}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chat"
          className="p-1 rounded-md mochi-hud-text-sub hover:text-[color:var(--player-hud-text)] mochi-hud-hover"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="h-[min(32dvh,16rem)] overflow-y-auto px-3 py-2 space-y-1.5 text-[13px] leading-snug">
        {messages.length === 0 ? (
          <p className="text-xs mochi-hud-text-sub italic py-4 text-center">{t.pages.chatEmptyPrompt}</p>
        ) : (
          messages.map((msg) =>
            msg.isSystem ? (
              <div key={msg.id} className="text-[11px] font-mono mochi-hud-accent-text opacity-80 italic">
                {msg.text}
              </div>
            ) : (
              <div key={msg.id} className="break-words drop-shadow-[0_1px_1px_rgba(0,0,0,0.85)]">
                {msg.isCreator && (
                  <Crown className="inline w-3 h-3 text-amber-300 me-1 -mt-0.5" aria-hidden="true" />
                )}
                <span className="font-extrabold mochi-hud-accent-text me-1.5">[{msg.sender}]:</span>
                <span className="mochi-hud-text">{msg.text}</span>
              </div>
            )
          )
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitChat();
        }}
        className="px-2.5 py-2 border-t border-[color:var(--player-hud-border)] bg-[color:var(--player-hover)] flex items-center gap-1.5"
      >
        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              onClose();
            } else if (e.key === 'Enter' && e.nativeEvent.isComposing) {
              e.preventDefault();
            }
          }}
          placeholder={t.pages.chatPlaceholder}
          aria-label={t.pages.messagesTitle}
          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] text-xs mochi-hud-text placeholder:text-[color:var(--player-hud-text-muted)] focus:outline-none focus:border-[color:var(--player-accent)]"
        />
        <button
          type="submit"
          aria-label="Send message"
          className="mochi-hud-accent-btn p-1.5 rounded-lg shrink-0 hover:brightness-110"
        >
          <Send className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </form>
    </aside>
  );
};

export default PlayerChatDrawer;
