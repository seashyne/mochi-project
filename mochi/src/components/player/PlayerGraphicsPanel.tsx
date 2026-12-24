// Graphics settings tab panel for the center in-game Escape/Settings modal.
// Provides Auto/Manual mode, 10-step quality meter, live switches (Shadows, Bloom, FPS Stats), and FOV slider.

import React from 'react';
import { Minus, Plus, Monitor } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import {
  GameSettingsValues,
  resolveEffectiveQuality
} from '../../store/useGameSettingsStore';
import { computeRenderProfile } from './applyGameSettings';

const QUALITY_STEPS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export interface SettingsSwitchRowProps {
  id: string;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export const SettingsSwitchRow: React.FC<SettingsSwitchRowProps> = ({
  id,
  label,
  hint,
  checked,
  onChange
}) => (
  <label
    htmlFor={id}
    className="flex items-center justify-between gap-4 px-4 py-3 rounded-xl bg-[color:var(--player-hover)] mochi-hud-hover-strong border border-[color:var(--player-hud-border)] cursor-pointer transition-colors"
  >
    <div className="min-w-0">
      <div className="text-[13.5px] font-semibold mochi-hud-text">{label}</div>
      {hint && <div className="text-xs mochi-hud-text-sub">{hint}</div>}
    </div>
    <input
      id={id}
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="mochi-switch-input shrink-0"
      {...({ switch: '' } as Record<string, string>)}
    />
  </label>
);

export interface GraphicsSettingsPanelProps {
  settings: GameSettingsValues;
  onUpdate: (patch: Partial<GameSettingsValues>) => void;
  onSetQualityLevel: (level: number) => void;
}

export const GraphicsSettingsPanel: React.FC<GraphicsSettingsPanelProps> = ({
  settings,
  onUpdate,
  onSetQualityLevel
}) => {
  const { t } = useI18n();
  const effectiveLevel = resolveEffectiveQuality(settings);
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const profile = computeRenderProfile(settings, dpr);

  const tierLabel =
    effectiveLevel <= 3
      ? t.pages.graphicsTierLow
      : effectiveLevel <= 6
        ? t.pages.graphicsTierMedium
        : effectiveLevel <= 8
          ? t.pages.graphicsTierHigh
          : t.pages.graphicsTierUltra;

  return (
    <div className="space-y-4">
      {/* Graphics Mode: Auto vs Manual */}
      <div className="p-3.5 rounded-2xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold mochi-hud-text">
            <Monitor className="w-4 h-4 mochi-hud-accent-text" aria-hidden="true" />
            <span>{t.pages.graphicsMode}</span>
          </div>
          <div className="inline-flex rounded-xl bg-[color:var(--mochi-bg)] p-1 border border-[color:var(--player-hud-border)]">
            <button
              type="button"
              onClick={() => onUpdate({ graphicsMode: 'auto' })}
              aria-pressed={settings.graphicsMode === 'auto'}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                settings.graphicsMode === 'auto'
                  ? 'mochi-hud-accent-btn'
                  : 'mochi-hud-text-sub hover:text-[color:var(--player-hud-text)]'
              }`}
            >
              {t.pages.graphicsAuto}
            </button>
            <button
              type="button"
              onClick={() => onUpdate({ graphicsMode: 'manual' })}
              aria-pressed={settings.graphicsMode === 'manual'}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                settings.graphicsMode === 'manual'
                  ? 'mochi-hud-accent-btn'
                  : 'mochi-hud-text-sub hover:text-[color:var(--player-hud-text)]'
              }`}
            >
              {t.pages.graphicsManual}
            </button>
          </div>
        </div>

        {/* 10-Step Interactive Graphics Quality Meter */}
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-xs">
            <span className="mochi-hud-text-sub font-semibold">{t.pages.graphicsQuality}</span>
            <span className="inline-flex items-center gap-2 font-mono">
              <span className="px-2 py-0.5 rounded-md bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] mochi-hud-accent-text font-bold">
                {tierLabel} · {effectiveLevel}/10
              </span>
              <span className="text-[11px] mochi-hud-text-sub tabular-nums">
                {profile.pixelRatio.toFixed(2)}x DPR
              </span>
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onSetQualityLevel(effectiveLevel - 1)}
              disabled={effectiveLevel <= 1}
              aria-label="Decrease graphics quality"
              className="mochi-hud-btn px-2.5 rounded-lg bg-[color:var(--player-hover)] mochi-hud-hover-strong disabled:opacity-35 mochi-hud-text"
            >
              <Minus className="w-4 h-4" aria-hidden="true" />
            </button>

            <div className="flex-1 grid grid-cols-10 gap-1.5" role="group" aria-label={t.pages.graphicsQuality}>
              {QUALITY_STEPS.map((step) => {
                const active = step <= effectiveLevel;
                return (
                  <button
                    key={step}
                    type="button"
                    onClick={() => onSetQualityLevel(step)}
                    aria-label={`${t.pages.graphicsQuality} ${step}`}
                    aria-pressed={step === effectiveLevel}
                    className={`h-9 rounded-lg border transition-mochi-ui ${
                      active
                        ? 'mochi-hud-accent-btn border-[color:var(--player-accent)] shadow-sm'
                        : 'bg-[color:var(--player-hover)] border-[color:var(--player-hud-border)] mochi-hud-hover-strong'
                    }`}
                  />
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onSetQualityLevel(effectiveLevel + 1)}
              disabled={effectiveLevel >= 10}
              aria-label="Increase graphics quality"
              className="mochi-hud-btn px-2.5 rounded-lg bg-[color:var(--player-hover)] mochi-hud-hover-strong disabled:opacity-35 mochi-hud-text"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Real-time Feature Toggles, Bloom Intensity, FPS Cap & FOV */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <SettingsSwitchRow
          id="mochi-opt-shadows"
          label={t.pages.graphicsShadows}
          checked={settings.shadowsEnabled}
          onChange={(shadowsEnabled) => onUpdate({ shadowsEnabled })}
        />
        <SettingsSwitchRow
          id="mochi-opt-bloom"
          label={t.pages.graphicsBloom}
          checked={settings.bloomEnabled}
          onChange={(bloomEnabled) => onUpdate({ bloomEnabled })}
        />
        <SettingsSwitchRow
          id="mochi-opt-perf"
          label={t.pages.graphicsPerfStats}
          checked={settings.showPerfStats}
          onChange={(showPerfStats) => onUpdate({ showPerfStats })}
        />
        <div className="px-3.5 py-2.5 rounded-xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="mochi-opt-bloom-int" className="font-semibold mochi-hud-text">
              {t.pages.gfxBloomIntensity}
            </label>
            <span className="font-mono font-bold mochi-hud-accent-text tabular-nums">
              {settings.bloomIntensity.toFixed(1)}x
            </span>
          </div>
          <input
            id="mochi-opt-bloom-int"
            type="range"
            min={0.2}
            max={1.6}
            step={0.1}
            disabled={!settings.bloomEnabled}
            value={settings.bloomIntensity}
            onChange={(e) => onUpdate({ bloomIntensity: Number(e.target.value) })}
            className="mochi-range-slider w-full disabled:opacity-40"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="px-3.5 py-2.5 rounded-xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] space-y-2">
          <span className="block text-xs font-semibold mochi-hud-text">{t.pages.gfxTargetFps}</span>
          <div className="grid grid-cols-4 gap-1.5">
            {[0, 30, 60, 120].map((fps) => (
              <button
                key={fps}
                type="button"
                onClick={() => onUpdate({ targetFps: fps })}
                aria-pressed={settings.targetFps === fps}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                  settings.targetFps === fps
                    ? 'mochi-hud-accent-btn'
                    : 'bg-[color:var(--player-hover)] mochi-hud-text-sub mochi-hud-hover-strong'
                }`}
              >
                {fps === 0 ? t.pages.gfxFpsAuto : `${fps}`}
              </button>
            ))}
          </div>
          <p className="text-[11px] leading-snug mochi-hud-text-sub">{t.pages.gfxFpsLimitHint}</p>
        </div>

        <div className="px-3.5 py-2.5 rounded-xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="mochi-opt-fov" className="font-semibold mochi-hud-text">
              {t.pages.graphicsFov}
            </label>
            <span className="font-mono font-bold mochi-hud-accent-text tabular-nums">{settings.fov}&deg;</span>
          </div>
          <input
            id="mochi-opt-fov"
            type="range"
            min={50}
            max={95}
            step={1}
            value={settings.fov}
            onChange={(e) => onUpdate({ fov: Number(e.target.value) })}
            className="mochi-range-slider w-full"
          />
        </div>
      </div>
    </div>
  );
};
