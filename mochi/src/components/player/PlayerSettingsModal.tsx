// Center in-game Esc Menu dialog: Players Roster, Graphics, Categorized Audio, Controls, Customize, Report + Respawn/Leave/Resume

import React, { useEffect, useId, useRef, useState } from 'react';
import {
  X, SlidersHorizontal, MonitorPlay, Keyboard,
  Users, Volume2, Palette, Flag
} from 'lucide-react';
import type { AudioBus } from '../../engine/runtime/audioBus';
import type { PlayerPresence } from '../../api/types';
import type { ReportTargetType } from '../../api/reports';
import { useI18n } from '../../i18n/context';
import { GameSettingsValues } from '../../store/useGameSettingsStore';
import { attachDialogLightDismiss } from '../../lib/dialogDismiss';
import { GraphicsSettingsPanel } from './PlayerGraphicsPanel';
import { PlayerPlayersPanel } from './PlayerPlayersPanel';
import { PlayerAudioPanel } from './PlayerAudioPanel';
import { PlayerControlsPanel } from './PlayerControlsPanel';
import { PlayerCustomizePanel } from './PlayerCustomizePanel';
import { PlayerReportPanel } from './PlayerReportPanel';
import { PlayerSettingsFooter } from './PlayerSettingsFooter';

export type GameMenuTabId = 'players' | 'graphics' | 'audio' | 'controls' | 'customize' | 'report';

export interface PlayerSettingsModalProps {
  isOpen: boolean;
  gameTitle: string;
  gameId?: string;
  roomId?: string;
  creatorId?: string | null;
  creatorName?: string | null;
  settings: GameSettingsValues;
  isFullscreen: boolean;
  isPaused?: boolean;
  initialTab?: GameMenuTabId | 'settings';
  initialReportTarget?: { type: ReportTargetType; userId?: string; username?: string } | null;
  peers?: PlayerPresence[];
  selfId?: string | null;
  shard?: number | null;
  inviteUrl?: string;
  mutedPeerIds?: Set<string>;
  audioBus?: AudioBus | null;
  allowShiftLock?: boolean;
  voiceChatEnabled?: boolean;
  onToggleMutePeer?: (peerId: string) => void;
  onTogglePause?: () => void;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<GameSettingsValues>) => void;
  onSetQualityLevel: (level: number) => void;
  onResetDefaults: () => void;
  onToggleFullscreen: () => void;
  onRestartScene: () => void;
  onLeaveGame: () => void;
}

function normalizeInitialTab(tab?: GameMenuTabId | 'settings'): GameMenuTabId {
  if (!tab) return 'players';
  if (tab === 'settings') return 'audio';
  return tab;
}

