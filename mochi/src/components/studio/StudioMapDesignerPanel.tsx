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

const labelClass = 'text-[10px] font-mono text-studio-muted uppercase font-bold';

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
    <div className="p-2.5 rounded-xl bg-studio-panel border border-studio-border text-studio-text space-y-3">
      <div className="flex items-center justify-between pb-1.5 border-b border-studio-border">
        <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-studio-text font-bold">
          <MapIcon className="w-3.5 h-3.5 text-studio-accent" />
          <span>Map Designer</span>
        </div>
        {placement && (
          <button
            type="button"
            onClick={() => onPlacementChange(null)}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-studio-danger/15 border border-studio-danger/40 text-[9px] font-mono text-studio-danger"
          >
            <X className="w-2.5 h-2.5" />
            <span>Exit Place</span>
          </button>
        )}
      </div>

      <StudioMapMinimap
        objects={objects}
        selectedIds={selectedIds}
        onFocusWorldPoint={onFocusWorldPoint}
      />

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className={labelClass}>Click-to-Place Kit</span>
          <div className="flex items-center gap-1">
            {[1, 2, 4].map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={activeGridSnap === g}
                onClick={() => updateGrid(g)}
                className={`px-1.5 py-0.5 rounded text-[9px] font-mono border ${
                  activeGridSnap === g
                    ? 'bg-studio-accent/20 border-studio-accent text-studio-text font-bold'
                    : 'bg-studio-card border-studio-border text-studio-muted'
                }`}
              >
                {g}m
              </button>
            ))}
            <button
              type="button"
              onClick={rotatePlacement}
              title="Rotate placement 90 deg (R)"
              className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-studio-card border border-studio-border text-studio-text hover:border-studio-accent/60 flex items-center gap-0.5"
            >
              <RotateCw className="w-2.5 h-2.5" />
              <span>{activeRotation}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              aria-pressed={category === cat.id}
              onClick={() => setCategory(cat.id)}
              className={`py-1 rounded-lg border text-[10px] font-mono flex items-center justify-center gap-1 ${
                category === cat.id
                  ? 'bg-studio-accent/20 border-studio-accent text-studio-text font-bold'
                  : 'bg-studio-card border-studio-border text-studio-muted hover:text-studio-text'
              }`}
            >
              {cat.icon}
              <span>{cat.label}</span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {items.map((item) => {
            const active = placement?.kitId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => selectKit(item.id)}
                className={`px-2 py-1.5 rounded-lg border text-start transition-all ${
                  active
                    ? 'bg-studio-accent/25 border-studio-accent text-studio-text shadow-sm'
                    : 'bg-studio-card border-studio-border text-studio-text hover:border-studio-accent/50'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm shrink-0 border border-studio-border"
                    style={{ backgroundColor: item.previewColor }}
                  />
                  <span className="text-[10px] font-mono font-bold truncate">{item.name}</span>
                </div>
                <div className="text-[8px] font-mono text-studio-muted mt-0.5">
                  {item.footprint.x}x{item.footprint.z}m · {item.parts.length}p
                </div>
              </button>
            );
          })}
        </div>
        {placement && (
          <p className="text-[9px] font-mono text-studio-accent">
            Hover 3D viewport &amp; click to stamp. Press R to rotate, Esc to stop.
          </p>
        )}
      </div>

      <div className="space-y-1.5 pt-2 border-t border-studio-border">
        <span className={labelClass}>Layout Helpers ({selectedIds.length} selected)</span>
        <div className="grid grid-cols-3 gap-1">
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={onDropSelectedToGround}
            className="py-1.5 px-1 rounded-lg bg-studio-card border border-studio-border text-[9px] font-mono text-studio-text hover:border-studio-accent/60 disabled:opacity-40 flex flex-col items-center gap-0.5"
          >
            <ArrowDownToLine className="w-3 h-3 text-studio-info" />
            <span>Drop Ground</span>
          </button>
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={onRotateSelected90}
            className="py-1.5 px-1 rounded-lg bg-studio-card border border-studio-border text-[9px] font-mono text-studio-text hover:border-studio-accent/60 disabled:opacity-40 flex flex-col items-center gap-0.5"
          >
            <RotateCw className="w-3 h-3 text-studio-accent" />
            <span>Rotate 90</span>
          </button>
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={() => onSnapSelectedToGrid(activeGridSnap)}
            className="py-1.5 px-1 rounded-lg bg-studio-card border border-studio-border text-[9px] font-mono text-studio-text hover:border-studio-accent/60 disabled:opacity-40 flex flex-col items-center gap-0.5"
          >
            <Grid className="w-3 h-3 text-studio-warning" />
            <span>Snap {activeGridSnap}m</span>
          </button>
        </div>
      </div>

      <div className="space-y-1.5 pt-2 border-t border-studio-border">
        <div className={`flex items-center gap-1 ${labelClass}`}>
          <Sparkles className="w-3 h-3 text-studio-accent" />
          <span>Generate Full Playable Map</span>
        </div>
        <div className="space-y-1">
          {MAP_BLUEPRINTS.map((bp) => (
            <button
              key={bp.id}
              type="button"
              onClick={() => onGenerateBlueprint(bp.id)}
              className="w-full text-start px-2.5 py-1.5 rounded-lg bg-studio-card border border-studio-border hover:border-studio-accent/60 transition-colors"
            >
              <div className="text-[10px] font-mono font-bold text-studio-text">{bp.name}</div>
              <div className="text-[9px] text-studio-muted truncate">{bp.tagline}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
