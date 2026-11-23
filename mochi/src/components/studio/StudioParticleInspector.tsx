// Advanced Particle FX Inspector with 1-click presets, gradient color, and blending.

import React from 'react';
import type { StudioObject } from '../../engine/studio/types';
import {
  DEFAULT_PARTICLE,
  normalizeParticle,
  type ParticleBlending,
  type ParticleDef,
  type ParticleShape
} from '../../engine/studio/advancedTypes';
import { PARTICLE_PRESETS } from '../../engine/studio/particlePresets';

export interface StudioParticleInspectorProps {
  obj: StudioObject;
  onUpdate: (id: string, updates: Partial<StudioObject>) => void;
}

const labelClass = 'text-[10px] font-mono text-studio-muted uppercase font-bold';
const inputClass =
  'w-full px-2 py-1 text-[11px] rounded-lg bg-studio-bg border border-studio-border text-studio-text focus:outline-none focus:border-studio-accent';

const NumberField: React.FC<{
  label: string; value: number; min: number; max: number; step: number;
  onChange: (value: number) => void;
}> = ({ label, value, min, max, step, onChange }) => (
  <label className="space-y-1 block">
    <span className={labelClass}>{label}</span>
    <input
      type="number"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(e) => onChange(Math.min(max, Math.max(min, Number(e.target.value) || 0)))}
      className={inputClass}
    />
  </label>
);

export const StudioParticleInspector: React.FC<StudioParticleInspectorProps> = ({ obj, onUpdate }) => {
  const def = normalizeParticle(obj.particle ?? DEFAULT_PARTICLE);
  const patch = (next: Partial<ParticleDef>) => onUpdate(obj.id, { particle: { ...def, ...next } });

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <span className={labelClass}>FX Presets</span>
        <div className="grid grid-cols-2 gap-1">
          {PARTICLE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onUpdate(obj.id, { particle: { ...preset.def }, color: preset.def.color })}
              className="px-2 py-1 rounded-lg bg-studio-card border border-studio-border text-[9px] font-mono text-studio-text hover:border-studio-accent/60 truncate"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Rate / sec" value={def.rate} min={0} max={400} step={1} onChange={(rate) => patch({ rate })} />
        <NumberField label="Lifetime (s)" value={def.lifetime} min={0.1} max={20} step={0.1} onChange={(lifetime) => patch({ lifetime })} />
        <NumberField label="Speed" value={def.speed} min={0} max={100} step={0.5} onChange={(speed) => patch({ speed })} />
        <NumberField label="Spread" value={def.spread} min={0} max={4} step={0.1} onChange={(spread) => patch({ spread })} />
        <NumberField label="Size" value={def.size} min={0.01} max={4} step={0.02} onChange={(size) => patch({ size })} />
        <NumberField label="Gravity" value={def.gravity} min={-100} max={100} step={0.5} onChange={(gravity) => patch({ gravity })} />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 block">
          <span className={labelClass}>Start Color</span>
          <input
            type="color"
            value={def.color}
            onChange={(e) => patch({ color: e.target.value })}
            className="w-full h-7 rounded-lg bg-studio-bg border border-studio-border cursor-pointer"
          />
        </label>
        <label className="space-y-1 block">
          <span className={labelClass}>Fade Color</span>
          <input
            type="color"
            value={def.endColor ?? def.color}
            onChange={(e) => patch({ endColor: e.target.value })}
            className="w-full h-7 rounded-lg bg-studio-bg border border-studio-border cursor-pointer"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 block">
          <span className={labelClass}>Shape</span>
          <select value={def.shape} onChange={(e) => patch({ shape: e.target.value as ParticleShape })} className={inputClass}>
            {(['spark', 'smoke', 'droplet'] as ParticleShape[]).map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label className="space-y-1 block">
          <span className={labelClass}>Blending</span>
          <select
            value={def.blending ?? 'additive'}
            onChange={(e) => patch({ blending: e.target.value as ParticleBlending })}
            className={inputClass}
          >
            <option value="additive">Additive Glow</option>
            <option value="normal">Soft Alpha</option>
          </select>
        </label>
      </div>

      <label className="space-y-1 block">
        <span className="flex justify-between text-[10px] font-mono text-studio-muted uppercase font-bold">
          <span>Opacity</span>
          <span className="text-studio-text">{(def.opacity ?? 0.9).toFixed(2)}</span>
        </span>
        <input
          type="range"
          min={0.1}
          max={1}
          step={0.05}
          value={def.opacity ?? 0.9}
          onChange={(e) => patch({ opacity: Number(e.target.value) })}
          className="w-full accent-studio-accent"
        />
      </label>

      <button
        type="button"
        onClick={() => patch({ enabled: !def.enabled })}
        className={`w-full py-1.5 rounded-lg border text-[10px] font-mono ${
          def.enabled
            ? 'bg-studio-success/20 border-studio-success/40 text-studio-success'
            : 'bg-studio-card border-studio-border text-studio-muted'
        }`}
      >
        {def.enabled ? 'Emitting Live' : 'Paused'}
      </button>
    </div>
  );
};
