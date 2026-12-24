// Character surface interaction helpers: material friction grip curve,
// high-elasticity rebound calculation, and Truss ladder climbing physics.

import { PhysicsVec3 } from './types';
import { RigidBody } from './body';
import { PhysicsWorld } from './world';

export interface GroundAccelRates {
  accel: number;
  brake: number;
}

export interface ClimbProbeHit {
  bodyId: string;
  normal: PhysicsVec3;
  distance: number;
}

export interface ClimbState {
  active: boolean;
  normal: PhysicsVec3 | null;
  cooldown: number;
  lastVerticalDir: number;
}

export interface ClimbStepParams {
  world: PhysicsWorld;
  body: RigidBody;
  state: ClimbState;
  moveAxes: { x: number; y: number };
  targetVx: number;
  targetVz: number;
  facingAngle: number;
  wantsJump: boolean;
  isGrounded: boolean;
  jumpVelocity: number;
  walkSpeed: number;
  halfHeight: number;
  horizontalRadius: number;
  dt: number;
}

export interface ClimbStepResult {
  climbing: boolean;
  facingAngle: number;
  jumpedOff: boolean;
}

const CLIMB_UP_SPEED = 6.0;
const CLIMB_DOWN_SPEED = 5.0;
const MIN_BOUNCE_RESTITUTION = 0.35;
const MIN_BOUNCE_IMPACT_SPEED = 2.0;
const MIN_BOUNCE_REBOUND = 2.2;
const MAX_BOUNCE_SPEED = 28.0;

/** Maps surface friction (0..2) onto character horizontal acceleration and braking rates. */
export function computeGroundAccelRates(friction: number): GroundAccelRates {
  const f = Math.max(0, Math.min(2, Number.isFinite(friction) ? friction : 0.5));
  if (f < 0.3) {
    const t = f / 0.3;
    const curve = t * t;
    return {
      accel: 2.0 + 16.0 * curve,
      brake: 0.8 + 23.2 * curve
    };
  }
  if (f <= 0.5) {
    return { accel: 18.0, brake: 24.0 };
  }
  const u = (f - 0.5) / 1.5;
  return {
    accel: 18.0 + 14.0 * u,
    brake: 24.0 + 20.0 * u
  };
}

/** Computes upward rebound speed when landing on a high-elasticity surface, or null to settle. */
export function computeBounceVelocityY(impactSpeedY: number, restitution: number): number | null {
  if (!Number.isFinite(restitution) || restitution < MIN_BOUNCE_RESTITUTION) return null;
  if (!Number.isFinite(impactSpeedY) || impactSpeedY < MIN_BOUNCE_IMPACT_SPEED) return null;
  const r = Math.min(1, restitution);
  const rebound = impactSpeedY * r;
  if (rebound < MIN_BOUNCE_REBOUND) return null;
  return Math.min(MAX_BOUNCE_SPEED, rebound);
}

/** Casts 3 horizontal rays (shin, waist, chest) to detect an adjacent climbable Truss surface. */
export function probeClimbableTruss(
  world: PhysicsWorld,
  body: RigidBody,
  dirX: number,
  dirZ: number,
  halfHeight: number,
  horizontalRadius: number
): ClimbProbeHit | null {
  const len = Math.hypot(dirX, dirZ);
  if (len < 1e-4) return null;
  const nx = dirX / len;
  const nz = dirZ / len;
  const pos = body.position;
  const recess = 0.05;
  const ox = pos.x - nx * recess;
  const oz = pos.z - nz * recess;
  const maxDist = horizontalRadius + 0.42 + recess;
  const dir = { x: nx, y: 0, z: nz };

  const rays = [
    { origin: { x: ox, y: pos.y, z: oz }, direction: dir, maxDistance: maxDist },
    { origin: { x: ox, y: pos.y + halfHeight * 0.55, z: oz }, direction: dir, maxDistance: maxDist },
    { origin: { x: ox, y: pos.y - halfHeight * 0.35, z: oz }, direction: dir, maxDistance: maxDist }
  ];

  const hits = world.raycastBatch(rays, { ignoreBodyId: body.id, ignorePassThrough: true });
  let best: ClimbProbeHit | null = null;
  for (const hit of hits) {
    if (!hit.hit || !hit.bodyId || hit.bodyId === body.id) continue;
    if (Math.abs(hit.normal.y) >= 0.5) continue;
    const hitBody = world.getBody(hit.bodyId);
    if (!hitBody?.isClimbable) continue;
    const nLen = Math.hypot(hit.normal.x, hit.normal.z);
    if (nLen < 1e-4) continue;
    if (!best || hit.distance < best.distance) {
      best = {
        bodyId: hit.bodyId,
        normal: { x: hit.normal.x / nLen, y: 0, z: hit.normal.z / nLen },
        distance: hit.distance
      };
    }
  }
  return best;
}

