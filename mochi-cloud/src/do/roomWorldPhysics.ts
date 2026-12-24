// Server-authoritative 3D spatial collider index for GameRoomDO.
// Indexes published OBB colliders in a 2D spatial hash grid for O(1) cell lookup
// and provides swept anti-noclip checks, ground probes, raycasts, and radius queries.

import {
  buildColliderFromObject,
  extractCollidersFromManifest,
  intersectRayObb,
  MAX_ROOM_COLLIDERS,
  type RoomWorldCollider,
  type Vec3
} from './roomObbMath';

export { buildColliderFromObject, extractCollidersFromManifest };
export type { RoomWorldCollider, Vec3 };

export interface ServerRaycastHit {
  objectId: string;
  objectName: string;
  distance: number;
  position: Vec3;
  normal: Vec3;
}

export interface SweepResult {
  blocked: boolean;
  hitObjectId?: string;
  x: number;
  y: number;
  z: number;
}

const CELL_SIZE = 8;
const PLAYER_RADIUS = 0.42;
const PLAYER_HALF_HEIGHT = 0.9;

export class RoomWorldPhysics {
  private readonly colliders = new Map<string, RoomWorldCollider>();
  private readonly grid = new Map<string, Set<string>>();

  public get size(): number {
    return this.colliders.size;
  }

  public has(id: string): boolean {
    return this.colliders.has(id);
  }

  public load(items: readonly RoomWorldCollider[]): void {
    this.colliders.clear();
    this.grid.clear();
    for (const col of items) this.upsert(col);
  }

  public upsert(col: RoomWorldCollider): void {
    if (this.colliders.has(col.id)) this.remove(col.id);
    if (this.colliders.size >= MAX_ROOM_COLLIDERS) return;
    this.colliders.set(col.id, col);
    this.forEachCell(col.minX, col.maxX, col.minZ, col.maxZ, (key) => {
      let bucket = this.grid.get(key);
      if (!bucket) {
        bucket = new Set();
        this.grid.set(key, bucket);
      }
      bucket.add(col.id);
    });
  }

  public remove(id: string): void {
    const existing = this.colliders.get(id);
    if (!existing) return;
    this.colliders.delete(id);
    this.forEachCell(existing.minX, existing.maxX, existing.minZ, existing.maxZ, (key) => {
      const bucket = this.grid.get(key);
      if (!bucket) return;
      bucket.delete(id);
      if (bucket.size === 0) this.grid.delete(key);
    });
  }

