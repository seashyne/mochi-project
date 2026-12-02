// Deterministic 2D Canvas pattern painter for procedural Studio & Runtime surface textures.
// Albedo textures use bright neutral luminance (#efefef) so sRGB color multiplication preserves
// the creator's chosen Color tint; bump textures soften sharp step edges to prevent mip shimmer.

export type ProceduralPattern =
  | 'brick'
  | 'wood'
  | 'planks'
  | 'concrete'
  | 'cobble'
  | 'slate'
  | 'marble'
  | 'diamond'
  | 'ice'
  | 'force';

export function paintPattern(
  ctx: CanvasRenderingContext2D,
  size: number,
  pattern: ProceduralPattern,
  forBump = false
): void {
  ctx.fillStyle = forBump ? '#808080' : '#efefef';
  ctx.fillRect(0, 0, size, size);

  if (pattern === 'brick') {
    ctx.fillStyle = forBump ? '#505050' : '#bdbdbd';
    ctx.fillRect(0, 0, size, size);
    const rows = 4;
    const rowH = size / rows;
    const brickW = size / 2;
    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 1 ? brickW / 2 : 0;
      for (let c = -1; c <= 2; c++) {
        const shade = forBump
          ? 168 + ((r * 11 + c * 17) & 15)
          : 226 + ((r * 13 + c * 29) & 23);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.fillRect(c * brickW + offset + 3, r * rowH + 3, brickW - 6, rowH - 6);
      }
    }
    return;
  }

  if (pattern === 'wood' || pattern === 'planks') {
    const base = forBump ? 136 : 232;
    const scale = forBump ? 0.55 : 0.75;
    for (let y = 0; y < size; y += 2) {
      const wave = (Math.sin(y * 0.28) * 14 + Math.cos(y * 0.11) * 10) * scale;
      const v = Math.max(96, Math.min(252, Math.round(base + wave)));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, size, 2);
    }
    if (pattern === 'planks') {
      ctx.fillStyle = forBump ? '#525252' : '#b8b8b8';
      for (let i = 0; i < 4; i++) {
        const y = Math.floor((i * size) / 4);
        ctx.fillRect(0, y, size, 2);
        ctx.fillRect(i % 2 === 0 ? size * 0.5 : size * 0.25, y, 2, size / 4);
      }
    }
    return;
  }

  if (pattern === 'diamond') {
    ctx.fillStyle = forBump ? '#6c6c6c' : '#d6d6d6';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = forBump ? '#d4d4d4' : '#fafafa';
    const step = 16;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const alt = ((x + y) / step) % 2 === 0;
        ctx.save();
        ctx.translate(x + step / 2, y + step / 2);
        ctx.rotate(alt ? Math.PI / 4 : -Math.PI / 4);
        ctx.fillRect(-5, -1.5, 10, 3);
        ctx.restore();
      }
    }
    return;
  }

  if (pattern === 'cobble') {
    ctx.fillStyle = forBump ? '#545454' : '#b8b8b8';
    ctx.fillRect(0, 0, size, size);
    const cells = 4;
    const cell = size / cells;
    for (let y = 0; y < cells; y++) {
      for (let x = 0; x < cells; x++) {
        const s = forBump
          ? 156 + ((x * 23 + y * 31) % 30)
          : 214 + ((x * 37 + y * 53) % 34);
        ctx.fillStyle = `rgb(${s},${s},${s})`;
        ctx.beginPath();
        ctx.roundRect?.(x * cell + 3, y * cell + 3, cell - 6, cell - 6, 7);
        ctx.fill();
      }
    }
    return;
  }

  if (pattern === 'marble') {
    ctx.fillStyle = forBump ? '#a0a0a0' : '#f5f5f5';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = forBump ? 'rgba(90,90,90,0.35)' : 'rgba(155,155,155,0.4)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(0, (i * size) / 6);
      for (let x = 0; x <= size; x += 16) {
        ctx.lineTo(x, (i * size) / 6 + Math.sin(x * 0.06 + i) * 14);
      }
      ctx.stroke();
    }
    return;
  }

  if (pattern === 'force') {
    ctx.fillStyle = forBump ? '#646464' : '#808080';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = forBump ? '#bdbdbd' : '#ffffff';
    ctx.lineWidth = 2;
    const step = 24;
    for (let y = 0; y < size + step; y += step) {
      for (let x = 0; x < size + step; x += step) {
        ctx.strokeRect(x + 2, y + 2, step - 4, step - 4);
      }
    }
    return;
  }

  // concrete / slate / ice deterministic grain
  const seedBase = forBump
    ? (pattern === 'ice' ? 140 : 128)
    : (pattern === 'ice' ? 238 : pattern === 'slate' ? 218 : 228);
  const amp = forBump ? (pattern === 'ice' ? 12 : 18) : (pattern === 'ice' ? 18 : 24);
  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const n = ((x * 73856093) ^ (y * 19349663)) & 255;
      const v = Math.max(96, Math.min(255, seedBase + Math.round((n / 255 - 0.5) * amp)));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 4, 4);
    }
  }
}