export const PlayerSettingsModal: React.FC<PlayerSettingsModalProps> = ({
  isOpen,
  gameTitle,
  gameId,
  roomId,
  creatorId,
  creatorName,
  settings,
  isFullscreen,
  isPaused = false,
  initialTab = 'players',
  initialReportTarget = null,
  peers = [],
  selfId = null,
  shard = null,
  inviteUrl = '',
  mutedPeerIds = new Set<string>(),
  audioBus = null,
  allowShiftLock = true,
  voiceChatEnabled = true,
  onToggleMutePeer = () => {},
  onTogglePause,
  onClose,
  onUpdateSettings,
  onSetQualityLevel,
  onResetDefaults,
  onToggleFullscreen,
  onRestartScene,
  onLeaveGame
}) => {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<GameMenuTabId>(() => normalizeInitialTab(initialTab));
  const [reportTarget, setReportTarget] = useState<{ type: ReportTargetType; userId?: string; username?: string } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const titleId = useId();
  const baseId = useId();

  useEffect(() => {
    setActiveTab(normalizeInitialTab(initialTab));
  }, [initialTab]);

  useEffect(() => {
    if (initialReportTarget) {
      setReportTarget(initialReportTarget);
      setActiveTab('report');
    }
  }, [initialReportTarget]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    } else if (!isOpen && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
  }, [isOpen]);

  useEffect(() => (dialogRef.current ? attachDialogLightDismiss(dialogRef.current) : undefined), []);

  const selectTab = (id: GameMenuTabId) => {
    setActiveTab(id);
    tabRefs.current[id]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };

  const tabs: { id: GameMenuTabId; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'players', label: t.pages.gameTabPlayers, icon: <Users className="w-4 h-4 shrink-0" aria-hidden="true" />, badge: selfId ? peers.length : undefined },
    { id: 'graphics', label: t.pages.gameTabGraphics, icon: <MonitorPlay className="w-4 h-4 shrink-0" aria-hidden="true" /> },
    { id: 'audio', label: t.pages.gameTabAudio, icon: <Volume2 className="w-4 h-4 shrink-0" aria-hidden="true" /> },
    { id: 'controls', label: t.pages.gameTabControls, icon: <Keyboard className="w-4 h-4 shrink-0" aria-hidden="true" /> },
    { id: 'customize', label: t.pages.gameTabCustomize, icon: <Palette className="w-4 h-4 shrink-0" aria-hidden="true" /> },
    { id: 'report', label: t.pages.gameTabReport, icon: <Flag className="w-4 h-4 shrink-0" aria-hidden="true" /> }
  ];

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const isNext = e.key === 'ArrowDown' || e.key === 'ArrowRight';
    const isPrev = e.key === 'ArrowUp' || e.key === 'ArrowLeft';
    if (!isNext && !isPrev && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const nextIdx =
      e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1
        : isNext ? (idx + 1) % tabs.length : (idx - 1 + tabs.length) % tabs.length;
    const nextTab = tabs[nextIdx];
    selectTab(nextTab.id);
    tabRefs.current[nextTab.id]?.focus();
  };

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      className="mochi-game-dialog"
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[color:var(--player-hud-border)]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl mochi-hud-accent-btn flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id={titleId} className="text-base font-black mochi-hud-text tracking-tight truncate">
                {t.pages.gameMenuTitle}
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[color:var(--player-hover)] mochi-hud-accent-text truncate max-w-[14rem]">
                {gameTitle}
              </span>
            </div>
            <p className="text-[11px] mochi-hud-text-sub truncate">{t.pages.gameMenuSubtitle}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close settings menu"
          className="mochi-hud-btn px-2 mochi-hud-text-sub hover:text-[color:var(--player-hud-text)] mochi-hud-hover shrink-0"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Two-Pane Body */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row">
        <nav
          aria-label={t.pages.gameMenuTitle}
          className="md:w-60 shrink-0 border-b md:border-b-0 md:border-e border-[color:var(--player-hud-border)] p-2.5 md:p-3.5 bg-[color:var(--player-hover)]"
        >
          <div role="tablist" aria-label={t.pages.gameMenuTitle} className="mochi-game-tablist mochi-game-tablist-vertical">
            {tabs.map((tab, idx) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => { tabRefs.current[tab.id] = el; }}
                  id={`${baseId}-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => selectTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className="mochi-game-tab"
                >
                  {tab.icon}
                  <span className="flex-1 text-start truncate">{tab.label}</span>
                  {typeof tab.badge === 'number' && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-[color:var(--player-hover)] mochi-hud-text tabular-nums">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>

        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${activeTab}`}
          tabIndex={0}
          className="flex-1 overflow-y-auto p-5 md:p-6 focus:outline-none"
        >
          {activeTab === 'players' && (
            <PlayerPlayersPanel
              peers={peers}
              selfId={selfId}
              creatorId={creatorId}
              creatorName={creatorName}
              shard={shard}
              inviteUrl={inviteUrl}
              mutedPeerIds={mutedPeerIds}
              onToggleMutePeer={onToggleMutePeer}
              onReportPlayer={(peer) => {
                setReportTarget({ type: 'player', userId: peer.id, username: peer.username });
                selectTab('report');
              }}
            />
          )}
          {activeTab === 'graphics' && (
            <GraphicsSettingsPanel
              settings={settings}
              onUpdate={onUpdateSettings}
              onSetQualityLevel={onSetQualityLevel}
            />
          )}
          {activeTab === 'audio' && (
            <PlayerAudioPanel settings={settings} audioBus={audioBus} voiceChatEnabled={voiceChatEnabled} onUpdate={onUpdateSettings} />
          )}
          {activeTab === 'controls' && (
            <PlayerControlsPanel
              settings={settings}
              allowShiftLock={allowShiftLock}
              onUpdate={onUpdateSettings}
              onResetDefaults={onResetDefaults}
            />
          )}
          {activeTab === 'customize' && (
            <PlayerCustomizePanel
              settings={settings}
              isFullscreen={isFullscreen}
              onUpdate={onUpdateSettings}
              onToggleFullscreen={onToggleFullscreen}
            />
          )}
          {activeTab === 'report' && (
            <PlayerReportPanel
              peers={peers}
              selfId={selfId}
              gameId={gameId}
              roomId={roomId}
              initialTarget={reportTarget}
            />
          )}
        </div>
      </div>

      <PlayerSettingsFooter
        isPaused={isPaused}
        onTogglePause={onTogglePause}
        onClose={onClose}
        onRespawn={onRestartScene}
        onLeaveGame={onLeaveGame}
      />
    </dialog>
  );
};

export default PlayerSettingsModal;
