// Backward-compatible barrel composing Audio + Customize + Camera/Controls panels under 300 lines

import React from 'react';
import { GameSettingsValues } from '../../store/useGameSettingsStore';
import { GraphicsSettingsPanel } from './PlayerGraphicsPanel';
import { PlayerAudioPanel } from './PlayerAudioPanel';
import { PlayerControlsPanel } from './PlayerControlsPanel';

export { GraphicsSettingsPanel, PlayerControlsPanel as ControlsSettingsPanel };

export interface GeneralSettingsPanelProps {
  settings: GameSettingsValues;
  isFullscreen: boolean;
  onUpdate: (patch: Partial<GameSettingsValues>) => void;
  onToggleFullscreen: () => void;
}

export const GeneralSettingsPanel: React.FC<GeneralSettingsPanelProps> = ({
  settings,
  onUpdate
}) => (
  <div className="space-y-4">
    <PlayerAudioPanel settings={settings} onUpdate={onUpdate} />
    <PlayerControlsPanel settings={settings} onUpdate={onUpdate} onResetDefaults={() => {}} />
  </div>
);
