// In-game floating glass Party & Room Invite popover:
// Lets players copy their shard-pinned room URL or generate a live 6-character
// Party Code (/api/v1/parties) so friends join the exact same game instance.

import { useI18n } from '../../i18n/context';
import React, { useState } from 'react';
import { Check, Copy, Link2, Loader2, Ticket, Users, X } from 'lucide-react';
import { partiesApi, type PartySessionInfo } from '../../api/parties';
import { buildRoomInviteUrl } from '../../api/rooms';
import { useAuthStore } from '../../store/useAuthStore';
import { useSocialStore } from '../../store/useSocialStore';
import { UserAvatar } from '../common/UserAvatar';
import type { RoomServerMeta } from './useRoomRoster';

export interface InGamePartyInvitePopoverProps {
  open: boolean;
  gameId?: string;
  roomId?: string;
  shard?: number | null;
  inviteUrl?: string | null;
  playerCount?: number;
  serverMeta?: RoomServerMeta | null;
  onClose: () => void;
}

export const InGamePartyInvitePopover: React.FC<InGamePartyInvitePopoverProps> = ({
  open,
  gameId,
  roomId,
  shard = null,
  inviteUrl,
  playerCount,
  serverMeta = null,
  onClose
}) => {
  const { t: { pages: p } } = useI18n();
  const token = useAuthStore((s) => s.token);
  const friends = useSocialStore((s) => s.friends);

  const [party, setParty] = useState<PartySessionInfo | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'link' | 'code' | null>(null);

  if (!open) return null;

  const resolvedShard = Number.isSafeInteger(shard) ? shard : null;
  const shareLink = inviteUrl || buildRoomInviteUrl(resolvedShard);
  const onlineFriends = friends.filter((f) => f.presence !== 'offline');

  const copyText = async (value: string, kind: 'link' | 'code') => {
    try {
      setError(null);
      await navigator.clipboard.writeText(value);
      setCopiedKey(kind);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setError(p.hudCopyError);
    }
  };

  const handleCreateParty = async () => {
    if (!gameId || !token || resolvedShard === null || creating) return;
    setCreating(true);
    setError(null);
    try {
      const pinnedRoom = roomId ? `${roomId.split('#')[0]}#${resolvedShard}` : undefined;
      const created = await partiesApi.create(gameId, token, pinnedRoom);
      setParty(created);
    } catch {
      setError(p.hudCodeError);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      data-testid="ingame-party-popover"
      role="dialog"
      aria-label={p.hudInviteTitle}
      className="mochi-hud-pill absolute top-14 end-3 z-30 w-80 max-w-[calc(100vw-24px)] rounded-2xl p-4 space-y-3.5 pointer-events-auto shadow-2xl"
    >
      <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[color:var(--player-hud-border)]">
        <div className="flex items-center gap-2 min-w-0">
          <Ticket className="w-4 h-4 mochi-hud-accent-text shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-extrabold mochi-hud-text truncate">{p.hudInviteTitle}</p>
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="text-[10px] font-mono mochi-hud-text-sub">
                {p.hudRoom} {resolvedShard === null ? '—' : `#${resolvedShard}`} · {playerCount ?? '—'} {p.playingNow}
              </p>
              {serverMeta?.tickRate && (
                <span
                  data-testid="hud-server-node-badge"
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[9px] font-mono font-bold text-emerald-500 dark:text-emerald-300"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                  <span>
                    {serverMeta.tickRate}Hz {serverMeta.authority === 'rust-kernel-60hz' ? 'Rust' : 'Edge'}
                    {serverMeta.region ? ` · ${serverMeta.region}` : ''}
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={p.close}
          className="p-1.5 rounded-lg mochi-hud-hover mochi-hud-text-sub hover:mochi-hud-text"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* 1-Click Shareable Room URL */}
      <div className="space-y-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wider mochi-hud-text-sub">
          {p.hudLink}
        </span>
        <div className="flex items-center gap-1.5">
          <div className="select-all flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] text-[11px] font-mono mochi-hud-text-sub truncate">
            {shareLink}
          </div>
          <button
            type="button"
            data-testid="hud-copy-room-link-btn"
            onClick={() => void copyText(shareLink, 'link')}
            className="mochi-hud-accent-btn px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
          >
            {copiedKey === 'link' ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
            <span>{copiedKey === 'link' ? p.hudCopied : p.hudCopy}</span>
          </button>
        </div>
      </div>

      {/* Live 6-Char Party Code Generator */}
      <div className="space-y-1.5 pt-2 border-t border-[color:var(--player-hud-border)]">
        <span className="text-[10px] font-bold uppercase tracking-wider mochi-hud-text-sub">
          {p.partyCode}
        </span>
        {party ? (
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[color:var(--player-hover)] border border-[color:var(--player-accent)]">
            <span data-testid="hud-party-code-value" className="select-all text-base font-mono font-extrabold tracking-widest mochi-hud-text">
              {party.code}
            </span>
            <button
              type="button"
              onClick={() => void copyText(party.code, 'code')}
              className="mochi-hud-accent-btn px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
            >
              {copiedKey === 'code' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              <span>{copiedKey === 'code' ? p.hudCopied : p.hudCopy}</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            data-testid="hud-create-party-code-btn"
            disabled={!gameId || !token || resolvedShard === null || creating}
            onClick={() => void handleCreateParty()}
            className="w-full py-2 px-3 rounded-xl border border-[color:var(--player-hud-border)] mochi-hud-hover text-xs font-bold mochi-hud-text inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
          >
            {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Ticket className="w-3.5 h-3.5 mochi-hud-accent-text" />}
            <span>{token ? p.hudGenerateCode : p.hudSignInForCode}</span>
          </button>
        )}
        {error && <p className="text-[11px] text-rose-400">{error}</p>}
      </div>

      {/* Online Friends Quick Share */}
      {onlineFriends.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-[color:var(--player-hud-border)]">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider mochi-hud-text-sub">
            <Users className="w-3 h-3 mochi-hud-accent-text" aria-hidden="true" />
            <span>{p.homeFriendsOnlineTitle} ({onlineFriends.length})</span>
          </div>
          <div className="space-y-1">
            {onlineFriends.slice(0, 4).map((friend) => (
              <div key={friend.id} className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-[color:var(--player-hover)]">
                <div className="flex items-center gap-2 min-w-0">
                  <UserAvatar name={friend.name} avatarUrl={friend.avatarUrl} size="sm" online />
                  <span className="text-[11px] font-semibold mochi-hud-text truncate">{friend.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(party ? `${shareLink} (${p.partyCode} ${party.code})` : shareLink, 'link')}
                  className="px-2 py-0.5 rounded-md border border-[color:var(--player-hud-border)] text-[10px] font-bold mochi-hud-text-sub hover:mochi-hud-text"
                >
                  {p.hudCopyInvite}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
