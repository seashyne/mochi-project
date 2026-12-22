// Biome preset generator cards, base material quick-fill swatches, quick object
// insertion, and physics joint creation controls for StudioTerrainTools.

import React, { useRef, useState } from 'react';
import { terrainLabel, useStudioCopy } from './useStudioCopy';
import {
  CONSTRAINT_KINDS,
  ConstraintKind,
  TERRAIN_MATERIAL_COLORS,
  TerrainBiomeId,
  TerrainMaterialId
} from '../../engine/studio/advancedTypes';
import { TERRAIN_BIOMES } from '../../engine/studio/terrainBiomesAndWater';
import { IconConstraint, IconParticle, IconTerrain } from './icons';

export interface StudioTerrainPresetsSectionProps {
  layerName?: string;
  onAddTerrain: () => void;
  onAddParticle: () => void;
  onCreateConstraint: (kind: ConstraintKind) => void;
  selectionCount: number;
  onGenerateBiome?: (biome: TerrainBiomeId) => void;
  onFillMaterial?: (material: TerrainMaterialId) => void;
}

const QUICK_FILL_MATERIALS: { id: TerrainMaterialId; label: string }[] = [
  { id: 'grass', label: 'Grass' },
  { id: 'dirt', label: 'Dirt' },
  { id: 'sand', label: 'Sand' },
  { id: 'rock', label: 'Rock' },
  { id: 'water', label: 'Water' },
  { id: 'asphalt', label: 'Ground' }
];

const BIOME_SWATCH: Record<TerrainBiomeId, [TerrainMaterialId, TerrainMaterialId]> = {
  hills: ['grass', 'dirt'],
  flat: ['grass', 'asphalt'],
  island: ['water', 'sand'],
  river: ['water', 'grass'],
  lake: ['ice', 'rock'],
  mountains: ['snow', 'rock'],
  dunes: ['sand', 'water'],
  cavern: ['basalt', 'rock']
};

const sectionLabel = 'text-[11px] font-semibold text-studio-muted tracking-tight';

