// Searchable, categorized palette of placeable 3D primitive objects and gameplay
// components rendered with Mochi Studio's sculpted isometric/duotone icon set.

import React, { useMemo, useState } from 'react';
import { useOptionalI18n } from '../../i18n/context';
import { enStudio } from '../../i18n/locales/enStudio';
import { Plus, Search, X } from 'lucide-react';
import { StudioObjectType, OBJECT_TYPE_DEFAULTS } from '../../engine/studio/types';
import { objectTypeIcon } from './shell/objectIcons';
import { clearStudioDropPayload, setStudioDropPayload } from './studioDragDrop';

export interface StudioObjectPaletteProps {
  onAddObject: (type: StudioObjectType) => void;
}

type PaletteCategory = 'all' | 'geometry' | 'gameplay' | 'effects' | 'interactive';

interface PaletteItem {
  type: StudioObjectType;
  category: Exclude<PaletteCategory, 'all'>;
  desc: string;
}

const CATEGORIES: { id: PaletteCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'geometry', label: 'Parts' },
  { id: 'gameplay', label: 'Gameplay' },
  { id: 'effects', label: 'World & FX' },
  { id: 'interactive', label: 'Interactive' }
];

const PALETTE_ITEMS: PaletteItem[] = [
  { type: 'block', category: 'geometry', desc: 'Solid terrain block' },
  { type: 'sphere', category: 'geometry', desc: 'Round solid part' },
  { type: 'cylinder', category: 'geometry', desc: 'Upright pillar or tower' },
  { type: 'ramp', category: 'geometry', desc: 'Sloped walkway (rises +X)' },
  { type: 'platform', category: 'geometry', desc: 'Floating kinematic ledge' },
  { type: 'coin', category: 'gameplay', desc: 'Rotating score pickup' },
  { type: 'jump_pad', category: 'gameplay', desc: 'Vertical velocity booster' },
  { type: 'hazard', category: 'gameplay', desc: 'Lava respawn trigger' },
  { type: 'spawn', category: 'gameplay', desc: 'Initial player origin' },
  { type: 'agent', category: 'gameplay', desc: 'NPC walker driven by agent.moveTo' },
  { type: 'terrain', category: 'effects', desc: 'Sculptable voxel terrain' },
  { type: 'constraint', category: 'effects', desc: 'Joint between two parts' },
  { type: 'particle', category: 'effects', desc: 'Point particle emitter' },
  { type: 'tool', category: 'interactive', desc: 'Equippable player tool in StarterPack' },
  { type: 'seat', category: 'interactive', desc: 'Sit trigger on touch or E' },
  { type: 'vehicle_seat', category: 'interactive', desc: 'Drivable seat with throttle & steer' }
];

export const StudioObjectPalette: React.FC<StudioObjectPaletteProps> = ({ onAddObject }) => {
  const [query, setQuery] = useState('');
  const copy = useOptionalI18n()?.t.studio ?? enStudio;
  const [category, setCategory] = useState<PaletteCategory>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PALETTE_ITEMS.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      const label = OBJECT_TYPE_DEFAULTS[item.type].label.toLowerCase();
      return label.includes(q) || item.type.includes(q) || item.desc.toLowerCase().includes(q);
    });
  }, [query, category]);

  return (
    <div className="text-studio-text space-y-2.5 bg-studio-panel">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h3 className="font-semibold text-[var(--studio-text-sm)]">{copy.objectPalette}</h3>
        <span aria-live="polite" className="text-studio-muted text-[var(--studio-text-xs)] tabular-nums">
          {copy.componentCount.replace('{count}', String(filtered.length))}
        </span>
      </div>
      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-studio-bg/90 border border-studio-border/50 focus-within:border-studio-accent/60 transition-studio-transform duration-fast ease-studio-out">
        <Search className="w-3.5 h-3.5 text-studio-muted shrink-0" />
        <input
          data-testid="studio-palette-search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search parts & components..."
          className="w-full bg-transparent text-xs text-studio-text placeholder:text-studio-muted/70 focus:outline-none"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear palette search"
            onClick={() => setQuery('')}
            className="text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-1">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            aria-pressed={category === cat.id}
            type="button"
            data-testid={`studio-palette-cat-${cat.id}`}
            onClick={() => setCategory(cat.id)}
            className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold transition-studio-transform duration-fast ease-studio-out ${
              category === cat.id
                ? 'bg-studio-accent/20 text-studio-accent'
                : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/70'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="py-6 text-center text-xs text-studio-muted">
          No matching components
        </div>
      ) : (
        <div className="studio-parts-grid grid gap-1.5">
          {filtered.map((item) => {
            const config = OBJECT_TYPE_DEFAULTS[item.type];
            return (
              <button
                key={item.type}
                type="button"
                title={item.desc}
                draggable
                onDragStart={(event) => {
                  setStudioDropPayload(event.dataTransfer, {
                    kind: 'part',
                    objectType: item.type,
                    label: config.label
                  });
                }}
                onDragEnd={() => clearStudioDropPayload()}
                onClick={() => onAddObject(item.type)}
                className="group min-w-0 p-2 rounded-[var(--studio-radius-control)] bg-studio-card/55 hover:bg-studio-card border border-transparent hover:border-studio-accent/45 text-studio-text transition-studio-transform duration-fast ease-studio-out text-start flex items-center gap-2 cursor-grab active:cursor-grabbing"
              >
                <div className="w-7 h-7 rounded-md bg-studio-bg/85 flex items-center justify-center shrink-0 group-hover:scale-105 transition-studio-transform duration-fast ease-studio-out">
                  {objectTypeIcon(item.type, 'w-[18px] h-[18px]')}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-studio-text group-hover:text-studio-accent transition-studio-transform duration-fast ease-studio-out truncate">
                    {config.label}
                  </div>
                </div>
                <Plus className="w-3 h-3 text-studio-muted/60 group-hover:text-studio-accent shrink-0" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
