// Full-screen player stage overlay layers: touch controls, Lua UI, live HUD, optional console/status hints, overlay chat & Tab roster.

import React from 'react';
import { Terminal } from 'lucide-react';
import { GameState, SessionConsole } from '../../engine/runtime';
import { RealtimeRoomClient } from '../../api/rooms';
import type { PlayerPresence } from '../../api/types';
import { useI18n } from '../../i18n/context';
import { GameHud } from '../runtime/GameHud';
import { SessionTerminal } from '../runtime/SessionTerminal';
import { TouchJoystick } from './TouchJoystick';
import { LuaOverlays } from './LuaOverlays';
import { PlayerChatDrawer } from './PlayerChatDrawer';
import { PlayerLeaderboardOverlay } from './PlayerLeaderboardOverlay';
import type { BackpackRuntime } from '../../engine/runtime/backpackRuntime';
import type { CameraLockMode } from '../../store/useGameSettingsStore';
import { PlayerBackpackBar } from './PlayerBackpackBar';
import { PlayerPerfStatsBar, PlayerPerfSnapshot } from './PlayerPerfStatsBar';

export interface PlayerStageOverlaysProps {
  roomId: string;
  showTouchPad: boolean;
  showPerfStats: boolean;
  showControlHints?: boolean;
  showDevConsole?: boolean;
  perfStats: PlayerPerfSnapshot;
  hudState: GameState | null;
  backpack?: BackpackRuntime | null;
  cameraLockMode?: CameraLockMode;
  allowShiftLock?: boolean;
  classicChatEnabled?: boolean;
  consoleSession: SessionConsole;
  roomClient: RealtimeRoomClient | null;
  peers?: PlayerPresence[];
  selfId?: string | null;
  creatorId?: string | null;
  creatorName?: string | null;
  mutedPeerIds?: Set<string>;
  speakingPeerIds?: Set<string>;
  isChatOpen: boolean;
  isTabRosterOpen?: boolean;
  activeInputSummary: string;
  onCloseChat: () => void;
  onCloseTabRoster?: () => void;
  onToggleMutePeer?: (peerId: string) => void;
  onReportPeer?: (peer: PlayerPresence) => void;
  onVirtualMove: (vec: { x: number; y: number }) => void;
  onVirtualAction: (action: 'jump' | 'sprint', active: boolean) => void;
}

export const PlayerStageOverlays: React.FC<PlayerStageOverlaysProps> = ({
  roomId,
  showTouchPad,
  showPerfStats,
  showControlHints = false,
  showDevConsole = false,
  perfStats,
  hudState,
  backpack = null,
  cameraLockMode = 'free',
  allowShiftLock = true,
  classicChatEnabled = true,
  consoleSession,
  roomClient,
  peers = [],
  selfId = null,
  creatorId,
  creatorName,
  mutedPeerIds = new Set<string>(),
  speakingPeerIds,
  isChatOpen,
  isTabRosterOpen = false,
  activeInputSummary,
  onCloseChat,
  onCloseTabRoster = () => {},
  onToggleMutePeer = () => {},
  onReportPeer = () => {},
  onVirtualMove,
  onVirtualAction
}) => {
  const { t } = useI18n();

  return (
    <>
      <PlayerPerfStatsBar visible={showPerfStats} stats={perfStats} />
      <TouchJoystick
        className={showTouchPad ? 'mochi-touch-force-visible' : 'mochi-touch-auto'}
        onMove={onVirtualMove}
        onAction={onVirtualAction}
      />

      <LuaOverlays />
      {hudState && <GameHud state={hudState} hint="" className="pt-16 pb-14" />}
      {showDevConsole && (
        <SessionTerminal
          session={consoleSession}
          title="Game Output"
          containerClassName="absolute bottom-3 start-3 z-20 max-w-xl"
          className="h-[210px]"
          hotkey
          defaultOpen={false}
        />
      )}

      {classicChatEnabled && (
        <PlayerChatDrawer
          roomId={roomId}
          isOpen={isChatOpen}
          onClose={onCloseChat}
          roomClient={roomClient}
          mutedPeerIds={mutedPeerIds}
          creatorId={creatorId}
          creatorName={creatorName}
        />
      )}

      <PlayerLeaderboardOverlay
        isOpen={isTabRosterOpen}
        peers={peers}
        selfId={selfId}
        creatorId={creatorId}
        creatorName={creatorName}
        hudState={hudState}
        mutedPeerIds={mutedPeerIds}
        speakingPeerIds={speakingPeerIds}
        onClose={onCloseTabRoster}
        onToggleMutePeer={onToggleMutePeer}
        onReportPeer={onReportPeer}
      />

      {allowShiftLock && cameraLockMode === 'shift_lock' && (
        <div className="pointer-events-none absolute inset-0 z-15 flex items-center justify-center" aria-hidden="true">
          <div className="w-2.5 h-2.5 rounded-full border-2 border-[color:var(--player-accent)] bg-[color:var(--player-on-accent)] shadow-[0_0_8px_color-mix(in_oklab,var(--player-accent)_80%,transparent)]" />
        </div>
      )}

      <PlayerBackpackBar backpack={backpack} />

      {showControlHints && (
        <div className="mochi-player-bottombar absolute inset-x-0 bottom-0 z-10 flex justify-center pointer-events-none">
          <div className="mochi-hud-pill hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono mochi-hud-text-sub">
            <Terminal className="w-3.5 h-3.5 mochi-hud-accent-text" aria-hidden="true" />
            <span>{t.player.inputController}: {activeInputSummary}</span>
          </div>
        </div>
      )}
    </>
  );
};

export default PlayerStageOverlays;
