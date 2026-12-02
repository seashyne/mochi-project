// Pro Part Surface & Physics inspector section inside StudioPropertiesPanel:
// Shape hot-swap, 15 procedural surface materials, Reflectance, Friction, Elasticity, Locked, CanTouch.

import React from 'react';
import { Lock, Unlock } from 'lucide-react';
import type { StudioObject, StudioObjectType } from '@/engine/studio/types';

export interface StudioPartProInspectorProps {
  object: StudioObject;
  onUpdate: (id: string, updates: Partial<StudioObject>) => void;
  filter?: string;
}

const SHAPE_CHIPS: { type: StudioObjectType; label: string }[] = [
  { type: 'block', label: 'Block' },
  { type: 'sphere', label: 'Sphere' },
  { type: 'cylinder', label: 'Cylinder' },
  { type: 'ramp', label: 'Wedge' },
  { type: 'corner_wedge', label: 'Corner Wedge' },
  { type: 'truss', label: 'Truss Ladder' }
];
const SHAPE_SET = new Set<StudioObjectType>(SHAPE_CHIPS.map((s) => s.type));

const NON_PART_TYPES = new Set<StudioObjectType>([
  'terrain', 'constraint', 'particle', 'sound', 'light', 'folder', 'model',
  'proximity_prompt', 'billboard_gui', 'surface_gui', 'highlight',
  'module_script', 'script', 'local_script', 'remote_event', 'remote_function', 'bindable_event', 'agent'
]);

export const StudioPartProInspector: React.FC<StudioPartProInspectorProps> = ({
  object,
  onUpdate,
  filter = ''
}) => {
  if (NON_PART_TYPES.has(object.type)) return null;

  const needle = filter.trim().toLowerCase();
  const showRow = (label: string) => !needle || label.toLowerCase().includes(needle);
  const set = (updates: Partial<StudioObject>) => onUpdate(object.id, updates);

  const showShape = SHAPE_SET.has(object.type) && !object.csgMesh && showRow('shape geometry block sphere wedge truss');
  const showReflect = showRow('reflectance shine gloss');
  const showLock = showRow('locked lock cantouch touch');
  const showFriction = showRow('friction slide ice');
  const showElasticity = showRow('elasticity bounce restitution');

  if (!showShape && !showReflect && !showLock && !showFriction && !showElasticity) {
    return null;
  }

  return (
    <div data-testid="studio-part-pro-inspector" className="px-3 py-2 space-y-2.5 border-t border-studio-border/40">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-studio-muted">
        Part Geometry &amp; Surface Physics
      </div>

      {showShape && (
        <div className="space-y-1">
          <div className="text-xs text-studio-muted">Shape</div>
          <div className="grid grid-cols-3 gap-1">
            {SHAPE_CHIPS.map((chip) => {
              const active = object.type === chip.type;
              return (
                <button
                  key={chip.type}
                  type="button"
                  onClick={() => set({ type: chip.type })}
                  className={`px-2 py-1 rounded-[var(--studio-radius-control)] text-[11px] font-medium truncate transition-colors ${
                    active
                      ? 'bg-studio-accent/18 text-studio-accent font-semibold'
                      : 'bg-studio-card/70 text-studio-muted hover:text-studio-text hover:bg-studio-card'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {showReflect && (
        <div className="flex items-center gap-2">
          <span className="w-[38%] shrink-0 text-xs text-studio-muted">Reflectance</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={object.reflectance ?? 0}
            onChange={(e) => set({ reflectance: Number(e.target.value) })}
            className="flex-1 h-1 accent-studio-accent cursor-pointer"
          />
          <span className="w-9 text-end text-[11px] tabular-nums text-studio-text">
            {(object.reflectance ?? 0).toFixed(2)}
          </span>
        </div>
      )}

      {showFriction && (
        <div className="flex items-center gap-2">
          <span className="w-[38%] shrink-0 text-xs text-studio-muted">Friction</span>
          <input
            type="range"
            min={0}
            max={2}
            step={0.05}
            value={object.friction ?? 0.5}
            onChange={(e) => set({ friction: Number(e.target.value) })}
            className="flex-1 h-1 accent-studio-accent cursor-pointer"
          />
          <span className="w-9 text-end text-[11px] tabular-nums text-studio-text">
            {(object.friction ?? 0.5).toFixed(2)}
          </span>
        </div>
      )}

      {showElasticity && (
        <div className="flex items-center gap-2">
          <span className="w-[38%] shrink-0 text-xs text-studio-muted">Elasticity</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={object.elasticity ?? 0}
            onChange={(e) => set({ elasticity: Number(e.target.value) })}
            className="flex-1 h-1 accent-studio-accent cursor-pointer"
          />
          <span className="w-9 text-end text-[11px] tabular-nums text-studio-text">
            {(object.elasticity ?? 0).toFixed(2)}
          </span>
        </div>
      )}

      {showLock && (
        <div className="flex items-center gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => set({ locked: !object.locked })}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-[var(--studio-radius-control)] text-xs font-medium transition-colors ${
              object.locked
                ? 'bg-studio-warning/20 text-studio-warning font-semibold'
                : 'bg-studio-card/70 text-studio-muted hover:text-studio-text hover:bg-studio-card'
            }`}
          >
            {object.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            <span>{object.locked ? 'Locked' : 'Unlocked'}</span>
          </button>
          <button
            type="button"
            onClick={() => set({ canTouch: object.canTouch === false })}
            className={`flex-1 py-1.5 px-2 rounded-[var(--studio-radius-control)] text-xs font-medium transition-colors ${
              object.canTouch !== false
                ? 'bg-studio-accent/15 text-studio-accent font-semibold'
                : 'bg-studio-card/70 text-studio-muted hover:text-studio-text hover:bg-studio-card'
            }`}
          >
            CanTouch: {object.canTouch !== false ? 'On' : 'Off'}
          </button>
        </div>
      )}
    </div>
  );
};
