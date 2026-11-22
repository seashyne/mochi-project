// Compact Top-Right Tab Player List / Map Roster overlay (toggled with Tab key or HUD Players pill)

import React, { useState } from 'react';
import { Crown, Flag, Users, Volume2, VolumeX, X } from 'lucide-react';
import type { PlayerPresence } from '../../api/types';
import { GameState } from '../../engine/runtime';
import { useI18n } from '../../i18n/context';

export interface PlayerLeaderboardOverlayProps {
  isOpen: boolean;
  peers: PlayerPresence[];
  selfId: string | null;
  creatorId?: string | null;
  creatorName?: string | null;
  hudState?: GameState | null;
  mutedPeerIds: Set<string>;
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
  mutedPeerIds,
  onClose,
  onToggleMutePeer,
  onReportPeer
}) => {
  const { t } = useI18n();
  const [selectedPeerId, setSelectedPeerId] = useState<string | null>(null);

  if (!isOpen) return null;

  return (
    <aside
      aria-label={t.pages.playersInWorldCount}
      className="absolute top-14 end-3 z-25 w-64 max-w-[calc(100%-1.5rem)] rounded-2xl bg-[#070b14]/80 backdrop-blur-md border border-white/10 shadow-2xl overflow-hidden text-slate-100"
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

      <div className="max-h-[42dvh] overflow-y-auto p-1.5 space-y-1">
        {peers.map((peer) => {
          const isSelf = peer.id === selfId;
          const isCreator = Boolean(
            (creatorId && peer.id === creatorId) ||
            (creatorName && peer.username.toLowerCase() === creatorName.toLowerCase())
          );
          const isMuted = mutedPeerIds.has(peer.id);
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
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"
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
                </div>
                {isSelf && (
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                    {t.pages.playersYouBadge}
                  </span>
                )}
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
