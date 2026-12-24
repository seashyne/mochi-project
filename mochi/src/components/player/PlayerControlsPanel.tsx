// Camera & Controls panel for the center Esc Game Menu

import React from 'react';
import { Keyboard, RotateCcw, Sliders } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import type { GameSettingsValues } from '../../store/useGameSettingsStore';
import { SettingsSwitchRow } from './PlayerGraphicsPanel';

export interface PlayerControlsPanelProps {
  settings: GameSettingsValues;
  allowShiftLock?: boolean;
  onUpdate: (patch: Partial<GameSettingsValues>) => void;
  onResetDefaults: () => void;
}

const CONTROL_KEYS: {
  keys: string;
  keyName: 'ctrlMoveCharacter' | 'ctrlJump' | 'ctrlSprint' | 'ctrlOrbitCamera' | 'ctrlGameMenu' | 'ctrlConsole';
}[] = [
  { keys: 'W A S D', keyName: 'ctrlMoveCharacter' },
  { keys: 'SPACE', keyName: 'ctrlJump' },
  { keys: 'SHIFT', keyName: 'ctrlSprint' },
  { keys: 'MOUSE DRAG', keyName: 'ctrlOrbitCamera' },
  { keys: 'ESC', keyName: 'ctrlGameMenu' },
  { keys: 'F9 / CTRL + /', keyName: 'ctrlConsole' }
];

export const PlayerControlsPanel: React.FC<PlayerControlsPanelProps> = ({
  settings,
  allowShiftLock = true,
  onUpdate,
  onResetDefaults
}) => {
  const { t } = useI18n();

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="px-3.5 py-2.5 rounded-xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="mochi-ctrl-sens" className="inline-flex items-center gap-1.5 font-semibold mochi-hud-text">
              <Sliders className="w-3.5 h-3.5 mochi-hud-accent-text" aria-hidden="true" />
              <span>{t.pages.cameraSensitivity}</span>
            </label>
            <span className="font-mono font-bold mochi-hud-accent-text tabular-nums">
              {settings.cameraSensitivity.toFixed(1)}x
            </span>
          </div>
          <input
            id="mochi-ctrl-sens"
            type="range"
            min={0.4}
            max={2.0}
            step={0.1}
            value={settings.cameraSensitivity}
            onChange={(e) => onUpdate({ cameraSensitivity: Number(e.target.value) })}
            className="mochi-range-slider w-full"
          />
        </div>

        <div className="px-3.5 py-2.5 rounded-xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="mochi-ctrl-smooth" className="inline-flex items-center gap-1.5 font-semibold mochi-hud-text">
              <Sliders className="w-3.5 h-3.5 mochi-hud-accent-text" aria-hidden="true" />
              <span>{t.pages.cameraSmoothing}</span>
            </label>
            <span className="font-mono font-bold mochi-hud-accent-text tabular-nums">
              {settings.cameraSmoothing}
            </span>
          </div>
          <input
            id="mochi-ctrl-smooth"
            type="range"
            min={4}
            max={24}
            step={1}
            value={settings.cameraSmoothing}
            onChange={(e) => onUpdate({ cameraSmoothing: Number(e.target.value) })}
            className="mochi-range-slider w-full"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <SettingsSwitchRow
          id="mochi-ctrl-invert-y"
          label={t.pages.cameraInvertY}
          checked={settings.invertCameraY}
          onChange={(invertCameraY) => onUpdate({ invertCameraY })}
        />
        <SettingsSwitchRow
          id="mochi-ctrl-invert-x"
          label={t.pages.invertCameraX}
          checked={settings.invertCameraX}
          onChange={(invertCameraX) => onUpdate({ invertCameraX })}
        />
        <SettingsSwitchRow
          id="mochi-ctrl-lock-follow"
          label={t.pages.cameraLockFollow}
          checked={settings.cameraLockMode === 'follow'}
          onChange={(follow) => onUpdate({ cameraLockMode: follow ? 'follow' : 'free' })}
        />
        {allowShiftLock && (
          <SettingsSwitchRow
            id="mochi-ctrl-shift-lock"
            label={t.pages.cameraShiftLock}
            checked={settings.cameraLockMode === 'shift_lock'}
            onChange={(locked) => onUpdate({ cameraLockMode: locked ? 'shift_lock' : 'free' })}
          />
        )}
        <SettingsSwitchRow
          id="mochi-ctrl-touchpad"
          label={t.pages.playerTouchControls}
          checked={settings.showTouchPad}
          onChange={(showTouchPad) => onUpdate({ showTouchPad })}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {CONTROL_KEYS.map((item) => (
          <div
            key={item.keys}
            className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)]"
          >
            <span className="inline-flex items-center gap-2 text-xs mochi-hud-text-sub">
              <Keyboard className="w-3.5 h-3.5 mochi-hud-text-sub shrink-0" aria-hidden="true" />
              <span>{t.pages[item.keyName]}</span>
            </span>
            <kbd className="px-2 py-0.5 rounded-md bg-[color:var(--mochi-bg)] border border-[color:var(--player-hud-border)] font-mono text-[10px] font-bold mochi-hud-accent-text shrink-0">
              {item.keys}
            </kbd>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <p className="text-[11px] mochi-hud-text-sub">{t.pages.gameEscHint}</p>
        <button
          type="button"
          onClick={onResetDefaults}
          className="mochi-hud-hover inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] text-[13px] font-semibold mochi-hud-text transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5 mochi-hud-accent-text" aria-hidden="true" />
          <span>{t.pages.gameResetDefaults}</span>
        </button>
      </div>
    </div>
  );
};
