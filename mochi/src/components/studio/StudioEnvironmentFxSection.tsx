// Post-Processing Bloom, Color Grading, Fog Color, and Mood Presets for StudioEnvironmentPanel.

import React from 'react';
import { Sparkles, Palette, Moon } from 'lucide-react';
import type { EnvironmentState } from '../../engine/environment/environmentTypes';
import { ATMOSPHERE_MOOD_PRESETS } from '../../engine/environment/atmospherePresets';
import { moonPhaseLabel } from '../../engine/environment/celestialSky';

export interface StudioEnvironmentFxSectionProps {
  environment: EnvironmentState;
  onChange: (patch: Partial<EnvironmentState>) => void;
}

const Slider: React.FC<{
  label: string; value: number; min: number; max: number; step: number;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, onChange }) => (
  <label className="block space-y-1">
    <span className="flex items-center justify-between text-[10px] font-mono text-studio-muted">
      <span>{label}</span>
      <span className="text-studio-text">{value.toFixed(2)}</span>
    </span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full h-1.5 rounded-full appearance-none bg-studio-card accent-studio-accent cursor-pointer"
    />
  </label>
);

export const StudioEnvironmentFxSection: React.FC<StudioEnvironmentFxSectionProps> = ({
  environment,
  onChange
}) => {
  const bloomEnabled = environment.bloomEnabled !== false;
  const bloomIntensity = environment.bloomIntensity ?? 0.25;
  const bloomThreshold = environment.bloomThreshold ?? 1.15;
  const saturation = environment.saturation ?? 1.0;
  const contrast = environment.contrast ?? 1.0;
  const tintColor = environment.tintColor ?? '#ffffff';
  const celestialEnabled = environment.celestialEnabled !== false;
  const cloudCover = environment.cloudCover ?? 0.45;
  const cloudSpeed = environment.cloudSpeed ?? 1.0;
  const moonPhase = environment.moonPhase ?? 0.5;
  const sunSize = environment.sunSize ?? 1.0;
  const moonSize = environment.moonSize ?? 1.0;
  const starIntensity = environment.starIntensity ?? 1.0;
  const skyZenithColor = environment.skyZenithColor ?? '#2b6fd4';
  const skyHorizonColor = environment.skyHorizonColor ?? '#b9dcff';
  const cloudColor = environment.cloudColor ?? '#ffffff';

  return (
    <div className="space-y-3 pt-2 border-t border-studio-border">
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase text-studio-muted">
          <Palette className="w-3 h-3 text-studio-accent" />
          <span>Atmosphere Moods</span>
        </div>
        <div className="grid grid-cols-2 gap-1">
          {ATMOSPHERE_MOOD_PRESETS.map((mood) => (
            <button
              key={mood.id}
              type="button"
              onClick={() => onChange(mood.patch)}
              className="px-2 py-1 rounded-lg bg-studio-card border border-studio-border text-[9px] font-mono text-studio-text hover:border-studio-accent/60 truncate"
            >
              {mood.label}
            </button>
          ))}
        </div>
      </div>

      {environment.fogEnabled && (
        <label className="flex items-center justify-between gap-2 text-[10px] font-mono text-studio-muted">
          <span>Fog Color</span>
          <input
            type="color"
            value={environment.fogColor}
            onChange={(e) => onChange({ fogColor: e.target.value })}
            className="w-7 h-5 rounded border border-studio-border bg-studio-card cursor-pointer"
          />
        </label>
      )}

      <div className="space-y-2 pt-1 border-t border-studio-border">
        <label className="flex items-center justify-between text-[11px] font-mono text-studio-muted cursor-pointer">
          <span className="flex items-center gap-1.5">
            <Moon className="w-3 h-3 text-studio-accent" />
            <span>Sun, Moon &amp; Clouds</span>
          </span>
          <input
            type="checkbox"
            checked={celestialEnabled}
            onChange={(e) => onChange({ celestialEnabled: e.target.checked })}
            className="accent-studio-accent cursor-pointer"
          />
        </label>
        {celestialEnabled && (
          <div className="space-y-1.5">
            <Slider
              label="Cloud Cover"
              value={cloudCover}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) => onChange({ cloudCover: v })}
            />
            <Slider
              label="Cloud Wind Speed"
              value={cloudSpeed}
              min={0}
              max={3}
              step={0.1}
              onChange={(v) => onChange({ cloudSpeed: v })}
            />
            <Slider
              label={`Moon Phase (${moonPhaseLabel(moonPhase)})`}
              value={moonPhase}
              min={0}
              max={1}
              step={0.05}
              onChange={(v) => onChange({ moonPhase: v })}
            />
            <Slider
              label="Sun Size"
              value={sunSize}
              min={0.3}
              max={2.5}
              step={0.1}
              onChange={(v) => onChange({ sunSize: v })}
            />
            <Slider
              label="Moon Size"
              value={moonSize}
              min={0.3}
              max={2.5}
              step={0.1}
              onChange={(v) => onChange({ moonSize: v })}
            />
            <Slider
              label="Star Intensity"
              value={starIntensity}
              min={0}
              max={2}
              step={0.05}
              onChange={(v) => onChange({ starIntensity: v })}
            />
            <div className="grid grid-cols-3 gap-1.5 pt-1">
              <label className="flex flex-col gap-0.5 text-[9px] font-mono text-studio-muted">
                <span>Zenith</span>
                <input
                  type="color"
                  value={skyZenithColor}
                  onChange={(e) => onChange({ skyZenithColor: e.target.value })}
                  className="w-full h-5 rounded border border-studio-border bg-studio-card cursor-pointer"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[9px] font-mono text-studio-muted">
                <span>Horizon</span>
                <input
                  type="color"
                  value={skyHorizonColor}
                  onChange={(e) => onChange({ skyHorizonColor: e.target.value })}
                  className="w-full h-5 rounded border border-studio-border bg-studio-card cursor-pointer"
                />
              </label>
              <label className="flex flex-col gap-0.5 text-[9px] font-mono text-studio-muted">
                <span>Clouds</span>
                <input
                  type="color"
                  value={cloudColor}
                  onChange={(e) => onChange({ cloudColor: e.target.value })}
                  className="w-full h-5 rounded border border-studio-border bg-studio-card cursor-pointer"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      <div className="space-y-2 pt-1 border-t border-studio-border">
        <label className="flex items-center justify-between text-[11px] font-mono text-studio-muted cursor-pointer">
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-studio-accent" />
            <span>Bloom Glow FX</span>
          </span>
          <input
            type="checkbox"
            checked={bloomEnabled}
            onChange={(e) => onChange({ bloomEnabled: e.target.checked })}
            className="accent-studio-accent cursor-pointer"
          />
        </label>
        {bloomEnabled && (
          <div className="space-y-1.5">
            <Slider
              label="Bloom Intensity"
              value={bloomIntensity}
              min={0}
              max={2.5}
              step={0.05}
              onChange={(v) => onChange({ bloomIntensity: v })}
            />
            <Slider
              label="Bloom Threshold"
              value={bloomThreshold}
              min={0.1}
              max={2}
              step={0.02}
              onChange={(v) => onChange({ bloomThreshold: v })}
            />
          </div>
        )}
      </div>

      <div className="space-y-1.5 pt-1 border-t border-studio-border">
        <span className="text-[10px] font-mono font-bold uppercase text-studio-muted">Color Grading</span>
        <Slider
          label="Saturation"
          value={saturation}
          min={0}
          max={2}
          step={0.05}
          onChange={(v) => onChange({ saturation: v })}
        />
        <Slider
          label="Contrast"
          value={contrast}
          min={0.5}
          max={2}
          step={0.05}
          onChange={(v) => onChange({ contrast: v })}
        />
        <label className="flex items-center justify-between gap-2 text-[10px] font-mono text-studio-muted">
          <span>Tint Color</span>
          <input
            type="color"
            value={tintColor}
            onChange={(e) => onChange({ tintColor: e.target.value })}
            className="w-7 h-5 rounded border border-studio-border bg-studio-card cursor-pointer"
          />
        </label>
      </div>
    </div>
  );
};
