// Biome preset generator cards, base material quick-fill swatches, quick object
// insertion, and physics joint creation controls for StudioTerrainTools.

import React from 'react';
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
  onAddTerrain,
  onAddParticle,
  onCreateConstraint,
  selectionCount,
  onGenerateBiome,
  onFillMaterial
}) => (
  <>
    {onGenerateBiome && (
      <div className="p-3 rounded-xl bg-studio-surface/65 border border-studio-border/50 space-y-2">
        <div className={sectionLabel}>Generate Biome</div>
        <div className="grid grid-cols-2 gap-1.5">
          {TERRAIN_BIOMES.map((b) => {
            const [primary, secondary] = BIOME_SWATCH[b.id];
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => onGenerateBiome(b.id)}
                className="flex items-center gap-2 px-2 py-1.5 rounded-[var(--studio-radius-control)] bg-studio-card/70 hover:bg-studio-card border border-studio-border/45 hover:border-studio-accent/55 text-[11px] font-medium text-studio-text text-start transition-studio-transform duration-fast ease-studio-out"
              >
                <span
                  aria-hidden="true"
                  className="w-3 h-3 rounded-full shrink-0 ring-1 ring-studio-border/70"
                  style={{
                    background: `linear-gradient(135deg, ${TERRAIN_MATERIAL_COLORS[primary]} 50%, ${TERRAIN_MATERIAL_COLORS[secondary]} 50%)`
                  }}
                />
                <span className="truncate">{b.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    )}

    {onFillMaterial && (
      <div className="p-3 rounded-xl bg-studio-surface/65 border border-studio-border/50 space-y-2">
        <div className={sectionLabel}>Fill Base Surface</div>
        <div className="grid grid-cols-3 gap-1.5">
          {QUICK_FILL_MATERIALS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onFillMaterial(m.id)}
              className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-[var(--studio-radius-control)] bg-studio-card/70 hover:bg-studio-card border border-studio-border/45 hover:border-studio-accent/55 text-[11px] font-medium text-studio-text transition-studio-transform duration-fast ease-studio-out"
            >
              <span
                aria-hidden="true"
                className="w-2.5 h-2.5 rounded-full ring-1 ring-studio-border/80 shrink-0"
                style={{ backgroundColor: TERRAIN_MATERIAL_COLORS[m.id] }}
              />
              <span className="truncate">{m.label}</span>
            </button>
          ))}
        </div>
      </div>
    )}

    <div className="p-3 rounded-xl bg-studio-surface/65 border border-studio-border/50 space-y-2.5">
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button" onClick={onAddTerrain}
          className="py-1.5 px-2 rounded-[var(--studio-radius-control)] bg-studio-card/75 hover:bg-studio-card border border-studio-border/50 hover:border-studio-accent/50 text-xs font-medium text-studio-text flex items-center justify-center gap-1.5 transition-studio-transform duration-fast ease-studio-out"
        >
          <IconTerrain className="w-4 h-4" />
          <span>Terrain</span>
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
        <div className="grid grid-cols-5 gap-1">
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