  private forEachCell(minX: number, maxX: number, minZ: number, maxZ: number, fn: (key: string) => void): void {
    const x0 = Math.floor(minX / CELL_SIZE), x1 = Math.floor(maxX / CELL_SIZE);
    const z0 = Math.floor(minZ / CELL_SIZE), z1 = Math.floor(maxZ / CELL_SIZE);
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) fn(`${x},${z}`);
    }
  }

  private queryAabb(minX: number, maxX: number, minZ: number, maxZ: number): RoomWorldCollider[] {
    const seen = new Set<string>();
    const out: RoomWorldCollider[] = [];
    this.forEachCell(minX, maxX, minZ, maxZ, (key) => {
      const bucket = this.grid.get(key);
      if (!bucket) return;
      for (const id of bucket) {
        if (seen.has(id)) continue;
        seen.add(id);
        const col = this.colliders.get(id);
        if (col) out.push(col);
      }
    });
    return out;
  }

  /** Sweeps player torso center from prev -> next to prevent walking/dashing through solid walls. */
  public sweepPlayerMove(prev: Vec3, next: Vec3, radius = PLAYER_RADIUS): SweepResult {
    if (this.colliders.size === 0) return { blocked: false, x: next.x, y: next.y, z: next.z };
    const dx = next.x - prev.x, dy = next.y - prev.y, dz = next.z - prev.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 1e-4) return { blocked: false, x: next.x, y: next.y, z: next.z };

    const startY = prev.y + 0.1;
    const candidates = this.queryAabb(
      Math.min(prev.x, next.x) - radius - 0.5,
      Math.max(prev.x, next.x) + radius + 0.5,
      Math.min(prev.z, next.z) - radius - 0.5,
      Math.max(prev.z, next.z) + radius + 0.5
    );

    const inv = 1 / dist;
    const dirX = dx * inv, dirY = dy * inv, dirZ = dz * inv;
    let bestT = Infinity;
    let bestCol: RoomWorldCollider | null = null;

    for (const col of candidates) {
      if (col.maxY <= Math.min(prev.y, next.y) - 0.45) continue;
      const hit = intersectRayObb(prev.x, startY, prev.z, dirX, dirY, dirZ, dist, col, radius * 0.72, 0.35);
      if (hit && hit.t > 0.01 && hit.t < bestT) {
        bestT = hit.t;
        bestCol = col;
      }
    }

    if (!bestCol) return { blocked: false, x: next.x, y: next.y, z: next.z };
    const safeT = Math.max(0, bestT - 0.06);
    return {
      blocked: true,
      hitObjectId: bestCol.id,
      x: prev.x + dirX * safeT,
      y: prev.y + dirY * safeT,
      z: prev.z + dirZ * safeT
    };
  }

  /** Probes directly beneath the player for any solid ground/platform support. */
  public hasGroundBelow(pos: Vec3, probeDist = 2.6, radius = PLAYER_RADIUS): boolean {
    if (this.colliders.size === 0) return true;
    const candidates = this.queryAabb(pos.x - radius - 1, pos.x + radius + 1, pos.z - radius - 1, pos.z + radius + 1);
    for (const col of candidates) {
      if (col.minY > pos.y + 0.5 || col.maxY < pos.y - probeDist - PLAYER_HALF_HEIGHT) continue;
      if (intersectRayObb(pos.x, pos.y + 0.25, pos.z, 0, -1, 0, probeDist + PLAYER_HALF_HEIGHT, col, radius, 0.05)) {
        return true;
      }
    }
    return false;
  }

  /** Authoritative server-side 3D raycast exposed to Server Lua Workspace:Raycast(). */
  public raycast(origin: Vec3, direction: Vec3, maxDistance = 500, ignoreIds?: ReadonlySet<string>): ServerRaycastHit | null {
    const len = Math.hypot(direction.x, direction.y, direction.z);
    if (len < 1e-6 || !Number.isFinite(len)) return null;
    const clampedDist = Math.min(Math.max(0.01, maxDistance), 2000);
    const dx = direction.x / len, dy = direction.y / len, dz = direction.z / len;
    const endX = origin.x + dx * clampedDist, endZ = origin.z + dz * clampedDist;
    const candidates = this.queryAabb(
      Math.min(origin.x, endX) - 1,
      Math.max(origin.x, endX) + 1,
      Math.min(origin.z, endZ) - 1,
      Math.max(origin.z, endZ) + 1
    );

    let best: ServerRaycastHit | null = null;
    for (const col of candidates) {
      if (ignoreIds?.has(col.id)) continue;
      const hit = intersectRayObb(origin.x, origin.y, origin.z, dx, dy, dz, clampedDist, col);
      if (hit && (!best || hit.t < best.distance)) {
        best = {
          objectId: col.id,
          objectName: col.name,
          distance: hit.t,
          position: { x: origin.x + dx * hit.t, y: origin.y + dy * hit.t, z: origin.z + dz * hit.t },
          normal: { x: hit.nx, y: hit.ny, z: hit.nz }
        };
      }
    }
    return best;
  }

  /** Spatial overlap query for Server Lua Workspace:GetPartsInRadius(center, radius). */
  public queryRadius(center: Vec3, radius: number): Array<{ id: string; name: string; position: Vec3; size: Vec3 }> {
    const r = Math.min(Math.max(0.1, radius), 250);
    const candidates = this.queryAabb(center.x - r, center.x + r, center.z - r, center.z + r);
    const out: Array<{ id: string; name: string; position: Vec3; size: Vec3 }> = [];
    for (const col of candidates) {
      const cx = Math.max(col.minX, Math.min(center.x, col.maxX));
      const cy = Math.max(col.minY, Math.min(center.y, col.maxY));
      const cz = Math.max(col.minZ, Math.min(center.z, col.maxZ));
      if (Math.hypot(center.x - cx, center.y - cy, center.z - cz) <= r) {
        out.push({
          id: col.id,
          name: col.name,
          position: { x: col.cx, y: col.cy, z: col.cz },
          size: { x: col.hx * 2, y: col.hy * 2, z: col.hz * 2 }
        });
      }
    }
    return out;
  }
}
