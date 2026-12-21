// Live in-world player roster, server instance info + invite copy, and quick Mute/Report actions

import React, { useState } from 'react';
import { Users, Copy, Check, Flag, VolumeX, Volume2, Crown, Radio, UserPlus, UserCheck, UserRound, Loader2 } from 'lucide-react';
import type { PlayerPresence } from '../../api/types';
import { useI18n } from '../../i18n/context';
import { useAuthStore } from '../../store/useAuthStore';
import { useSocialStore } from '../../store/useSocialStore';

export interface PlayerPlayersPanelProps {
  peers: PlayerPresence[];
  selfId: string | null;
  creatorId?: string | null;
  creatorName?: string | null;
  shard: number | null;
  inviteUrl: string;
  mutedPeerIds: Set<string>;
  onToggleMutePeer: (peerId: string) => void;
  onReportPlayer: (peer: PlayerPresence) => void;
}

export const PlayerPlayersPanel: React.FC<PlayerPlayersPanelProps> = ({
  peers,
  selfId,
  creatorId,
  creatorName,
  shard,
  inviteUrl,
  mutedPeerIds,
  onToggleMutePeer,
  onReportPlayer
}) => {
  const { t } = useI18n();
  const token = useAuthStore((s) => s.token);
  const friends = useSocialStore((s) => s.friends);
  const addCloudFriend = useSocialStore((s) => s.addCloudFriend);
  const [copied, setCopied] = useState(false);
  const [addingPeerId, setAddingPeerId] = useState<string | null>(null);

  const handleAddPeerFriend = async (peer: PlayerPresence) => {
    if (!token || addingPeerId) return;
    setAddingPeerId(peer.id);
    await addCloudFriend(peer.id || peer.username, token);
    setAddingPeerId(null);
  };

  const copyInvite = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="space-y-4">
      {/* Active Instance Banner + Invite Copy */}
      <div className="p-3.5 rounded-2xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] flex items-center justify-center shrink-0">
            <Radio className="w-4 h-4 mochi-hud-accent-text" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-extrabold mochi-hud-text flex items-center gap-2">
              <span>{t.pages.playersInWorldCount}</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[color:var(--player-hover)] mochi-hud-accent-text tabular-nums">
                {selfId ? peers.length : '—'}
              </span>
            </div>
            <div className="text-[11px] font-mono mochi-hud-text-sub truncate">
              {shard !== null ? `${t.player.roomShard} #${shard}` : '—'}
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={shard === null}
          onClick={copyInvite}
          className="mochi-hud-btn px-3 text-xs font-bold bg-[color:var(--player-hover)] mochi-hud-hover-strong border border-[color:var(--player-hud-border)] mochi-hud-text shrink-0"
        >
          {copied ? (
            <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
          ) : (
            <Copy className="w-3.5 h-3.5 mochi-hud-accent-text" aria-hidden="true" />
          )}
          <span>{copied ? t.player.inviteCopied : t.player.copyInvite}</span>
        </button>
      </div>

      {/* Player Rows */}
      <div className="space-y-2">
        {peers.map((peer) => {
          const isSelf = peer.id === selfId;
          const isCreator = Boolean(
            (creatorId && peer.id === creatorId) ||
            (creatorName && peer.username.toLowerCase() === creatorName.toLowerCase())
          );
          const isMuted = mutedPeerIds.has(peer.id);

          return (
            <div
              key={peer.id}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative w-9 h-9 rounded-xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] flex items-center justify-center font-black text-xs mochi-hud-text uppercase shrink-0">
                  {peer.username.slice(0, 2)}
                  <span
                    className="absolute -bottom-0.5 -end-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[color:var(--mochi-surface)]"
                    aria-hidden="true"
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold mochi-hud-text truncate">{peer.username}</span>
                    {isSelf && (
                      <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[color:var(--player-hover)] mochi-hud-accent-text">
                        {t.pages.playersYouBadge}
                      </span>
                    )}
                    {isCreator && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-400/25">
                        <Crown className="w-2.5 h-2.5" aria-hidden="true" />
                        {t.pages.playersHostBadge}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-emerald-400">{t.pages.playersOnlineStatus}</div>
                </div>
              </div>

              {!isSelf && (
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <a
                    href={`/profile/${encodeURIComponent(peer.id || peer.username)}`}
                    target="_blank"
                    rel="noreferrer"
                    title={t.pages.openProfile}
                    className="mochi-hud-btn px-2.5 text-[11px] font-semibold bg-[color:var(--player-hover)] mochi-hud-text border border-[color:var(--player-hud-border)] mochi-hud-hover-strong"
                  >
                    <UserRound className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.pages.navProfile}</span>
                  </a>
                  {token && (() => {
                    const isFriend = friends.some(
                      (f) => f.id === peer.id || (f.username && f.username.toLowerCase() === peer.username.toLowerCase())
                    );
                    return isFriend ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
                        <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.pages.friendsTitle}</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={addingPeerId === peer.id}
                        onClick={() => void handleAddPeerFriend(peer)}
                        className="mochi-hud-btn px-2.5 text-[11px] font-bold bg-sky-500/20 text-sky-200 border border-sky-400/30 hover:bg-sky-500/30"
                      >
                        {addingPeerId === peer.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{t.pages.add}</span>
                      </button>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => onToggleMutePeer(peer.id)}
                    aria-pressed={isMuted}
                    className={`mochi-hud-btn px-2.5 text-[11px] font-semibold border ${
                      isMuted
                        ? 'bg-rose-500/20 text-rose-200 border-rose-500/30'
                        : 'bg-[color:var(--player-hover)] mochi-hud-text border-[color:var(--player-hud-border)] mochi-hud-hover-strong'
                    }`}
                  >
                    {isMuted ? (
                      <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{isMuted ? t.pages.playersActionUnmuteChat : t.pages.playersActionBlockChat}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onReportPlayer(peer)}
                    className="mochi-hud-btn px-2.5 text-[11px] font-semibold bg-[color:var(--player-hover)] mochi-hud-text border border-[color:var(--player-hud-border)] hover:text-rose-200 hover:bg-rose-500/15 hover:border-rose-500/30"
                  >
                    <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{t.pages.playersActionReport}</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Helpful Solo Note when no remote peers are present yet */}
      {selfId && peers.length === 1 && (
        <div className="p-3.5 rounded-2xl bg-[color:var(--player-hover)] border border-dashed border-[color:var(--player-hud-border)] flex items-start gap-3">
          <Users className="w-4 h-4 mochi-hud-accent-text mt-0.5 shrink-0" aria-hidden="true" />
          <div className="space-y-0.5">
            <div className="text-xs font-bold mochi-hud-text">{t.pages.playersSoloTitle}</div>
            <p className="text-[11px] mochi-hud-text-sub leading-relaxed">{t.pages.playersSoloHint}</p>
          </div>
        </div>
      )}
    </div>
  );
};
