// Quick status toggles (Visible, CanCollide, Anchored, Locked) and one-sided/preset
// Size controls for Studio Part Properties.

import React from 'react';
import { Eye, EyeOff, Lock, Unlock, Shield, ShieldOff, Anchor } from 'lucide-react';
import { computeOneSidedResize } from '@/engine/studio/faceResizeHandles';
import { getObjectLocalUnitBounds, type SizeAnchorMode } from '@/engine/studio/faceResizeMath';
import type { StudioObject } from '@/engine/studio/types';
import type { SharedFieldKey } from '@/engine/studio/sharedPropertyFields';
import { StudioMixedBadge } from './StudioMixedBadge';
import { useStudioMixedCopy } from './useStudioMixedCopy';

export const StudioPartQuickBar: React.FC<{
  object: StudioObject;
  onUpdate: (id: string, updates: Partial<StudioObject>) => void;
  /** Shared fields the current multi-selection disagrees on. */
  mixedKeys?: ReadonlySet<SharedFieldKey>;
}> = ({ object, onUpdate, mixedKeys }) => {
  const set = (updates: Partial<StudioObject>) => onUpdate(object.id, updates);
  const mixedCopy = useStudioMixedCopy();
  const isVisible = object.visible !== false;
  const canCollide = object.canCollide !== false;
  const isAnchored = object.anchored !== false;
  const isLocked = Boolean(object.locked);
  const mixed = (field: SharedFieldKey) => mixedKeys?.has(field) ?? false;

  return (
    <div className="px-2.5 pt-2 grid grid-cols-2 gap-1" data-testid="studio-part-quick-bar">
      <button
        type="button"
        onClick={() => set({ visible: !isVisible })}
        className={`flex items-center justify-center gap-1 px-2 py-1 rounded-[var(--studio-radius-control)] border text-[11px] font-medium transition-studio-transform duration-fast ease-studio-out ${
          isVisible
            ? 'bg-studio-card/70 border-studio-border text-studio-text hover:border-studio-accent/60'
            : 'bg-studio-warning/15 border-studio-warning/40 text-studio-warning font-semibold'
        }`}
      >
        {isVisible ? <Eye className="w-3 h-3 text-studio-success" /> : <EyeOff className="w-3 h-3" />}
        <span>{isVisible ? 'Visible' : 'Hidden'}</span>
        {mixed('visible') && (
          <StudioMixedBadge label={mixedCopy.label} title={mixedCopy.title} compact />
        )}

      </button>

      <button
        type="button"
        onClick={() => set({ canCollide: !canCollide })}
        className={`flex items-center justify-center gap-1 px-2 py-1 rounded-[var(--studio-radius-control)] border text-[11px] font-medium transition-studio-transform duration-fast ease-studio-out ${
          canCollide
            ? 'bg-studio-accent/12 border-studio-accent/40 text-studio-accent font-semibold'
            : 'bg-studio-card/70 border-studio-border text-studio-muted hover:text-studio-text'
        }`}
      >
        {canCollide ? <Shield className="w-3 h-3" /> : <ShieldOff className="w-3 h-3" />}
        <span>{canCollide ? 'Collide: On' : 'Pass-Through'}</span>
        {mixed('canCollide') && (
          <StudioMixedBadge label={mixedCopy.label} title={mixedCopy.title} compact />
        )}

      </button>

      <button
        type="button"
        onClick={() => set({ anchored: !isAnchored })}
        className={`flex items-center justify-center gap-1 px-2 py-1 rounded-[var(--studio-radius-control)] border text-[11px] font-medium transition-studio-transform duration-fast ease-studio-out ${
          isAnchored
            ? 'bg-studio-info/12 border-studio-info/40 text-studio-info font-semibold'
            : 'bg-studio-card/70 border-studio-border text-studio-muted hover:text-studio-text'
        }`}
      >
        <Anchor className="w-3 h-3" />
        <span>{isAnchored ? 'Anchored' : 'Unanchored'}</span>
        {mixed('anchored') && (
          <StudioMixedBadge label={mixedCopy.label} title={mixedCopy.title} compact />
        )}

      </button>

      <button
        type="button"
        onClick={() => set({ locked: !isLocked })}
        className={`flex items-center justify-center gap-1 px-2 py-1 rounded-[var(--studio-radius-control)] border text-[11px] font-medium transition-studio-transform duration-fast ease-studio-out ${
          isLocked
            ? 'bg-studio-warning/15 border-studio-warning/40 text-studio-warning font-semibold'
            : 'bg-studio-card/70 border-studio-border text-studio-muted hover:text-studio-text'
        }`}
      >
        {isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
        <span>{isLocked ? 'Locked' : 'Unlocked'}</span>
        {mixed('locked') && (
          <StudioMixedBadge label={mixedCopy.label} title={mixedCopy.title} compact />
        )}

      </button>
    </div>
  );
};

const ANCHOR_MODES: { value: SizeAnchorMode; label: string; title: string }[] = [
  { value: 'pos', label: '+Face', title: 'Anchor - face, extend + face' },
  { value: 'center', label: 'Center', title: 'Scale symmetrically from center' },
  { value: 'neg', label: '-Face', title: 'Anchor + face, extend - face' }
];

export const StudioSizeQuickTools: React.FC<{
  object: StudioObject;
  onUpdate: (updates: Partial<StudioObject>) => void;
  anchorMode?: SizeAnchorMode;
  onAnchorModeChange?: (mode: SizeAnchorMode) => void;
}> = ({ object, onUpdate, anchorMode = 'pos', onAnchorModeChange }) => {
  const bounds = getObjectLocalUnitBounds(object.type);
  const extendFace = (axis: 'x' | 'y' | 'z', sign: 1 | -1, delta: number) => {
    const next = computeOneSidedResize({
      startPos: object.position,
      startScale: object.scale,
      rotation: object.rotation,
      axis,
      sign,
      delta,
      bounds
    });
    onUpdate({ position: next.position, scale: next.scale });
  };

  return (
    <div className="pt-1 flex items-center justify-between gap-1 flex-wrap">
      {onAnchorModeChange && (
        <div className="flex items-center gap-0.5 w-full pb-0.5" title="Size input anchor mode">
          <span className="text-[10px] text-studio-muted me-0.5">Anchor:</span>
          {ANCHOR_MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              title={m.title}
              aria-pressed={anchorMode === m.value}
              onClick={() => onAnchorModeChange(m.value)}
              className={`px-1.5 py-0.5 rounded border text-[10px] font-medium transition-studio-transform duration-fast ease-studio-out ${
                anchorMode === m.value
                  ? 'bg-studio-accent/20 border-studio-accent/50 text-studio-accent font-semibold'
                  : 'bg-studio-card border-studio-border text-studio-muted hover:text-studio-text'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}
      <div
        className="flex items-center gap-0.5"
        title="Extend only one face (+1 stud) without moving the opposite side"
      >
        <span className="text-[10px] text-studio-muted me-0.5">1-Side:</span>
        {(['x', 'y', 'z'] as const).flatMap((axis) =>
          ([1, -1] as const).map((sign) => (
            <button
              key={`${axis}${sign}`}
              type="button"
              onClick={() => extendFace(axis, sign, 1)}
              className="px-1.5 py-0.5 rounded bg-studio-card hover:bg-studio-accent/20 border border-studio-border text-[10px] font-mono text-studio-text"
            >
              {sign === 1 ? '+' : '-'}
              {axis.toUpperCase()}
            </button>
          ))
        )}
      </div>
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={() =>
            onUpdate({
              scale: {
                x: Math.max(0.1, Number((object.scale.x * 0.5).toFixed(2))),
                y: Math.max(0.1, Number((object.scale.y * 0.5).toFixed(2))),
                z: Math.max(0.1, Number((object.scale.z * 0.5).toFixed(2)))
              }
            })
          }
          className="px-1.5 py-0.5 rounded bg-studio-card hover:bg-studio-card/80 border border-studio-border text-[10px] font-mono text-studio-muted hover:text-studio-text"
        >
          0.5x
        </button>
        <button
          type="button"
          onClick={() =>
            onUpdate({
              scale: {
                x: Number((object.scale.x * 2).toFixed(2)),
                y: Number((object.scale.y * 2).toFixed(2)),
                z: Number((object.scale.z * 2).toFixed(2))
              }
            })
          }
          className="px-1.5 py-0.5 rounded bg-studio-card hover:bg-studio-card/80 border border-studio-border text-[10px] font-mono text-studio-muted hover:text-studio-text"
        >
          2x
        </button>
        <button
          type="button"
          onClick={() => onUpdate({ scale: { x: 4, y: 1, z: 4 } })}
          className="px-1.5 py-0.5 rounded bg-studio-card hover:bg-studio-card/80 border border-studio-border text-[10px] font-mono text-studio-muted hover:text-studio-text"
        >
          4x1x4
        </button>
      </div>
    </div>
  );
};
