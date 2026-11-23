// 3D Dynamic Light Inspector (PointLight / SpotLight, flicker FX, presets).

import React from 'react';
import type { StudioObject } from '../../engine/studio/types';
import {
  DEFAULT_LIGHT,
  LIGHT_PRESETS,
  normalizeLight,
  type LightDef,
  type LightFlickerMode,
  type LightKind
} from '../../engine/studio/lightTypes';

export interface StudioLightInspectorProps {
  obj: StudioObject;
  onUpdate: (id: string, updates: Partial<StudioObject>) => void;
}

const labelClass = 'text-[10px] font-mono text-studio-muted uppercase font-bold';
const inputClass =
  'w-full px-2 py-1 text-[11px] rounded-lg bg-studio-bg border border-studio-border text-studio-text focus:outline-none focus:border-studio-accent';

export const StudioLightInspector: React.FC<StudioLightInspectorProps> = ({ obj, onUpdate }) => {
  const def = normalizeLight(obj.light ?? DEFAULT_LIGHT);
  const patch = (next: Partial<LightDef>) => {
    const merged = { ...def, ...next };
    onUpdate(obj.id, { light: merged, color: merged.color });
  };

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <span className={labelClass}>Light Presets</span>
        <div className="grid grid-cols-2 gap-1">
          {LIGHT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onUpdate(obj.id, { light: { ...preset.def }, color: preset.def.color })}
              className="px-2 py-1 rounded-lg bg-studio-card border border-studio-border text-[9px] font-mono text-studio-text hover:border-studio-accent/60 truncate"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 block">
          <span className={labelClass}>Kind</span>
          <select
            value={def.kind}
            onChange={(e) => patch({ kind: e.target.value as LightKind })}
            className={inputClass}
          >
            <option value="point">PointLight</option>
            <option value="spot">SpotLight</option>
          </select>
        </label>
        <label className="space-y-1 block">
          <span className={labelClass}>Flicker FX</span>
          <select
            value={def.flicker}
            onChange={(e) => patch({ flicker: e.target.value as LightFlickerMode })}
            className={inputClass}
          >
            <option value="none">Steady</option>
            <option value="candle">Candle / Torch</option>
            <option value="pulse">Neon Pulse</option>
            <option value="strobe">Alarm Strobe</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 block">
          <span className={labelClass}>Color</span>
          <input
            type="color"
            value={def.color}
            onChange={(e) => patch({ color: e.target.value })}
            className="w-full h-7 rounded-lg bg-studio-bg border border-studio-border cursor-pointer"
          />
        </label>
        <label className="space-y-1 block">
          <span className={labelClass}>Intensity ({def.intensity})</span>
          <input
            type="range"
            min={0}
            max={80}
            step={1}
            value={def.intensity}
            onChange={(e) => patch({ intensity: Number(e.target.value) })}
            className="w-full accent-studio-accent"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 block">
          <span className={labelClass}>Range ({def.range}m)</span>
          <input
            type="range"
            min={2}
            max={100}
            step={1}
            value={def.range}
            onChange={(e) => patch({ range: Number(e.target.value) })}
            className="w-full accent-studio-accent"
          />
        </label>
        <label className="space-y-1 block">
          <span className={labelClass}>Decay ({def.decay.toFixed(1)})</span>
          <input
            type="range"
            min={0}
            max={3}
            step={0.1}
            value={def.decay}
            onChange={(e) => patch({ decay: Number(e.target.value) })}
            className="w-full accent-studio-accent"
          />
        </label>
      </div>

      {def.kind === 'spot' && (
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 block">
            <span className={labelClass}>Cone ({Math.round((def.angle * 180) / Math.PI)} deg)</span>
            <input
              type="range"
              min={0.15}
              max={1.4}
              step={0.05}
              value={def.angle}
              onChange={(e) => patch({ angle: Number(e.target.value) })}
              className="w-full accent-studio-accent"
            />
          </label>
          <label className="space-y-1 block">
            <span className={labelClass}>Softness ({def.penumbra.toFixed(2)})</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={def.penumbra}
              onChange={(e) => patch({ penumbra: Number(e.target.value) })}
              className="w-full accent-studio-accent"
            />
          </label>
        </div>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => patch({ enabled: !def.enabled })}
          className={`flex-1 py-1.5 rounded-lg border text-[10px] font-mono ${
            def.enabled
              ? 'bg-studio-success/20 border-studio-success/40 text-studio-success'
              : 'bg-studio-card border-studio-border text-studio-muted'
          }`}
        >
          {def.enabled ? 'Light ON' : 'Light OFF'}
        </button>
        <button
          type="button"
          onClick={() => patch({ castShadow: !def.castShadow })}
          className={`flex-1 py-1.5 rounded-lg border text-[10px] font-mono ${
            def.castShadow
              ? 'bg-studio-accent/20 border-studio-accent/40 text-studio-text'
              : 'bg-studio-card border-studio-border text-studio-muted'
          }`}
        >
          {def.castShadow ? 'Shadows ON' : 'Shadows OFF'}
        </button>
      </div>
    </div>
  );
};
