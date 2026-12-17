// Categorized Audio Mixer tab: Master + SFX, Music, Ambient, UI buses + Mute switches, Test Tone & 3D Spatial Audio

import React, { useId } from 'react';
import { Volume2, VolumeX, Music, Waves, MousePointerClick, Sparkles, Compass } from 'lucide-react';
import type { AudioBus, AudioBusName } from '../../engine/runtime/audioBus';
import { useI18n } from '../../i18n/context';
import type { GameSettingsValues } from '../../store/useGameSettingsStore';
import { SettingsSwitchRow } from './PlayerGraphicsPanel';
import { PlayerAudioDevicesCard } from './PlayerAudioDevicesCard';

export interface PlayerAudioPanelProps {
  settings: GameSettingsValues;
  audioBus?: AudioBus | null;
  voiceChatEnabled?: boolean;
  onUpdate: (patch: Partial<GameSettingsValues>) => void;
}

interface ChannelConfig {
  key: 'master' | AudioBusName;
  volField: 'masterVolume' | 'sfxVolume' | 'musicVolume' | 'ambientVolume' | 'uiVolume';
  muteField: 'masterMuted' | 'sfxMuted' | 'musicMuted' | 'ambientMuted' | 'uiMuted';
  bus: AudioBusName;
  icon: React.ReactNode;
}

export const PlayerAudioPanel: React.FC<PlayerAudioPanelProps> = ({
  settings,
  audioBus,
  voiceChatEnabled = true,
  onUpdate
}) => {
  const { t } = useI18n();
  const baseId = useId();

  const channels: (ChannelConfig & { label: string })[] = [
    {
      key: 'sfx',
      label: t.pages.audioSfxVolume,
      volField: 'sfxVolume',
      muteField: 'sfxMuted',
      bus: 'sfx',
      icon: <Sparkles className="w-4 h-4 mochi-hud-accent-text" aria-hidden="true" />
    },
    {
      key: 'music',
      label: t.pages.audioMusicVolume,
      volField: 'musicVolume',
      muteField: 'musicMuted',
      bus: 'music',
      icon: <Music className="w-4 h-4 mochi-hud-accent-text" aria-hidden="true" />
    },
    {
      key: 'ambient',
      label: t.pages.audioAmbientVolume,
      volField: 'ambientVolume',
      muteField: 'ambientMuted',
      bus: 'ambient',
      icon: <Waves className="w-4 h-4 mochi-hud-accent-text" aria-hidden="true" />
    },
    {
      key: 'ui',
      label: t.pages.audioUiVolume,
      volField: 'uiVolume',
      muteField: 'uiMuted',
      bus: 'ui',
      icon: <MousePointerClick className="w-4 h-4 mochi-hud-accent-text" aria-hidden="true" />
    }
  ];

  const masterMuted = settings.masterMuted || settings.masterVolume <= 0;

  return (
    <div className="space-y-4">
      <PlayerAudioDevicesCard settings={settings} voiceChatEnabled={voiceChatEnabled} onUpdate={onUpdate} />

      {/* Master Bus */}
      <div className="p-4 rounded-2xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor={`${baseId}-master`} className="inline-flex items-center gap-2 text-xs font-extrabold mochi-hud-text">
            {masterMuted ? (
              <VolumeX className="w-4 h-4 text-rose-400" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4 mochi-hud-accent-text" aria-hidden="true" />
            )}
            <span>{t.pages.audioMasterVolume}</span>
          </label>
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs font-bold mochi-hud-accent-text tabular-nums">
              {settings.masterVolume}%
            </span>
            <button
              type="button"
              onClick={() => onUpdate({ masterMuted: !settings.masterMuted })}
              aria-pressed={settings.masterMuted}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                settings.masterMuted
                  ? 'bg-rose-500/20 text-rose-200 border-rose-500/35'
                  : 'bg-[color:var(--player-hover)] mochi-hud-text border-[color:var(--player-hud-border)] mochi-hud-hover-strong'
              }`}
            >
              {t.pages.audioMute}
            </button>
          </div>
        </div>
        <input
          id={`${baseId}-master`}
          type="range"
          min={0}
          max={100}
          step={1}
          aria-valuetext={`${settings.masterVolume}%`}
          value={settings.masterVolume}
          onChange={(e) => onUpdate({ masterVolume: Number(e.target.value), masterMuted: false })}
          className="mochi-range-slider w-full"
        />
      </div>

      {/* Category Channels */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {channels.map((ch) => {
          const vol = settings[ch.volField];
          const isMuted = settings[ch.muteField] || vol <= 0;
          const sliderId = `${baseId}-${ch.key}`;

          return (
            <div
              key={ch.key}
              className="p-3.5 rounded-2xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={sliderId} className="inline-flex items-center gap-2 text-xs font-bold mochi-hud-text min-w-0">
                  {ch.icon}
                  <span className="truncate">{ch.label}</span>
                </label>
                <span className="font-mono text-[11px] font-bold mochi-hud-text-sub tabular-nums shrink-0">
                  {isMuted ? t.pages.audioMute : `${vol}%`}
                </span>
              </div>

              <input
                id={sliderId}
                type="range"
                min={0}
                max={100}
                step={1}
                aria-valuetext={`${vol}%`}
                value={vol}
                onChange={(e) => onUpdate({ [ch.volField]: Number(e.target.value), [ch.muteField]: false })}
                className="mochi-range-slider w-full"
              />

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => onUpdate({ [ch.muteField]: !settings[ch.muteField] })}
                  aria-pressed={settings[ch.muteField]}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                    settings[ch.muteField]
                      ? 'bg-rose-500/20 text-rose-200 border-rose-500/35'
                      : 'bg-[color:var(--player-hover)] mochi-hud-text-sub border-[color:var(--player-hud-border)] mochi-hud-hover-strong'
                  }`}
                >
                  {settings[ch.muteField] ? (
                    <VolumeX className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3 h-3" aria-hidden="true" />
                  )}
                  <span>{t.pages.audioMute}</span>
                </button>

                {audioBus && (
                  <button
                    type="button"
                    onClick={() => audioBus.playTestTone(ch.bus)}
                    className="mochi-hud-hover-strong px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[color:var(--player-hover)] mochi-hud-text border border-[color:var(--player-hud-border)] transition-colors"
                  >
                    {t.pages.audioTestChannel}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 3D Spatial Audio */}
      <div className="p-3.5 rounded-2xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] space-y-2">
        <div className="flex items-start gap-2.5">
          <Compass className="w-4 h-4 mochi-hud-accent-text mt-0.5 shrink-0" aria-hidden="true" />
          <div className="flex-1 min-w-0">
            <SettingsSwitchRow
              id={`${baseId}-spatial`}
              label={t.pages.audioSpatialLabel}
              checked={settings.spatialAudioEnabled}
              onChange={(checked) => onUpdate({ spatialAudioEnabled: checked })}
            />
            <p className="text-[11px] mochi-hud-text-sub ps-1">{t.pages.audioSpatialHint}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
