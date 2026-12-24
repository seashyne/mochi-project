// Server-side movement validation for the game room.
//
// The client reports where it thinks it is. The room decides whether that is
// possible: a player who edits their own position is corrected, not believed. This
// is the first half of server authority - the client is still the one simulating,
// but it cannot claim a position the rules do not allow.

export interface MovementLimits {
  /** Horizontal metres per second a player may cover. */
  maxSpeed: number;
  /** Vertical change allowed in one report, generous enough for a fall. */
  maxVerticalStep: number;
  /** Distance that counts as a teleport rather than movement. */
  maxTeleport: number;
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number; minY: number; maxY: number };
}

export const DEFAULT_MOVEMENT_LIMITS: MovementLimits = {
  maxSpeed: 18,
  maxVerticalStep: 40,
  maxTeleport: 25
};

/** The client broadcasts at 20 Hz; anything faster is treated as a 20 Hz step. */
const MIN_ELAPSED_MS = 50;

export type MovementRejection = 'non-finite' | 'speed' | 'teleport' | 'bounds' | 'noclip' | 'fly';

export interface PlayerAirState {
  airborneMs: number;
  lastGroundedY: number;
}

export interface PhysicsCheckWorld {
  readonly size: number;
  sweepPlayerMove(prev: { x: number; y: number; z: number }, next: { x: number; y: number; z: number }): {
    blocked: boolean;
    x: number;
    y: number;
    z: number;
  };
  hasGroundBelow(pos: { x: number; y: number; z: number }): boolean;
}

const MAX_AIRBORNE_HOVER_MS = 2600;
const MAX_UNSUPPORTED_RISE = 5.0;

/**
 * Second-stage 3D world authority check:
 *   1. Anti-Noclip: sweeps prev -> verdict against solid world OBBs.
 *   2. Anti-Fly: tracks continuous airborne time when no solid floor is below.
 */
export function applyWorldPhysicsCheck(
  world: PhysicsCheckWorld | undefined,
  previous: Point,
  verdict: MovementResult,
  elapsedMs: number,
  airState: PlayerAirState
): MovementResult {
  if (!world || world.size === 0) return verdict;

  const px = finite(previous.x) ?? 0;
  const py = finite(previous.y) ?? 0;
  const pz = finite(previous.z) ?? 0;
  const sweep = world.sweepPlayerMove({ x: px, y: py, z: pz }, { x: verdict.x, y: verdict.y, z: verdict.z });
  if (sweep.blocked) {
    return { accepted: false, x: sweep.x, y: sweep.y, z: sweep.z, reason: 'noclip' };
  }

  const dtMs = Math.max(finite(elapsedMs) ?? MIN_ELAPSED_MS, MIN_ELAPSED_MS);
  if (world.hasGroundBelow({ x: verdict.x, y: verdict.y, z: verdict.z })) {
    airState.airborneMs = 0;
    airState.lastGroundedY = verdict.y;
    return verdict;
  }

  airState.airborneMs += dtMs;
  const riseAboveGround = verdict.y - airState.lastGroundedY;
  const isRisingOrHovering = verdict.y >= py - 0.05;
  if (airState.airborneMs > MAX_AIRBORNE_HOVER_MS && isRisingOrHovering && riseAboveGround > MAX_UNSUPPORTED_RISE) {
    return {
      accepted: false,
      x: verdict.x,
      y: Math.min(verdict.y, py, airState.lastGroundedY + MAX_UNSUPPORTED_RISE),
      z: verdict.z,
      reason: 'fly'
    };
  }
  return verdict;
}

export interface MovementResult {
  accepted: boolean;
  /** The position the room will keep: the reported one, or a clamped correction. */
  x: number;
  y: number;
  z: number;
  reason?: MovementRejection;
}

interface Point {
  x?: number;
  y?: number;
  z?: number;
}

const finite = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

