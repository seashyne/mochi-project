// Shared ribbon data: the 3D part catalog, terrain sculpt brushes, and tri-axis
// gizmo tools used across multiple ribbon tabs.

import {
  Move as IconGizmoMove, Rotate3D as IconGizmoRotate, Scaling as IconGizmoScale,
  MountainSnow as IconBrushCave, Eraser as IconBrushErase, AlignVerticalJustifyCenter as IconBrushFlatten,
  ArrowDownToLine as IconBrushLower, Paintbrush as IconBrushPaint, ArrowUpFromLine as IconBrushRaise,
  Blend as IconBrushSmooth, Droplets as IconBrushWater
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Box, ChevronDown } from 'lucide-react';
import type { StudioObjectType } from '@/engine/studio/types';
import type { GizmoMode } from '@/engine/studio/transformGizmo';
import type { TerrainTool } from '@/engine/terrain/types';
import {
  IconAgent,
  IconBlock,
  IconCoin,
  IconConstraint,
  IconCylinder,
  IconFolder,
  IconHazard,
  IconJumpPad,
  IconLight3D,
  IconModel,
  IconParticle,
  IconPlatform,
  IconSeat,
  IconSound3D,
  IconSpawn,
  IconSphere,
  IconTerrain,
  IconTool,
  IconVehicleSeat,
  IconWedge
} from '@/design-system/studio/icons';

const sz = 'w-[22px] h-[22px]';

export const PART_MENU: { type: StudioObjectType; label: string; icon: React.ReactNode }[] = [
  { type: 'block', label: 'Block', icon: <IconBlock className={sz} /> },
  { type: 'sphere', label: 'Sphere', icon: <IconSphere className={sz} /> },
  { type: 'cylinder', label: 'Cylinder', icon: <IconCylinder className={sz} /> },
  { type: 'ramp', label: 'Wedge', icon: <IconWedge className={sz} /> },
  { type: 'platform', label: 'Platform', icon: <IconPlatform className={sz} /> },
  { type: 'coin', label: 'Coin', icon: <IconCoin className={sz} /> },
  { type: 'jump_pad', label: 'Jump Pad', icon: <IconJumpPad className={sz} /> },
  { type: 'hazard', label: 'Hazard', icon: <IconHazard className={sz} /> },
  { type: 'spawn', label: 'Spawn', icon: <IconSpawn className={sz} /> },
  { type: 'agent', label: 'Agent', icon: <IconAgent className={sz} /> },
  { type: 'terrain', label: 'Terrain', icon: <IconTerrain className={sz} /> },
  { type: 'constraint', label: 'Joint', icon: <IconConstraint className={sz} /> },
  { type: 'particle', label: 'Emitter', icon: <IconParticle className={sz} /> },
  { type: 'sound', label: 'Sound 3D', icon: <IconSound3D className={sz} /> },
  { type: 'light', label: 'Light 3D', icon: <IconLight3D className={sz} /> },
  { type: 'folder', label: 'Folder', icon: <IconFolder className={sz} /> },
  { type: 'model', label: 'Model', icon: <IconModel className={sz} /> },
  { type: 'tool', label: 'Tool', icon: <IconTool className={sz} /> },
  { type: 'seat', label: 'Seat', icon: <IconSeat className={sz} /> },
  { type: 'vehicle_seat', label: 'VehicleSeat', icon: <IconVehicleSeat className={sz} /> }
];

export const BRUSHES: { tool: TerrainTool; label: string; icon: React.ReactNode }[] = [
  { tool: 'raise', label: 'Raise', icon: <IconBrushRaise className={sz} /> },
  { tool: 'lower', label: 'Lower', icon: <IconBrushLower className={sz} /> },
  { tool: 'smooth', label: 'Smooth', icon: <IconBrushSmooth className={sz} /> },
  { tool: 'flatten', label: 'Flatten', icon: <IconBrushFlatten className={sz} /> },
  { tool: 'paint', label: 'Paint', icon: <IconBrushPaint className={sz} /> },
  { tool: 'erase', label: 'Erase', icon: <IconBrushErase className={sz} /> },
  { tool: 'cave', label: 'Cave', icon: <IconBrushCave className={sz} /> },
  { tool: 'water', label: 'Water', icon: <IconBrushWater className={sz} /> }
];

export const GIZMO_TOOLS: { mode: GizmoMode; label: string; icon: React.ReactNode }[] = [
  { mode: 'translate', label: 'Move', icon: <IconGizmoMove className={sz} /> },
  { mode: 'rotate', label: 'Rotate', icon: <IconGizmoRotate className={sz} /> },
  { mode: 'scale', label: 'Scale', icon: <IconGizmoScale className={sz} /> }
];

export const PartMenuButton: React.FC<{ onAddObject: (type: StudioObjectType) => void }> = ({
  onAddObject
}) => {
  const [open, setOpen] = useState(false);
  const popupRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 0, top: 0 });
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    const align = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (rect) setPosition({ left: Math.max(4, Math.min(rect.left, window.innerWidth - 200)), top: rect.bottom + 4 });
    };
    align();
    window.addEventListener('resize', align);
    window.addEventListener('scroll', align, true);
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node) && !popupRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', align);
      window.removeEventListener('scroll', align, true);
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`group flex flex-col items-center justify-start gap-1.5 min-w-[60px] px-2 py-1.5 rounded-xl border text-[11px] font-medium leading-none transition-studio-transform duration-fast ease-studio-out ${
          open
            ? 'border-studio-accent/65 bg-studio-accent/18 text-studio-text font-semibold shadow-sm'
            : 'border-transparent text-studio-muted hover:text-studio-text hover:bg-studio-card/85 hover:border-studio-border/65'
        }`}
        aria-expanded={open} data-testid="studio-ribbon-part" title="Insert a part"
      >
        <span className="flex items-center justify-center w-9 h-9 rounded-lg border bg-studio-bg/65 border-studio-border/55 group-hover:bg-studio-bg group-hover:border-studio-border group-hover:scale-[1.05] transition-studio-transform duration-fast ease-studio-out">
          <Box className="w-[22px] h-[22px]" />
        </span>
        <span className="flex items-center gap-0.5">
          Part
          <ChevronDown className="w-3 h-3 opacity-80" strokeWidth={2.2} />
        </span>
      </button>
      {open && createPortal(
        <div ref={popupRef} data-testid="studio-part-options" style={position} className="fixed w-48 max-h-80 overflow-y-auto studio-scroll p-1 rounded-xl bg-studio-panel border border-studio-border shadow-2xl z-50">
          {PART_MENU.map((item) => (
            <button
              key={item.type}
              type="button"
              onClick={() => {
                onAddObject(item.type);
                setOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-xs font-medium text-studio-text hover:bg-studio-accent/16 transition-studio-transform duration-fast ease-studio-out"
            >
              <span className="flex items-center justify-center w-5 h-5 shrink-0">{item.icon}</span>
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>, document.body
      )}
    </div>
  );
};
