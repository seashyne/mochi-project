// Pure 3D Oriented Bounding Box (OBB) geometry extraction and exact local-space
// slab intersection math shared by RoomWorldPhysics for anti-noclip & raycasts.

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface RoomWorldCollider {
  id: string;
  name: string;
  cx: number;
  cy: number;
  cz: number;
  hx: number;
  hy: number;
  hz: number;
  /** Row-major 3x3 rotation matrix (local -> world). Transpose is world -> local. */
  rot: [number, number, number, number, number, number, number, number, number];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

const NON_COLLIDABLE_TYPES = new Set([
  'spawn', 'coin', 'jump', 'hazard', 'particle', 'light', 'pointlight', 'spotlight',
  'sound', 'folder', 'script', 'localscript', 'modulescript', 'remoteevent',
  'remotefunction', 'bindableevent', 'billboardgui', 'surfacegui', 'proximityprompt',
  'highlight', 'constraint', 'weld', 'hinge', 'spring', 'rope', 'rod'
]);

export const MAX_ROOM_COLLIDERS = 4096;

function num(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

function eulerToMat3(rx: number, ry: number, rz: number): [number, number, number, number, number, number, number, number, number] {
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  const ae = cx * cz, af = cx * sz, be = sx * cz, bf = sx * sz;
  return [
    cy * cz, -cy * sz, sy,
    af + be * sy, ae - bf * sy, -sx * cy,
    bf - ae * sy, be + af * sy, cx * cy
  ];
}

export function buildColliderFromObject(raw: Record<string, unknown>): RoomWorldCollider | null {
  const type = String(raw.type ?? 'block').toLowerCase();
  if (NON_COLLIDABLE_TYPES.has(type)) return null;
  if (raw.canCollide === false || raw.collidable === false) return null;

  const pos = (raw.position && typeof raw.position === 'object' ? raw.position : null) as Record<string, unknown> | null;
  const scale = (raw.scale && typeof raw.scale === 'object' ? raw.scale : null) as Record<string, unknown> | null;
  const rotRaw = (raw.rotation && typeof raw.rotation === 'object' ? raw.rotation : null) as Record<string, unknown> | null;
  if (!pos) return null;

  const cx = num(pos.x, 0);
  const cy = num(pos.y, 0);
  const cz = num(pos.z, 0);
  const hx = Math.max(0.05, Math.abs(num(scale?.x, 1)) * 0.5);
  const hy = Math.max(0.05, Math.abs(num(scale?.y, 1)) * 0.5);
  const hz = Math.max(0.05, Math.abs(num(scale?.z, 1)) * 0.5);
  const rot = eulerToMat3(num(rotRaw?.x, 0), num(rotRaw?.y, 0), num(rotRaw?.z, 0));

  const ex = Math.abs(rot[0]) * hx + Math.abs(rot[1]) * hy + Math.abs(rot[2]) * hz;
  const ey = Math.abs(rot[3]) * hx + Math.abs(rot[4]) * hy + Math.abs(rot[5]) * hz;
  const ez = Math.abs(rot[6]) * hx + Math.abs(rot[7]) * hy + Math.abs(rot[8]) * hz;

  return {
    id: String(raw.id ?? `obj_${cx}_${cy}_${cz}`),
    name: String(raw.name ?? raw.id ?? type),
    cx, cy, cz, hx, hy, hz, rot,
    minX: cx - ex, maxX: cx + ex,
    minY: cy - ey, maxY: cy + ey,
    minZ: cz - ez, maxZ: cz + ez
  };
}

export function extractCollidersFromManifest(manifestJson: string): RoomWorldCollider[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(manifestJson);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== 'object') return [];
  const objects = Array.isArray((parsed as { objects?: unknown[] }).objects)
    ? ((parsed as { objects: unknown[] }).objects)
    : [];
  const out: RoomWorldCollider[] = [];
  for (const item of objects) {
    if (out.length >= MAX_ROOM_COLLIDERS) break;
    if (!item || typeof item !== 'object') continue;
    const col = buildColliderFromObject(item as Record<string, unknown>);
    if (col) out.push(col);
  }
  return out;
}

/** Exact ray vs OBB slab test (with optional padding for swept capsule checks). */
export function intersectRayObb(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  maxDist: number,
  c: RoomWorldCollider,
  padXZ = 0,
  padY = 0
): { t: number; nx: number; ny: number; nz: number } | null {
  const rx = ox - c.cx, ry = oy - c.cy, rz = oz - c.cz;
  const m = c.rot;
  const lo = [
    m[0] * rx + m[3] * ry + m[6] * rz,
    m[1] * rx + m[4] * ry + m[7] * rz,
    m[2] * rx + m[5] * ry + m[8] * rz
  ];
  const ld = [
    m[0] * dx + m[3] * dy + m[6] * dz,
    m[1] * dx + m[4] * dy + m[7] * dz,
    m[2] * dx + m[5] * dy + m[8] * dz
  ];
  const he = [c.hx + padXZ, c.hy + padY, c.hz + padXZ];

  let tMin = 0;
  let tMax = maxDist;
  let hitAxis = -1;
  let hitSign = 1;

  for (let i = 0; i < 3; i++) {
    if (Math.abs(ld[i]) < 1e-8) {
      if (lo[i] < -he[i] || lo[i] > he[i]) return null;
    } else {
      const inv = 1 / ld[i];
      let t1 = (-he[i] - lo[i]) * inv;
      let t2 = (he[i] - lo[i]) * inv;
      let sign = -1;
      if (t1 > t2) {
        const tmp = t1; t1 = t2; t2 = tmp;
        sign = 1;
      }
      if (t1 > tMin) {
        tMin = t1;
        hitAxis = i;
        hitSign = sign;
      }
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) return null;
    }
  }

  if (tMin < 0 || tMin > maxDist) return null;
  const lnx = hitAxis === 0 ? hitSign : 0;
  const lny = hitAxis === 1 ? hitSign : 0;
  const lnz = hitAxis === 2 ? hitSign : 0;
  return {
    t: tMin,
    nx: m[0] * lnx + m[1] * lny + m[2] * lnz,
    ny: m[3] * lnx + m[4] * lny + m[5] * lnz,
    nz: m[6] * lnx + m[7] * lny + m[8] * lnz
  };
}