/**
 * Decides what to keep from a reported position. A rejected report still returns a
 * position - the clamped one - so the client can be snapped to something sane
 * instead of being left where it cheated to.
 */
export function validateMovement(
  previous: Point,
  reported: Point,
  elapsedMs: number,
  limits: MovementLimits = DEFAULT_MOVEMENT_LIMITS
): MovementResult {
  const px = finite(previous.x) ?? 0;
  const py = finite(previous.y) ?? 0;
  const pz = finite(previous.z) ?? 0;

  const nx = finite(reported.x);
  const ny = finite(reported.y);
  const nz = finite(reported.z);
  if (nx === null || ny === null || nz === null) {
    return { accepted: false, x: px, y: py, z: pz, reason: 'non-finite' };
  }

  const dt = Math.max(finite(elapsedMs) ?? MIN_ELAPSED_MS, MIN_ELAPSED_MS) / 1000;
  const dx = nx - px;
  const dz = nz - pz;
  const horizontal = Math.hypot(dx, dz);
  const vertical = Math.abs(ny - py);
  const total = Math.hypot(horizontal, vertical);

  if (total > limits.maxTeleport) {
    return { accepted: false, x: px, y: py, z: pz, reason: 'teleport' };
  }
  if (vertical > limits.maxVerticalStep) {
    return { accepted: false, x: px, y: py, z: pz, reason: 'teleport' };
  }

  const allowed = limits.maxSpeed * dt;
  if (horizontal > allowed) {
    // Keep the direction, shorten the step: a lagging client is corrected rather
    // than reset, which is the difference between a rubber band and a teleport.
    const scale = allowed / horizontal;
    return {
      accepted: false,
      x: px + dx * scale,
      y: ny,
      z: pz + dz * scale,
      reason: 'speed'
    };
  }

  const bounds = limits.bounds;
  if (
    bounds &&
    (nx < bounds.minX || nx > bounds.maxX ||
      ny < bounds.minY || ny > bounds.maxY ||
      nz < bounds.minZ || nz > bounds.maxZ)
  ) {
    const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
    return {
      accepted: false,
      x: clamp(nx, bounds.minX, bounds.maxX),
      y: clamp(ny, bounds.minY, bounds.maxY),
      z: clamp(nz, bounds.minZ, bounds.maxZ),
      reason: 'bounds'
    };
  }

  return { accepted: true, x: nx, y: ny, z: nz };
}

export interface SpawnPoint {
  x: number;
  y: number;
  z: number;
}

const RESPAWN_TOLERANCE = 8;

/**
 * Validates a client respawn request against the room's authored SpawnLocations
 * so legitimate respawns bypass delta speed limits without enabling teleports.
 */
export function resolveAuthorizedRespawn(
  spawns: readonly SpawnPoint[] | undefined,
  requested?: Point
): MovementResult {
  const pool = spawns && spawns.length > 0 ? spawns : [];
  const rx = finite(requested?.x);
  const ry = finite(requested?.y);
  const rz = finite(requested?.z);

  if (pool.length > 0) {
    if (rx !== null && ry !== null && rz !== null) {
      const matched = pool.some(
        (s) => Math.hypot(rx - s.x, rz - s.z) <= RESPAWN_TOLERANCE && Math.abs(ry - s.y) <= RESPAWN_TOLERANCE
      );
      if (matched) return { accepted: true, x: rx, y: ry, z: rz };
      return { accepted: false, x: pool[0].x, y: pool[0].y, z: pool[0].z, reason: 'teleport' };
    }
    return { accepted: true, x: pool[0].x, y: pool[0].y, z: pool[0].z };
  }

  if (
    rx !== null && ry !== null && rz !== null &&
    Math.abs(rx) <= 500 && Math.abs(rz) <= 500 && ry >= -50 && ry <= 250
  ) {
    return { accepted: true, x: rx, y: ry, z: rz };
  }
  return { accepted: false, x: 0, y: 1.5, z: 0, reason: 'teleport' };
}
