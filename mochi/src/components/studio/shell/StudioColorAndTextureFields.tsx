// Pro BrickColor palette popover and interactive CC0 PBR texture selector.

import React, { useMemo, useState } from 'react';
import { FolderOpen, X } from 'lucide-react';
import { MATERIAL_PRESETS } from '@/engine/materials/materialPresets';
import type { StudioObject } from '@/engine/studio/types';

export interface BrickColorEntry {
  name: string;
  hex: string;
}

export const BRICK_COLOR_PALETTE: BrickColorEntry[] = [
  { name: 'Institutional White', hex: '#f8fafc' },
  { name: 'Pearl Grey', hex: '#e2e8f0' },
  { name: 'Light Stone Grey', hex: '#cbd5e1' },
  { name: 'Medium Stone Grey', hex: '#94a3b8' },
  { name: 'Dark Stone Grey', hex: '#64748b' },
  { name: 'Slate Charcoal', hex: '#475569' },
  { name: 'Obsidian', hex: '#334155' },
  { name: 'Dark Iron', hex: '#1e293b' },
  { name: 'Really Black', hex: '#111827' },

  { name: 'Really Red', hex: '#dc2626' },
  { name: 'Bright Red', hex: '#ef4444' },
  { name: 'Coral', hex: '#fb7185' },
  { name: 'Neon Orange', hex: '#f97316' },
  { name: 'Deep Orange', hex: '#ea580c' },
  { name: 'Amber Gold', hex: '#f59e0b' },
  { name: 'Bright Yellow', hex: '#fbbf24' },
  { name: 'Cool Yellow', hex: '#fde047' },
  { name: 'Lime Green', hex: '#84cc16' },

  { name: 'Bright Green', hex: '#22c55e' },
  { name: 'Shamrock', hex: '#10b981' },
  { name: 'Forest Green', hex: '#15803d' },
  { name: 'Mint', hex: '#2dd4bf' },
  { name: 'Cyan', hex: '#06b6d4' },
  { name: 'Sky Blue', hex: '#38bdf8' },
  { name: 'Electric Blue', hex: '#00a2ff' },
  { name: 'Bright Blue', hex: '#2563eb' },
  { name: 'Navy Blue', hex: '#1e40af' },

  { name: 'Indigo', hex: '#6366f1' },
  { name: 'Royal Purple', hex: '#8b5cf6' },
  { name: 'Alder Violet', hex: '#a855f7' },
  { name: 'Magenta', hex: '#d946ef' },
  { name: 'Hot Pink', hex: '#ec4899' },
  { name: 'Nougat', hex: '#d6a27a' },
  { name: 'Burlap Tan', hex: '#b4835b' },
  { name: 'Reddish Brown', hex: '#7c3f23' },
  { name: 'Pine Cone', hex: '#57301c' }
];

export const StudioBrickColorPopover: React.FC<{
  value: string;
  onChange: (hex: string) => void;
}> = ({ value, onChange }) => {
  const [hexDraft, setHexDraft] = useState(value);
  const currentName = useMemo(
    () => BRICK_COLOR_PALETTE.find((c) => c.hex.toLowerCase() === value.toLowerCase())?.name ?? 'Custom Hex',
    [value]
  );

  return (
    <div className="mt-1.5 p-2 rounded-[var(--studio-radius-control)] bg-studio-bg border border-studio-border space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-3.5 h-3.5 rounded-sm border border-studio-border shrink-0"
            style={{ backgroundColor: value }}
          />
          <span className="text-[11px] font-medium text-studio-text truncate">{currentName}</span>
        </div>
        <input
          type="text"
          aria-label="Hex colour code"
          value={hexDraft}
          onChange={(e) => {
            const raw = e.target.value;
            setHexDraft(raw);
            if (/^#[0-9a-fA-F]{6}$/.test(raw.trim())) {
              onChange(raw.trim().toLowerCase());
            }
          }}
          onBlur={() => setHexDraft(value)}
          className="w-20 px-1.5 py-0.5 rounded bg-studio-card border border-studio-border text-[11px] font-mono uppercase text-studio-text focus:outline-none focus:border-studio-accent"
        />
      </div>

      <div className="grid grid-cols-9 gap-1">
        {BRICK_COLOR_PALETTE.map((entry) => {
          const active = value.toLowerCase() === entry.hex.toLowerCase();
          return (
            <button
              key={entry.hex}
              type="button"
              title={`${entry.name} (${entry.hex})`}
              onClick={() => {
                setHexDraft(entry.hex);
                onChange(entry.hex);
              }}
              className={`w-full aspect-square rounded-[3px] border transition-transform ${
                active
                  ? 'scale-110 border-studio-text ring-1 ring-studio-accent z-10'
                  : 'border-studio-border/60 hover:scale-110 hover:border-studio-text'
              }`}
              style={{ backgroundColor: entry.hex }}
            />
          );
        })}
      </div>
    </div>
  );
};

export const StudioTexturePickerField: React.FC<{
  object: StudioObject;
  onUpdate: (updates: Partial<StudioObject>) => void;
  onOpenLibrary?: () => void;
}> = ({ object, onUpdate, onOpenLibrary }) => {
  const grouped = useMemo(() => {
    const map = new Map<string, typeof MATERIAL_PRESETS>();
    for (const p of MATERIAL_PRESETS) {
      const list = map.get(p.category) ?? [];
      list.push(p);
      map.set(p.category, list);
    }
    return [...map.entries()];
  }, []);

  const hasUploaded = Boolean(object.textureAccessId || object.textureUrl);
  const clearCustomMaps = {
    textureAccessId: null,
    textureUrl: null,
    normalTextureAccessId: null,
    normalTextureUrl: null,
    roughnessTextureAccessId: null,
    roughnessTextureUrl: null,
    metalnessTextureAccessId: null,
    metalnessTextureUrl: null,
    aoTextureAccessId: null,
    aoTextureUrl: null
  };

  return (
    <div className="flex items-center gap-1">
      <select
        aria-label="Part PBR Texture"
        value={object.materialTexture ?? ''}
        onChange={(e) => {
          const val = e.target.value;
          onUpdate({
            materialTexture: val || null,
            ...(val ? clearCustomMaps : {})
          });
        }}
        className="studio-control flex-1 min-w-0 bg-studio-bg border border-studio-border text-xs text-studio-text focus:outline-none focus:border-studio-accent"
      >
        <option value="">{hasUploaded ? 'Uploaded texture' : 'None'}</option>
        {grouped.map(([category, items]) => (
          <optgroup key={category} label={category.toUpperCase()}>
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      {(object.materialTexture || hasUploaded) && (
        <button
          type="button"
          title="Clear texture"
          onClick={() => onUpdate({ materialTexture: null, ...clearCustomMaps })}
          className="p-1 rounded bg-studio-card hover:bg-studio-danger/20 text-studio-muted hover:text-studio-danger border border-studio-border shrink-0"
        >
          <X className="w-3 h-3" />
        </button>
      )}
      {onOpenLibrary && (
        <button
          type="button"
          title="Open Material & Texture Library"
          onClick={onOpenLibrary}
          className="p-1 rounded bg-studio-card hover:bg-studio-accent/20 text-studio-muted hover:text-studio-accent border border-studio-border shrink-0"
        >
          <FolderOpen className="w-3 h-3" />
        </button>
      )}
    </div>
  );
};
