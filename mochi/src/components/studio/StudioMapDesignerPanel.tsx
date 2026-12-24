// Interactive 3D Map Designer Dock: 2D blueprint minimap, click-to-place modular
// kit stamping, ground-drop/align layout tools, and 1-click playable map generators.

import React, { useState } from 'react';
import {
  Map as MapIcon,
  RotateCw,
  ArrowDownToLine,
  Grid,
  Sparkles,
  X,
  Building2,
  Trees,
  Flag
} from 'lucide-react';
import { MAP_KIT_CATALOG, type MapKitCategory } from '../../engine/studio/mapKitCatalog';
import { MAP_BLUEPRINTS, type MapBlueprintId } from '../../engine/studio/mapBlueprints';
import type { MapPlacementConfig } from '../../engine/studio/mapPlacement';
import type { StudioObject } from '../../engine/studio/types';
import { StudioMapMinimap } from './StudioMapMinimap';

export interface StudioMapDesignerPanelProps {
  objects: StudioObject[];
  selectedIds: string[];
  placement: MapPlacementConfig | null;
  onPlacementChange: (next: MapPlacementConfig | null) => void;
  onGenerateBlueprint: (id: MapBlueprintId) => void;
  onDropSelectedToGround: () => void;
  onRotateSelected90: () => void;
  onSnapSelectedToGrid: (gridSize: number) => void;
  onFocusWorldPoint?: (x: number, y: number, z: number) => void;
}

const CATEGORIES: { id: MapKitCategory; label: string; icon: React.ReactNode }[] = [
  { id: 'structure', label: 'Build', icon: <Building2 className="w-3 h-3" /> },
  { id: 'nature', label: 'Nature', icon: <Trees className="w-3 h-3" /> },
  { id: 'gameplay', label: 'Play', icon: <Flag className="w-3 h-3" /> }
];

const labelClass = 'text-[11px] font-semibold uppercase tracking-wide text-studio-muted';