/** Steps Truss climbing state: latch, climb up/down, rung hold, top-out mantle, and jump-off. */
export function stepTrussClimbing(params: ClimbStepParams): ClimbStepResult {
  const {
    world, body, state, moveAxes, targetVx, targetVz, facingAngle,
    wantsJump, isGrounded, jumpVelocity, walkSpeed, halfHeight, horizontalRadius, dt
  } = params;

  state.cooldown = Math.max(0, state.cooldown - dt);
  if (state.cooldown > 0) {
    state.active = false;
    state.normal = null;
    state.lastVerticalDir = 0;
    return { climbing: false, facingAngle, jumpedOff: false };
  }

  let probeX: number;
  let probeZ: number;
  if (state.active && state.normal) {
    probeX = -state.normal.x;
    probeZ = -state.normal.z;
  } else if (targetVx !== 0 || targetVz !== 0) {
    probeX = targetVx;
    probeZ = targetVz;
  } else {
    probeX = Math.sin(facingAngle);
    probeZ = Math.cos(facingAngle);
  }

  const hit = probeClimbableTruss(world, body, probeX, probeZ, halfHeight, horizontalRadius);
  if (!hit) {
    if (state.active && state.normal && state.lastVerticalDir > 0 && moveAxes.y > 0.1) {
      body.velocity.y = Math.max(body.velocity.y, 5.5);
      body.velocity.x = -state.normal.x * 3.5;
      body.velocity.z = -state.normal.z * 3.5;
    }
    state.active = false;
    state.normal = null;
    state.lastVerticalDir = 0;
    return { climbing: false, facingAngle, jumpedOff: false };
  }

  if (!state.active) {
    const movingInto = targetVx * -hit.normal.x + targetVz * -hit.normal.z;
    const shouldLatch = movingInto > 0.5 || (!isGrounded && moveAxes.y >= 0 && body.velocity.y <= 4.0);
    if (!shouldLatch) {
      return { climbing: false, facingAngle, jumpedOff: false };
    }
  } else if (isGrounded && moveAxes.y < -0.1) {
    state.active = false;
    state.normal = null;
    state.lastVerticalDir = 0;
    return { climbing: false, facingAngle, jumpedOff: false };
  }

  state.active = true;
  state.normal = hit.normal;

  if (wantsJump) {
    body.velocity.y = jumpVelocity * 0.9;
    body.velocity.x = hit.normal.x * 5.0;
    body.velocity.z = hit.normal.z * 5.0;
    state.active = false;
    state.normal = null;
    state.cooldown = 0.25;
    state.lastVerticalDir = 0;
    return {
      climbing: false,
      facingAngle: Math.atan2(hit.normal.x, hit.normal.z),
      jumpedOff: true
    };
  }

  const climbSpeed = moveAxes.y > 0.1 ? CLIMB_UP_SPEED : moveAxes.y < -0.1 ? -CLIMB_DOWN_SPEED : 0;
  state.lastVerticalDir = moveAxes.y > 0.1 ? 1 : moveAxes.y < -0.1 ? -1 : 0;
  body.velocity.y = climbSpeed - world.gravity.y * dt;

  const tx = -hit.normal.z;
  const tz = hit.normal.x;
  const maxStrafe = walkSpeed * 0.5;
  const along = Math.max(-maxStrafe, Math.min(maxStrafe, targetVx * tx + targetVz * tz));
  const stick = climbSpeed !== 0 ? 0.6 : 0;
  body.velocity.x = tx * along - hit.normal.x * stick;
  body.velocity.z = tz * along - hit.normal.z * stick;

  return {
    climbing: true,
    facingAngle: Math.atan2(-hit.normal.x, -hit.normal.z),
    jumpedOff: false
  };
}

export function computeCameraRelativeVelocity(
  input: { forward: number; strafe: number },
  cameraYawRadians: number,
  moveSpeed = 7.5
): { vx: number; vz: number; facingAngle: number } {
  const sinYaw = Math.sin(cameraYawRadians);
  const cosYaw = Math.cos(cameraYawRadians);

  // Three.js right-handed space: Forward = (sinYaw, 0, cosYaw), Screen-Right = (-cosYaw, 0, sinYaw).
  // Strafe +1 (D / Right) moves along Screen-Right; Strafe -1 (A / Left) moves along Screen-Left.
  const worldX = input.forward * sinYaw - input.strafe * cosYaw;
  const worldZ = input.forward * cosYaw + input.strafe * sinYaw;

  const length = Math.hypot(worldX, worldZ);
  if (!(length > 0) || !Number.isFinite(length)) {
    return { vx: 0, vz: 0, facingAngle: 0 };
  }

  // Keep light stick input proportional and cap diagonal input at full speed.
  const scale = moveSpeed / Math.max(1, length);
  const vx = worldX * scale;
  const vz = worldZ * scale;
  const facingAngle = Math.atan2(worldX, worldZ);

  return { vx, vz, facingAngle };
}