export const StudioTerrainPresetsSection: React.FC<StudioTerrainPresetsSectionProps> = ({
  layerName, onAddTerrain,
  onAddParticle,
  onCreateConstraint,
  selectionCount,
  onGenerateBiome,
  onFillMaterial
}) => {
  const t = useStudioCopy();
  const dialog = useRef<HTMLDialogElement>(null);
  const [pending, setPending] = useState<{ biome: TerrainBiomeId } | { material: TerrainMaterialId } | null>(null);
  const apply = (value: NonNullable<typeof pending>) => {
    if ('biome' in value) onGenerateBiome?.(value.biome);
    else onFillMaterial?.(value.material);
  };
  const request = (value: NonNullable<typeof pending>) => {
    if (layerName === undefined) return apply(value);
    setPending(value);
  };
  React.useEffect(() => {
    if (pending && !dialog.current?.open) dialog.current?.showModal();
  }, [pending]);
  return (
  <>
    <dialog ref={dialog} className="studio-dialog" style={{ maxWidth: 'min(360px, 90vw)' }}
      aria-labelledby="terrain-confirm" onClose={() => setPending(null)}>
      {pending && <form method="dialog" className="p-4 space-y-3 text-studio-text text-sm">
        <p id="terrain-confirm">{('biome' in pending ? t.terrainReplace : t.terrainRepaint).replace('{name}', layerName ?? '')}</p>
        <strong>{terrainLabel(t, 'biome' in pending ? pending.biome : pending.material)}</strong>
        <div className="flex justify-end gap-2">
          <button className="studio-library-action px-3">{t.terrainCancel}</button>
          <button className="studio-library-action studio-model-add px-3" onClick={() => apply(pending)}>{t.terrainApply}</button>
        </div>
      </form>}
    </dialog>
    {onGenerateBiome && (
      <div className="p-2 rounded-[var(--studio-radius-control)] bg-studio-surface/65 border border-studio-border/50 space-y-2">
        <div className={sectionLabel}>{t.terrainGenerate}</div>
        <div className="grid grid-cols-2 gap-1.5">
          {TERRAIN_BIOMES.map((b) => {
            const [primary, secondary] = BIOME_SWATCH[b.id];
            return (
              <button
                key={b.id}
                type="button"
                data-testid={`studio-biome-${b.id}`} onClick={() => request({ biome: b.id })}
                className="flex items-center gap-2 px-2 py-1.5 rounded-[var(--studio-radius-control)] bg-studio-card/70 hover:bg-studio-card border border-studio-border/45 hover:border-studio-accent/55 text-[11px] font-medium text-studio-text text-start transition-studio-transform duration-fast ease-studio-out"
              >
                <span
                  aria-hidden="true"
                  className="w-3 h-3 rounded-full shrink-0 ring-1 ring-studio-border/70"
                  style={{
                    background: `linear-gradient(135deg, ${TERRAIN_MATERIAL_COLORS[primary]} 50%, ${TERRAIN_MATERIAL_COLORS[secondary]} 50%)`
                  }}
                />
                <span className="leading-tight">{terrainLabel(t, b.id)}</span>
              </button>
            );
          })}
        </div>
      </div>
    )}

    {onFillMaterial && (
      <div className="p-2 rounded-[var(--studio-radius-control)] bg-studio-surface/65 border border-studio-border/50 space-y-2">
        <div className={sectionLabel}>{t.terrainFill}</div>
        <div className="grid grid-cols-2 gap-1.5">
          {QUICK_FILL_MATERIALS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => request({ material: m.id })}
              className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-[var(--studio-radius-control)] bg-studio-card/70 hover:bg-studio-card border border-studio-border/45 hover:border-studio-accent/55 text-[11px] font-medium text-studio-text transition-studio-transform duration-fast ease-studio-out"
            >
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-full ring-1 ring-studio-border/80 shrink-0"
                style={{ backgroundColor: TERRAIN_MATERIAL_COLORS[m.id] }}
              />
              <span className="leading-tight">{terrainLabel(t, m.id)}</span>
            </button>
          ))}
        </div>
      </div>
    )}

    <div className="p-2 rounded-[var(--studio-radius-control)] bg-studio-surface/65 border border-studio-border/50 space-y-2.5">
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button" onClick={onAddTerrain}
          className="py-1.5 px-2 rounded-[var(--studio-radius-control)] bg-studio-card/75 hover:bg-studio-card border border-studio-border/50 hover:border-studio-accent/50 text-xs font-medium text-studio-text flex items-center justify-center gap-1.5 transition-studio-transform duration-fast ease-studio-out"
        >
          <IconTerrain className="w-4 h-4" />
          <span>{t.terrainNew}</span>
        </button>
        <button
          type="button" onClick={onAddParticle}
          className="py-1.5 px-2 rounded-[var(--studio-radius-control)] bg-studio-card/75 hover:bg-studio-card border border-studio-border/50 hover:border-studio-accent/50 text-xs font-medium text-studio-text flex items-center justify-center gap-1.5 transition-studio-transform duration-fast ease-studio-out"
        >
          <IconParticle className="w-4 h-4" />
          <span>Emitter</span>
        </button>
      </div>

      <div className="space-y-1.5 pt-2 border-t border-studio-border/40">
        <div className="flex items-center justify-between">
          <span className={sectionLabel}>Physics Joint</span>
          <span className="text-[10px] text-studio-muted">
            {selectionCount >= 2 ? `${selectionCount} selected` : 'Needs 2 parts'}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {CONSTRAINT_KINDS.map((kind: ConstraintKind) => (
            <button
              key={kind}
              type="button"
              disabled={selectionCount < 2}
              onClick={() => onCreateConstraint(kind)}
              title={`Create ${kind} joint`}
              className="py-1.5 px-1 rounded-[var(--studio-radius-control)] bg-studio-card/75 border border-studio-border/50 text-[10px] font-medium capitalize text-studio-text hover:border-studio-violet/60 hover:text-studio-violet disabled:opacity-35 disabled:cursor-not-allowed flex flex-col items-center justify-center gap-0.5 transition-studio-transform duration-fast ease-studio-out"
            >
              <IconConstraint className="w-3.5 h-3.5" />
              <span className="truncate max-w-full">{kind}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  </>
  );
};