export const StudioMapDesignerPanel: React.FC<StudioMapDesignerPanelProps> = ({
  objects,
  selectedIds,
  placement,
  onPlacementChange,
  onGenerateBlueprint,
  onDropSelectedToGround,
  onRotateSelected90,
  onSnapSelectedToGrid,
  onFocusWorldPoint
}) => {
  const [category, setCategory] = useState<MapKitCategory>('structure');
  const [gridSnap, setGridSnap] = useState<number>(2);
  const [rotationDeg, setRotationDeg] = useState<number>(0);

  const activeGridSnap = placement ? placement.gridSnap : gridSnap;
  const activeRotation = placement ? placement.rotationDeg : rotationDeg;
  const items = MAP_KIT_CATALOG.filter((item) => item.category === category);

  const selectKit = (kitId: string) => {
    if (placement?.kitId === kitId) {
      onPlacementChange(null);
      return;
    }
    onPlacementChange({ kitId, gridSnap: activeGridSnap, rotationDeg: activeRotation });
  };

  const updateGrid = (nextGrid: number) => {
    setGridSnap(nextGrid);
    if (placement) onPlacementChange({ ...placement, gridSnap: nextGrid });
  };

  const rotatePlacement = () => {
    const next = (activeRotation + 90) % 360;
    setRotationDeg(next);
    if (placement) onPlacementChange({ ...placement, rotationDeg: next });
  };

  return (
    <div className="space-y-4 text-studio-text">
      <div className="flex items-center justify-between pb-2 border-b border-studio-border">
        <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-studio-text">
          <MapIcon className="w-4 h-4 text-studio-accent" />
          <span>Map Designer</span>
        </div>
        {placement && (
          <button
            type="button"
            onClick={() => onPlacementChange(null)}
            className="flex items-center gap-1 px-2 py-1 rounded-md bg-studio-danger/15 border border-studio-danger/40 text-[11px] font-semibold text-studio-danger"
          >
            <X className="w-3 h-3" />
            <span>Exit Place</span>
          </button>
        )}
      </div>

      <StudioMapMinimap
        objects={objects}
        selectedIds={selectedIds}
        onFocusWorldPoint={onFocusWorldPoint}
      />

      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className={labelClass}>Click-to-Place Kit</span>
          <div className="flex items-center gap-1">
            {[1, 2, 4].map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={activeGridSnap === g}
                onClick={() => updateGrid(g)}
                  className={`px-2 py-0.5 rounded-[var(--studio-radius-control)] text-[11px] font-medium border ${
                    activeGridSnap === g
                      ? 'bg-studio-card border-studio-accent/50 text-studio-text font-semibold'
                      : 'bg-studio-surface border-studio-border text-studio-muted hover:text-studio-text'
                  }`}
              >
                {g}m
              </button>
            ))}
            <button
              type="button"
              onClick={rotatePlacement}
              title="Rotate placement 90 deg (R)"
              className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-studio-card border border-studio-border text-studio-text hover:border-studio-accent/60 flex items-center gap-1"
            >
              <RotateCw className="w-3 h-3" />
              <span>{activeRotation}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              aria-pressed={category === cat.id}
              onClick={() => setCategory(cat.id)}
              className={`py-1.5 rounded-[var(--studio-radius-control)] border text-xs font-medium flex items-center justify-center gap-1.5 ${
                category === cat.id
                  ? 'bg-studio-card border-studio-accent/50 text-studio-text font-semibold'
                  : 'bg-studio-surface border-studio-border text-studio-muted hover:text-studio-text'
              }`}
            >
              {cat.icon}
              <span>{cat.label}</span>
            </button>
          ))}
        </div>

        <div className="studio-kit-grid">
          {items.map((item) => {
            const active = placement?.kitId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => selectKit(item.id)}
                className={`studio-card-token border text-start transition-studio-transform duration-fast ease-studio-out ${
                  active
                    ? 'bg-studio-accent/15 border-studio-accent/70 text-studio-text shadow-sm'
                    : 'bg-studio-card/80 border-studio-border/80 text-studio-text hover:border-studio-accent/50 hover:bg-studio-card'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-sm shrink-0 border border-studio-border"
                    style={{ backgroundColor: item.previewColor }}
                  />
                  <span className="text-xs font-semibold truncate">{item.name}</span>
                </div>
                <div className="text-[11px] text-studio-muted mt-0.5 tabular-nums">
                  {item.footprint.x}x{item.footprint.z}m &middot; {item.parts.length}p
                </div>
              </button>
            );
          })}
        </div>
        {placement && (
          <p className="text-[11px] text-studio-accent font-medium">
            Click on the 3D scene to stamp. Press R to rotate, Esc to exit.
          </p>
        )}
      </div>

      <div className="space-y-2 pt-2.5 border-t border-studio-border">
        <span className={labelClass}>Layout Helpers ({selectedIds.length} selected)</span>
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={onDropSelectedToGround}
            className="py-2 px-1.5 rounded-lg bg-studio-card border border-studio-border text-[11px] font-medium text-studio-text hover:border-studio-accent/60 disabled:opacity-40 flex flex-col items-center gap-1"
          >
            <ArrowDownToLine className="w-3.5 h-3.5 text-studio-info" />
            <span>Drop Ground</span>
          </button>
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={onRotateSelected90}
            className="py-2 px-1.5 rounded-lg bg-studio-card border border-studio-border text-[11px] font-medium text-studio-text hover:border-studio-accent/60 disabled:opacity-40 flex flex-col items-center gap-1"
          >
            <RotateCw className="w-3.5 h-3.5 text-studio-accent" />
            <span>Rotate 90</span>
          </button>
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={() => onSnapSelectedToGrid(activeGridSnap)}
            className="py-2 px-1.5 rounded-lg bg-studio-card border border-studio-border text-[11px] font-medium text-studio-text hover:border-studio-accent/60 disabled:opacity-40 flex flex-col items-center gap-1"
          >
            <Grid className="w-3.5 h-3.5 text-studio-warning" />
            <span>Snap {activeGridSnap}m</span>
          </button>
        </div>
      </div>

      <div className="space-y-2 pt-2.5 border-t border-studio-border">
        <div className={`flex items-center gap-1.5 ${labelClass}`}>
          <Sparkles className="w-3.5 h-3.5 text-studio-accent" />
          <span>Generate Full Playable Map</span>
        </div>
        <div className="space-y-1.5">
          {MAP_BLUEPRINTS.map((bp) => (
            <button
              key={bp.id}
              type="button"
              onClick={() => onGenerateBlueprint(bp.id)}
              className="w-full text-start px-3 py-2 rounded-lg bg-studio-card border border-studio-border hover:border-studio-accent/60 transition-studio-transform duration-fast ease-studio-out"
            >
              <div className="text-xs font-semibold text-studio-text">{bp.name}</div>
              <div className="text-[11px] text-studio-muted truncate mt-0.5">{bp.tagline}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
