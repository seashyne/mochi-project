// Lightweight isometric silhouettes of catalog geometry. Never load remote models,
// run scripts, or allocate a second WebGL renderer for a toolbox thumbnail.
import React from 'react';
import { Box, Flame } from 'lucide-react';
import { getMapKitItem } from '@/engine/studio/mapKitCatalog';
import type { StudioVec3 } from '@/engine/studio/types';
import type { StudioDropPayload } from '../studioDragDrop';

interface Part {
  type: string;
  color: string;
  position: StudioVec3;
  scale: StudioVec3;
}

function previewParts(payload: StudioDropPayload): Part[] {
  if (payload.kind === 'kit') {
    return getMapKitItem(payload.kitId)?.parts.map(p => ({ ...p, position: p.offset })) ?? [];
  }
  if (payload.kind !== 'prefab') return [];
  const root = payload.entry.payload ?? {};
  const children = Array.isArray(root.children) ? root.children.slice(0, 23) : [];
  return [root, ...children].filter((p): p is Part => p && typeof p.type === 'string' &&
    typeof p.color === 'string' && /^#[a-f0-9]{6}$/i.test(p.color) &&
    [p.position, p.scale].every(v => v && [v.x, v.y, v.z].every(n => Number.isFinite(n) && Math.abs(n) < 1e5)) &&
    Math.min(p.scale.x, p.scale.y, p.scale.z) > 0);
}

function silhouette({ position: p, scale: s, color, type }: Part, key: number) {
  const x = (p.x - p.z) * .86;
  const y = (p.x + p.z) * .4 - p.y;
  const w = (s.x + s.z) * .43;
  const h = (s.x + s.z) * .2;
  const a = (s.x - s.z) * .43;
  const b = (s.x - s.z) * .2;
  const top = y - s.y / 2;
  const shadow = 'rgb(var(--studio-overlay-rgb))';
  const left = `M${-w} ${-b} L${a} ${h} v${s.y} L${-w} ${s.y - b}Z`;
  const right = `M${a} ${h} L${w} ${b} v${s.y} L${a} ${h + s.y}Z`;
  const round = type === 'coin' || type === 'cylinder';
  const shape = (
    <g key={key} transform={`translate(${x} ${top})`} fill={color}>
      {type === 'ramp' ? <>
        <path d={`M${-w} ${s.y - b}L${-a} ${-h} ${w} ${b} ${a} ${s.y + h}Z`} />
        <path d={`M${a} ${s.y + h}L${w} ${b}v${s.y}Z`} />
        <path d={`M${a} ${s.y + h}L${w} ${b}v${s.y}Z`} fill={shadow} opacity=".4" />
      </> : type === 'sphere' ? <>
        <ellipse cy={s.y / 2} rx={w * .8} ry={s.y / 2} />
        <ellipse cy={s.y * .36} cx={-w * .18} rx={w * .46} ry={s.y * .28} fill="rgb(var(--studio-on-accent-rgb))" opacity=".16" />
      </> : round ? <>
        <path d={`M${-w} 0v${s.y}a${w} ${h} 0 0 0 ${2*w} 0V0Z`} />
        <path d={`M${-w} 0v${s.y}a${w} ${h} 0 0 0 ${2*w} 0V0Z`} fill={shadow} opacity=".28" />
        <ellipse rx={w} ry={h} />
      </> : <>
        <path d={left} />
        <path d={left} fill={shadow} opacity=".18" />
        <path d={right} />
        <path d={right} fill={shadow} opacity=".4" />
        <path d={`M${-w} ${-b}L${-a} ${-h} ${w} ${b} ${a} ${h}Z`} />
      </>}
    </g>
  );
  return { shape, minX: x - w, maxX: x + w, minY: top - h, maxY: top + s.y + h };
}

export const StudioModelPreview = React.memo(function StudioModelPreview({ payload }: { payload: StudioDropPayload }) {
  const parts = previewParts(payload);
  const geometry = parts.filter(p => !['model', 'particle', 'light', 'script', 'folder'].includes(p.type));
  if (!geometry.length) return parts.some(p => p.type === 'particle')
    ? <Flame className="text-studio-warning" size={32} /> : <Box className="text-studio-muted" size={26} />;
  const depth = (p: Part) => p.position.x + p.position.z + p.position.y;
  const shapes = geometry.sort((a, b) => depth(a) - depth(b)).map(silhouette);
  const x = Math.min(...shapes.map(q => q.minX));
  const y = Math.min(...shapes.map(q => q.minY));
  const width = Math.max(...shapes.map(q => q.maxX)) - x;
  const height = Math.max(...shapes.map(q => q.maxY)) - y;
  return (
    <svg aria-hidden="true" viewBox={[x, y, width, height].join(' ')} className="w-full h-full">
      {shapes.map(q => q.shape)}
    </svg>
  );
});
