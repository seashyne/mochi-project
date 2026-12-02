// Live 2D Top-Down Blueprint Minimap & Map Readiness indicators for Studio Map Designer.
// Clicking anywhere on the minimap focuses the 3D viewport camera at that world coordinate.

import React from 'react';
import { CheckCircle2, AlertTriangle, Compass } from 'lucide-react';
import { evaluateMapReadiness } from '../../engine/studio/mapPlacement';
import type { StudioObject } from '../../engine/studio/types';

export interface StudioMapMinimapProps {
  objects: StudioObject[];
  selectedIds: string[];
  onFocusWorldPoint?: (x: number, y: number, z: number) => void;
}

function itemColor(obj: StudioObject): string {
  if (obj.type === 'spawn') return '#38bdf8';
  if (obj.type === 'hazard') return '#ef4444';
  if (obj.type === 'light') return '#fbbf24';
  if (obj.type === 'coin') return '#facc15';
  if (obj.type === 'terrain') return '#1e3a2f';
  if (obj.tags?.includes('Water')) return '#0284c7';
  return obj.color || '#64748b';
}

export const StudioMapMinimap: React.FC<StudioMapMinimapProps> = ({
  objects,
  selectedIds,
  onFocusWorldPoint
}) => {
  const report = evaluateMapReadiness(objects);
  const { minX, maxX, minZ, maxZ } = report.bounds;
  const spanX = Math.max(24, maxX - minX);
  const spanZ = Math.max(24, maxZ - minZ);
  const span = Math.max(spanX, spanZ);
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const size = 160;

  const toSvg = (wx: number, wz: number): [number, number] => [
    ((wx - cx) / span + 0.5) * size,
    ((wz - cz) / span + 0.5) * size
  ];

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!onFocusWorldPoint) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const nz = (e.clientY - rect.top) / rect.height - 0.5;
    onFocusWorldPoint(Number((cx + nx * span).toFixed(1)), 0, Number((cz + nz * span).toFixed(1)));
  };

  const visibleObjs = objects.filter(
    (o) => (o.serviceId ?? 'workspace') === 'workspace' && o.type !== 'model' && o.type !== 'folder'
  );

  return (
    <div className="p-3 rounded-xl bg-studio-bg border border-studio-border space-y-2">
      <div className="flex items-center justify-between text-[11px] text-studio-muted">
        <span className="flex items-center gap-1.5 font-semibold uppercase tracking-wide text-studio-text">
          <Compass className="w-3.5 h-3.5 text-studio-accent" />
          <span>2D Blueprint</span>
        </span>
        <span className="tabular-nums">{Math.round(span)}m x {Math.round(span)}m</span>
      </div>

      <svg
        role="img"
        aria-label="2D map blueprint minimap"
        viewBox={`0 0 ${size} ${size}`}
        onClick={handleClick}
        className="w-full h-36 rounded-md bg-studio-panel border border-studio-border cursor-crosshair select-none"
      >
        <line x1={size / 2} y1={0} x2={size / 2} y2={size} stroke="rgb(var(--studio-border-rgb))" strokeWidth="1" strokeOpacity="0.65" />
        <line x1={0} y1={size / 2} x2={size} y2={size / 2} stroke="rgb(var(--studio-border-rgb))" strokeWidth="1" strokeOpacity="0.65" />
        {visibleObjs.map((obj) => {
          const [sx, sy] = toSvg(obj.position.x, obj.position.z);
          const selected = selectedIds.includes(obj.id);
          if (obj.type === 'terrain' && obj.terrain) {
            const w = Math.max(8, ((obj.terrain.width * obj.terrain.cellSize) / span) * size);
            const h = Math.max(8, ((obj.terrain.depth * obj.terrain.cellSize) / span) * size);
            return (
              <rect
                key={obj.id}
                x={sx - w / 2}
                y={sy - h / 2}
                width={w}
                height={h}
                fill={itemColor(obj)}
                fillOpacity={0.55}
                stroke="rgb(var(--studio-border-rgb))"
                strokeWidth="1"
              />
            );
          }
          if (obj.type === 'spawn' || obj.type === 'light' || obj.type === 'coin') {
            return (
              <circle
                key={obj.id}
                cx={sx}
                cy={sy}
                r={obj.type === 'spawn' ? 4 : 2.6}
                fill={itemColor(obj)}
                stroke={selected ? 'rgb(var(--studio-accent-rgb))' : 'none'}
                strokeWidth={selected ? 1.8 : 0}
              />
            );
          }
          const w = Math.max(3, (Math.abs(obj.scale.x) / span) * size);
          const h = Math.max(3, (Math.abs(obj.scale.z) / span) * size);
          return (
            <rect
              key={obj.id}
              x={sx - w / 2}
              y={sy - h / 2}
              width={w}
              height={h}
              fill={itemColor(obj)}
              fillOpacity={0.85}
              stroke={selected ? 'rgb(var(--studio-accent-rgb))' : 'none'}
              strokeWidth={selected ? 1.8 : 0}
            />
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
        <span className={`flex items-center gap-1 font-medium ${report.playable ? 'text-studio-success' : 'text-studio-warning'}`}>
          {report.playable ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
          <span>{report.playable ? 'Map Playable' : 'Needs Spawn/Ground'}</span>
        </span>
        <span className="text-studio-muted tabular-nums">
          {report.spawnCount} spawn &middot; {report.lightCount} light &middot; {report.objectCount} objs
        </span>
      </div>
      <div className="text-[11px] text-studio-muted">
        Click minimap to jump camera
      </div>
    </div>
  );
};
