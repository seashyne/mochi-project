// Compact Top-Right Tab Player List / Map Roster overlay (toggled with Tab key or HUD Players pill)

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { Crown, Flag, MicOff, Users, Volume2, VolumeX, X } from 'lucide-react';
import type { PlayerPresence } from '../../api/types';
import type { HudSnapshot } from '../../engine/runtime';
import { GameState } from '../../engine/runtime';
import { buildAvatarSnapshotSvg } from '../../engine/avatar/avatarSnapshot';
import { useAvatarStore } from '../../store/useAvatarStore';
import { useI18n } from '../../i18n/context';

const EMPTY_HUD: HudSnapshot = { scores: {}, leaderboard: [], notifications: [] };
const subscribeNoop = () => () => {};
const emptyHud = () => EMPTY_HUD;

export interface PlayerLeaderboardOverlayProps {
  isOpen: boolean;
  peers: PlayerPresence[];
  selfId: string | null;
  creatorId?: string | null;
  creatorName?: string | null;
  hudState?: GameState | null;
  mutedPeerIds: Set<string>;
  speakingPeerIds?: Set<string>;
  onClose: () => void;
  onToggleMutePeer: (peerId: string) => void;
  onReportPeer: (peer: PlayerPresence) => void;
}

export const PlayerLeaderboardOverlay: React.FC<PlayerLeaderboardOverlayProps> = ({
  isOpen,
  peers,
  selfId,
  creatorId,
  creatorName,
  hudState,
  mutedPeerIds,
  speakingPeerIds,
  onClose,
  onToggleMutePeer,
  onReportPeer
}) => {
  const { t } = useI18n();
  const myAvatar = useAvatarStore((s) => s.avatar);
  const [selectedPeerId, setSelectedPeerId] = useState<string | null>(null);
  const hud = useSyncExternalStore(
    hudState ? hudState.subscribe : subscribeNoop,
    hudState ? hudState.getSnapshot : emptyHud,
    hudState ? hudState.getSnapshot : emptyHud
  );

  const { enrichedPeers, statColumns } = useMemo(() => {
    const colSet = new Set<string>();
    const withLocal = peers.map((peer) => {
      const mergedStats =
        peer.id === selfId && Object.keys(hud.scores).length > 0
          ? { ...(peer.stats ?? {}), ...hud.scores }
          : peer.stats ?? {};
      for (const k of Object.keys(mergedStats)) colSet.add(k);
      return { ...peer, stats: mergedStats };
    });
    const cols = Array.from(colSet).slice(0, 3);
    const primary = cols[0];
    if (primary) {
      withLocal.sort((a, b) => {
        const av = typeof a.stats[primary] === 'number' ? Number(a.stats[primary]) : -Infinity;
        const bv = typeof b.stats[primary] === 'number' ? Number(b.stats[primary]) : -Infinity;
        return bv - av || a.joinedAt - b.joinedAt;
      });
    }
    return { enrichedPeers: withLocal, statColumns: cols };
  }, [peers, selfId, hud.scores]);

  if (!isOpen) return null;

  return (
    <aside
      aria-label={t.pages.playersInWorldCount}
      className="absolute top-14 end-3 z-25 min-w-[16rem] max-w-[min(22rem,calc(100%-1.5rem))] rounded-2xl bg-[#070b14]/80 backdrop-blur-md border border-white/10 shadow-2xl overflow-hidden text-slate-100"
    >
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/[0.08]">
        <div className="flex items-center gap-2 min-w-0">
          <Users className="w-3.5 h-3.5 mochi-hud-accent-text shrink-0" aria-hidden="true" />
          <span className="text-xs font-extrabold text-white truncate">{t.pages.playerListTabHint}</span>
          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-white/10 mochi-hud-accent-text tabular-nums">
            {peers.length}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <kbd className="px-1.5 py-0.5 rounded bg-white/10 font-mono text-[9px] font-bold text-slate-300">
            TAB
          </kbd>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close player list"
            className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {statColumns.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-3 py-1 bg-white/[0.03] border-b border-white/[0.06] text-[10px] font-mono uppercase tracking-wider text-slate-400">
          <span className="truncate">{t.pages.playerListTabHint}</span>
          <div className="flex items-center gap-3 shrink-0">
            {statColumns.map((col) => (
              <span key={col} className="w-11 text-end truncate">{col}</span>
            ))}
          </div>
        </div>
      )}

      <div className="max-h-[42dvh] overflow-y-auto p-1.5 space-y-1">
        {enrichedPeers.map((peer) => {
          const isSelf = peer.id === selfId;
          const isCreator = Boolean(
            (creatorId && peer.id === creatorId) ||
            (creatorName && peer.username.toLowerCase() === creatorName.toLowerCase())
          );
          const isMuted = mutedPeerIds.has(peer.id);
          const isSpeaking = Boolean(speakingPeerIds?.has(peer.id)) && !isMuted;
          const expanded = selectedPeerId === peer.id && !isSelf;

          return (
            <div key={peer.id} className="rounded-xl bg-white/[0.03] hover:bg-white/[0.06] transition-colors">
              <button
                type="button"
                onClick={() => !isSelf && setSelectedPeerId((cur) => (cur === peer.id ? null : peer.id))}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-start ${
                  isSelf ? 'cursor-default' : 'cursor-pointer'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <img
                    src={buildAvatarSnapshotSvg(peer.username, isSelf ? myAvatar : undefined)}
                    alt=""
                    className="w-5 h-5 rounded-md shrink-0 border border-white/15"
                  />
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${isSpeaking ? 'bg-emerald-300 ring-2 ring-emerald-400/40' : 'bg-emerald-400'}`}
                    aria-hidden="true"
                  />
                  {isCreator && (
                    <Crown className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
                  )}
                  <span
                    className={`text-xs font-bold truncate ${
                      isSelf ? 'mochi-hud-accent-text' : 'text-white'
                    }`}
                  >
                    {peer.username}
                  </span>
                  {peer.voiceActive && !peer.voiceMuted && !isMuted && (
                    <Volume2 className={`w-3 h-3 shrink-0 ${isSpeaking ? 'text-emerald-300' : 'text-slate-400'}`} aria-hidden="true" />
                  )}
                  {(isMuted || peer.voiceMuted) && (
                    <MicOff className="w-3 h-3 text-rose-400/80 shrink-0" aria-hidden="true" />
                  )}
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {statColumns.map((col) => (
                    <span key={col} className="w-11 text-end font-mono text-[11px] font-bold text-slate-200 tabular-nums truncate">
                      {peer.stats[col] ?? '-'}
                    </span>
                  ))}
                  {isSelf && statColumns.length === 0 && (
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      {t.pages.playersYouBadge}
                    </span>
                  )}
                </div>
              </button>

              {expanded && (
                <div className="flex items-center gap-1.5 px-2.5 pb-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => onToggleMutePeer(peer.id)}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-white/[0.07] hover:bg-white/15 text-[10px] font-bold text-slate-200"
                  >
                    {isMuted ? (
                      <VolumeX className="w-3 h-3 text-rose-300" aria-hidden="true" />
                    ) : (
                      <Volume2 className="w-3 h-3" aria-hidden="true" />
                    )}
                    <span>{isMuted ? t.pages.playersActionUnmuteChat : t.pages.playersActionBlockChat}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onReportPeer(peer);
                      onClose();
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-[10px] font-bold text-rose-200"
                  >
                    <Flag className="w-3 h-3" aria-hidden="true" />
                    <span>{t.pages.playersActionReport}</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};
