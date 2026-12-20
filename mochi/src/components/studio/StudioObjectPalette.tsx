// Searchable, categorized palette of placeable 3D primitive objects and gameplay
// components rendered with Mochi Studio's sculpted isometric/duotone icon set.

import React, { useMemo, useState } from 'react';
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
    <div className="p-2.5 rounded-xl bg-studio-panel border border-studio-border/50 text-studio-text space-y-2.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-studio-text tracking-tight">
          3D Object Palette
        </span>
        <span className="text-[11px] text-studio-muted tabular-nums">
          {filtered.length === PALETTE_ITEMS.length
            ? `${PALETTE_ITEMS.length} Components`
            : `${filtered.length} / ${PALETTE_ITEMS.length}`}
        </span>
      </div>

      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--studio-radius-control)] bg-studio-bg/80 border border-studio-border/45 focus-within:border-studio-accent/60 transition-studio-transform duration-fast ease-studio-out">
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
            type="button"
            data-testid={`studio-palette-cat-${cat.id}`}
            onClick={() => setCategory(cat.id)}
            className={`px-2 py-1 rounded-md text-[11px] font-medium transition-studio-transform duration-fast ease-studio-out ${
              category === cat.id
                ? 'bg-studio-accent/18 text-studio-accent font-semibold'
                : 'text-studio-muted hover:text-studio-text hover:bg-studio-card/60'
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
        <div className="studio-kit-grid">
          {filtered.map((item) => {
            const config = OBJECT_TYPE_DEFAULTS[item.type];
            return (
              <button
                key={item.type}
                type="button"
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
                className="group p-2 rounded-xl bg-studio-card/70 hover:bg-studio-card border border-studio-border/40 hover:border-studio-accent/45 text-studio-text transition-studio-transform duration-fast ease-studio-out text-start flex flex-col justify-between gap-2 cursor-grab active:cursor-grabbing"
              >
                <div className="flex items-center justify-between">
                  <div className="w-8 h-8 rounded-lg bg-studio-bg/80 border border-studio-border/45 group-hover:border-studio-accent/40 flex items-center justify-center group-hover:scale-105 transition-studio-transform duration-fast ease-studio-out">
                    {objectTypeIcon(item.type, 'w-5 h-5')}
                  </div>
                  <Plus className="w-3.5 h-3.5 text-studio-muted group-hover:text-studio-accent transition-studio-transform duration-fast ease-studio-out" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-studio-text group-hover:text-studio-accent transition-studio-transform duration-fast ease-studio-out truncate">
                    {config.label}
                  </div>
                  <div className="text-[11px] text-studio-muted truncate">{item.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
