import { useEffect, useRef } from 'react';
import { TERRAIN_MATERIAL_COLORS, type TerrainData } from '@/engine/studio/advancedTypes';
import { decodeTerrainGrid, terrainMaterialAt } from '@/engine/studio/terrainCodec';
import { useStudioCopy } from '../useStudioCopy';

/** Render the exact candidate grid once on the confirmation screen. No second WebGL context. */
export function TerrainPreview({ data }: { data: TerrainData }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const t = useStudioCopy();
  useEffect(() => {
    const paper = canvas.current;
    const ctx = paper?.getContext('2d');
    const grid = decodeTerrainGrid(data);
    if (!ctx || !grid || !paper) return;
    const { width, depth, heights, cellSize, voxelHeight, waterLevel = 0 } = grid;
    const maxY = Math.max(waterLevel, ...heights);
    const span = (width + depth) * cellSize;
    const unit = Math.min((paper.width - 28) / span, (paper.height - 24) / (span * 0.46 + maxY * voxelHeight));
    const side = cellSize * unit;
    const rise = side * 0.46;
    ctx.clearRect(0, 0, paper.width, paper.height);
    ctx.save();
    ctx.translate(paper.width / 2 + (depth - width) * side / 2,
      (paper.height - span * unit * 0.46 + maxY * voxelHeight * unit) / 2);
    const face = (x: number, y: number, ax: number, ay: number, bx: number, by: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.lineTo(x + ax,y + ay);
      ctx.lineTo(x + ax + bx,y + ay + by);
      ctx.lineTo(x + bx,y + by);
      ctx.closePath();
      ctx.fill();
    };
    for (let z = 0; z < depth; z++) {
      for (let x = 0; x < width; x++) {
        const h = heights[z * width + x];
        const y = Math.max(h, waterLevel) * unit * voxelHeight;
        if (!y) continue;
        const material = h < waterLevel ? 'water' : terrainMaterialAt(grid, x, z);
        const pigment = TERRAIN_MATERIAL_COLORS[material];
        const u = (x - z) * side, v = (x + z) * rise - y;
        face(u - side, v + rise, side, rise, 0, y, pigment);
        face(u + side, v + rise, -side, rise, 0, y, pigment);
        ctx.globalAlpha = 0.28;
        face(u - side, v + rise, side, rise, 0, y, TERRAIN_MATERIAL_COLORS.basalt);
        ctx.globalAlpha = 0.5;
        face(u + side, v + rise, -side, rise, 0, y, TERRAIN_MATERIAL_COLORS.basalt);
        ctx.globalAlpha = 1;
        face(u, v - 0.5, side + 0.5, rise + 0.5, -side - 0.5, rise + 0.5, pigment);
      }
    }
    ctx.restore();
  }, [data]);
  return <canvas ref={canvas} width={680} height={398} role="img" aria-label={t.terrainPreview}
    className="w-full bg-studio-bg rounded-[var(--studio-radius-control)]" />;
}
