// Post-Processing Bloom, Color Grading, Fog Color, and Mood Presets for StudioEnvironmentPanel.

import React from 'react';
import { Sparkles, Palette } from 'lucide-react';
import type { EnvironmentState } from '../../engine/environment/environmentTypes';
import { ATMOSPHERE_MOOD_PRESETS } from '../../engine/environment/atmospherePresets';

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
  const bloomEnabled = environment.bloomEnabled === true;
  const bloomIntensity = environment.bloomIntensity ?? 0.45;
  const bloomThreshold = environment.bloomThreshold ?? 0.82;
  const saturation = environment.saturation ?? 1.0;
  const contrast = environment.contrast ?? 1.0;
  const tintColor = environment.tintColor ?? '#ffffff';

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
              max={1}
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
