// 3D Spatial Sound properties inspector with live WebAudio preview inside Studio.

import React from 'react';
import { Play, Volume2 } from 'lucide-react';
import { AudioBus, type AudioBusName } from '../../engine/runtime/audioBus';
import {
  DEFAULT_SOUND,
  STUDIO_SOUND_PRESETS,
  type SoundDef
} from '../../engine/studio/soundTypes';
import type { StudioObject } from '../../engine/studio/types';

let previewBus: AudioBus | null = null;

function getPreviewBus(): AudioBus {
  if (!previewBus) previewBus = new AudioBus();
  return previewBus;
}

export function previewStudioSound(def: SoundDef): void {
  const bus = getPreviewBus();
  if (def.audioUrl) {
    const played = bus.playSample(def.audioUrl, { volume: def.volume, bus: def.bus });
    if (!played) {
      void bus.loadSample(def.audioUrl).then((ok) => {
        if (ok) bus.playSample(def.audioUrl!, { volume: def.volume, bus: def.bus });
      });
    }
    return;
  }
  bus.play(def.soundId, { volume: def.volume, bus: def.bus });
}

const labelClass = 'text-[10px] font-mono text-studio-muted uppercase font-bold';
const inputClass =
  'w-full px-2 py-1 text-[11px] rounded-lg bg-studio-bg border border-studio-border text-studio-text focus:outline-none focus:border-studio-accent';

export const StudioSoundInspector: React.FC<{
  obj: StudioObject;
  onUpdate: (id: string, updates: Partial<StudioObject>) => void;
}> = ({ obj, onUpdate }) => {
  const def: SoundDef = { ...DEFAULT_SOUND, ...(obj.sound ?? {}) };
  const patch = (next: Partial<SoundDef>) => onUpdate(obj.id, { sound: { ...def, ...next } });

  return (
    <div className="space-y-3" data-testid="studio-sound-inspector">
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 block">
          <span className={labelClass}>SFX Preset</span>
          <select value={def.soundId} onChange={(e) => patch({ soundId: e.target.value })} className={inputClass}>
            {STUDIO_SOUND_PRESETS.map((id) => (
              <option key={id} value={id}>{id}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1 block">
          <span className={labelClass}>Audio Bus</span>
          <select value={def.bus} onChange={(e) => patch({ bus: e.target.value as AudioBusName })} className={inputClass}>
            {(['sfx', 'ambient', 'music', 'ui'] as AudioBusName[]).map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </select>
        </label>
      </div>

      <label className="space-y-1 block">
        <span className={labelClass}>Custom Audio URL (optional)</span>
        <input
          value={def.audioUrl ?? ''}
          onChange={(e) => patch({ audioUrl: e.target.value || undefined })}
          placeholder="https://... or access key"
          className={inputClass}
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 block">
          <span className={labelClass}>Volume ({Math.round(def.volume * 100)}%)</span>
          <input
            type="range" min="0" max="1" step="0.05" value={def.volume}
            onChange={(e) => patch({ volume: Number(e.target.value) })}
            className="w-full accent-studio-accent"
          />
        </label>
        <label className="space-y-1 block">
          <span className={labelClass}>Max Distance (m)</span>
          <input
            type="number" min="2" max="200" step="2" value={def.maxDistance}
            onChange={(e) => patch({ maxDistance: Math.max(2, Math.min(200, Number(e.target.value) || 36)) })}
            className={inputClass}
          />
        </label>
      </div>

      {def.looped && (
        <label className="space-y-1 block">
          <span className={labelClass}>Loop Interval (sec)</span>
          <input
            type="number" min="0.25" max="60" step="0.25" value={def.loopIntervalSec}
            onChange={(e) => patch({ loopIntervalSec: Math.max(0.25, Math.min(60, Number(e.target.value) || 3)) })}
            className={inputClass}
          />
        </label>
      )}

      <div className="grid grid-cols-3 gap-1.5">
        {([
          ['spatial', 'Spatial 3D'],
          ['playOnStart', 'Autoplay'],
          ['looped', 'Looped']
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => patch({ [key]: !def[key] })}
            className={`py-1 rounded-lg border text-[10px] font-mono transition-studio-transform duration-fast ease-studio-out ${
              def[key]
                ? 'bg-studio-accent/20 border-studio-accent/50 text-studio-text font-bold'
                : 'bg-studio-card border-studio-border text-studio-muted'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <button
        type="button"
        data-testid="preview-sound-btn"
        onClick={() => previewStudioSound(def)}
        className="w-full py-1.5 rounded-lg bg-studio-accent text-studio-on-accent text-[11px] font-bold flex items-center justify-center gap-1.5 hover:bg-studio-accent/90 transition-studio-transform duration-fast ease-studio-out"
      >
        <Play className="w-3.5 h-3.5" />
        <Volume2 className="w-3.5 h-3.5" />
        <span>Preview Sound</span>
      </button>
    </div>
  );
};
