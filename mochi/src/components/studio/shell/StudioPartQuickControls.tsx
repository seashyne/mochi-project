// Quick status toggles (Visible, CanCollide, Anchored, Locked) and one-sided/preset
// Size controls for Studio Part Properties.

import React from 'react';
import { Eye, EyeOff, Lock, Unlock, Shield, ShieldOff, Anchor } from 'lucide-react';
import { computeOneSidedResize } from '@/engine/studio/faceResizeHandles';
import type { StudioObject } from '@/engine/studio/types';

export const StudioPartQuickBar: React.FC<{
  object: StudioObject;
  onUpdate: (id: string, updates: Partial<StudioObject>) => void;
}> = ({ object, onUpdate }) => {
  const set = (updates: Partial<StudioObject>) => onUpdate(object.id, updates);
  const isVisible = object.visible !== false;
  const canCollide = object.canCollide !== false;
  const isAnchored = object.anchored !== false;
  const isLocked = Boolean(object.locked);

  return (
    <div className="px-2.5 pt-2 grid grid-cols-2 gap-1" data-testid="studio-part-quick-bar">
      <button
        type="button"
        onClick={() => set({ visible: !isVisible })}
        className={`flex items-center justify-center gap-1 px-2 py-1 rounded-[var(--studio-radius-control)] border text-[11px] font-medium transition-colors ${
          isVisible
            ? 'bg-studio-card/70 border-studio-border text-studio-text hover:border-studio-accent/60'
            : 'bg-studio-warning/15 border-studio-warning/40 text-studio-warning font-semibold'
        }`}
      >
        {isVisible ? <Eye className="w-3 h-3 text-studio-success" /> : <EyeOff className="w-3 h-3" />}
        <span>{isVisible ? 'Visible' : 'Hidden'}</span>
      </button>

      <button
        type="button"
        onClick={() => set({ canCollide: !canCollide })}
        className={`flex items-center justify-center gap-1 px-2 py-1 rounded-[var(--studio-radius-control)] border text-[11px] font-medium transition-colors ${
          canCollide
            ? 'bg-studio-accent/12 border-studio-accent/40 text-studio-accent font-semibold'
            : 'bg-studio-card/70 border-studio-border text-studio-muted hover:text-studio-text'
        }`}
      >
        {canCollide ? <Shield className="w-3 h-3" /> : <ShieldOff className="w-3 h-3" />}
        <span>{canCollide ? 'Collide: On' : 'Pass-Through'}</span>
      </button>

      <button
        type="button"
        onClick={() => set({ anchored: !isAnchored })}
        className={`flex items-center justify-center gap-1 px-2 py-1 rounded-[var(--studio-radius-control)] border text-[11px] font-medium transition-colors ${
          isAnchored
            ? 'bg-studio-info/12 border-studio-info/40 text-studio-info font-semibold'
            : 'bg-studio-card/70 border-studio-border text-studio-muted hover:text-studio-text'
        }`}
      >
        <Anchor className="w-3 h-3" />
        <span>{isAnchored ? 'Anchored' : 'Unanchored'}</span>
      </button>

      <button
        type="button"
        onClick={() => set({ locked: !isLocked })}
        className={`flex items-center justify-center gap-1 px-2 py-1 rounded-[var(--studio-radius-control)] border text-[11px] font-medium transition-colors ${
          isLocked
            ? 'bg-studio-warning/15 border-studio-warning/40 text-studio-warning font-semibold'
            : 'bg-studio-card/70 border-studio-border text-studio-muted hover:text-studio-text'
        }`}
      >
        {isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
        <span>{isLocked ? 'Locked' : 'Unlocked'}</span>
      </button>
    </div>
  );
};

export const StudioSizeQuickTools: React.FC<{
  object: StudioObject;
  onUpdate: (updates: Partial<StudioObject>) => void;
}> = ({ object, onUpdate }) => {
  const extendFace = (axis: 'x' | 'y' | 'z', sign: 1 | -1, delta: number) => {
    const next = computeOneSidedResize({
      startPos: object.position,
      startScale: object.scale,
      rotation: object.rotation,
      axis,
      sign,
      delta
    });
    onUpdate({ position: next.position, scale: next.scale });
  };

  return (
    <div className="pt-1 flex items-center justify-between gap-1 flex-wrap">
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
