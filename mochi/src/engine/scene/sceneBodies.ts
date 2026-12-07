// Collider factory for streamed world objects. Body ids carry a type prefix so the
// runtime can map a physics trigger back to the object that owns it.

import * as THREE from 'three';
import { RigidBody } from '../physics';
import { StudioMaterial, StudioObject } from '../studio/types';

const BODY_ID_PREFIX = /^(physics_|trigger_|coin_)/;

export interface ResolvedPartPhysics {
  friction: number;
  restitution: number;
  canTouch: boolean;
  isClimbable: boolean;
}

export function physicsBodyId(obj: StudioObject): string {
  return `physics_${obj.id}`;
}

export function triggerBodyId(obj: StudioObject): string {
  return `trigger_${obj.id}`;
}

export function coinBodyId(obj: StudioObject): string {
  return `coin_${obj.id}`;
}

/** Strips the prefix added by the loader to recover the owning object id. */
export function objectIdFromBodyId(bodyId: string): string {
  return bodyId.replace(BODY_ID_PREFIX, '');
}

/** Default surface friction per procedural material when no explicit friction override is set. */
export function defaultMaterialFriction(material?: StudioMaterial): number {
  switch (material) {
    case 'ice':
      return 0.04;
    case 'force_field':
      return 0.15;
    case 'glass':
      return 0.18;
    case 'marble':
      return 0.25;
    case 'smooth_plastic':
      return 0.35;
    case 'metal':
    case 'diamond_plate':
      return 0.38;
    case 'wood':
    case 'wood_planks':
      return 0.58;
    case 'concrete':
    case 'brick':
    case 'cobblestone':
    case 'slate':
      return 0.72;
    default:
      return 0.5;
  }
}

/**
 * How a part contributes to the physics world.
 *
 * `solid` is the default. A part with `canCollide: false` is pass-through: it must
 * not block or push an actor, but it stays raycastable so selection and
 * `world:Raycast` can still find it. Only a part that is both non-colliding and
 * non-queryable is fully inert and contributes no body at all.
 */
export type PartColliderMode = 'solid' | 'pass-through' | 'inert';

export function partColliderMode(obj: StudioObject): PartColliderMode {
  if (obj.canCollide !== false) return 'solid';
  return obj.canQuery === false ? 'inert' : 'pass-through';
}

/** Resolves runtime physics surface properties (friction, restitution, canTouch, climbable) for a part. */
export function resolvePartPhysicsProps(obj: StudioObject): ResolvedPartPhysics {
  const friction =
    typeof obj.friction === 'number' && Number.isFinite(obj.friction)
      ? Math.max(0, Math.min(2, obj.friction))
      : defaultMaterialFriction(obj.material);
  const restitution =
    typeof obj.elasticity === 'number' && Number.isFinite(obj.elasticity)
      ? Math.max(0, Math.min(1, obj.elasticity))
      : 0.1;
  const hasClimbTag = Boolean(obj.tags?.some((t) => t.toLowerCase() === 'climbable'));
  return {
    friction,
    restitution,
    canTouch: obj.canTouch !== false,
    isClimbable: obj.type === 'truss' || hasClimbTag
  };
}

/** Computes a thin oriented box aligned along a wedge/ramp hypotenuse so characters walk the slope. */
export function computeRampSlopeCollider(obj: StudioObject): {
  halfExtents: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
} {
  const sx = Math.max(0.1, Math.abs(obj.scale.x));
  const sy = Math.max(0.1, Math.abs(obj.scale.y));
  const sz = Math.max(0.1, Math.abs(obj.scale.z));
  const slopeLength = Math.hypot(sx, sy);
  const tilt = Math.atan2(sy, sx);

  const quaternion = new THREE.Quaternion()
    .setFromEuler(new THREE.Euler(obj.rotation.x, obj.rotation.y, obj.rotation.z, 'XYZ'))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), tilt));
  const euler = new THREE.Euler().setFromQuaternion(quaternion, 'XYZ');

  return {
    halfExtents: { x: Math.max(0.05, slopeLength / 2), y: 0.15, z: Math.max(0.05, sz / 2) },
    rotation: { x: euler.x, y: euler.y, z: euler.z }
  };
}

export type BodyIdStrategy = 'prefixed' | 'raw';

function halfExtents(obj: StudioObject) {
  return {
    x: Math.max(0.1, Math.abs(obj.scale.x) / 2),
    y: Math.max(0.1, Math.abs(obj.scale.y) / 2),
    z: Math.max(0.1, Math.abs(obj.scale.z) / 2)
  };
}

function bodyIdFor(obj: StudioObject, kind: 'physics' | 'trigger' | 'coin', strategy: BodyIdStrategy): string {
  if (strategy === 'raw') return obj.id;
  if (kind === 'trigger') return triggerBodyId(obj);
  if (kind === 'coin') return coinBodyId(obj);
  return physicsBodyId(obj);
}

/**
 * Unified collider builder shared by Player Runtime (`prefixed`) and Playtest (`raw`).
 * Returns `null` for non-physical types and `inert` parts (`canCollide: false, canQuery: false`).
 */
export function buildPartRigidBody(obj: StudioObject, idStrategy: BodyIdStrategy): RigidBody | null {
  const mode = partColliderMode(obj);
  if (mode === 'inert') return null;

  const phys = resolvePartPhysicsProps(obj);
  const isPassThrough = mode === 'pass-through';
  const base = {
    position: { x: obj.position.x, y: obj.position.y, z: obj.position.z },
    rotation: { x: obj.rotation.x, y: obj.rotation.y, z: obj.rotation.z },
    canQuery: obj.canQuery !== false,
    isPassThrough,
    isClimbable: phys.isClimbable,
    material: { friction: phys.friction, restitution: phys.restitution }
  };

  switch (obj.type) {
    case 'spawn':
      return new RigidBody({
        ...base,
        id: bodyIdFor(obj, 'physics', idStrategy),
        type: 'static',
        shape: {
          type: 'cylinder',
          radius: Math.max(0.1, Math.abs(obj.scale.x) / 2),
          radiusZ: Math.max(0.1, Math.abs(obj.scale.z) / 2),
          halfHeight: Math.max(0.1, Math.abs(obj.scale.y) / 2)
        },
        canTouch: isPassThrough ? false : phys.canTouch
      });
    case 'platform':
      return new RigidBody({
        ...base,
        id: bodyIdFor(obj, 'physics', idStrategy),
        type: 'kinematic',
        shape: { type: 'box', halfExtents: halfExtents(obj) },
        canTouch: isPassThrough ? false : phys.canTouch
      });
    case 'block':
    case 'corner_wedge':
    case 'truss':
    case 'seat':
    case 'vehicle_seat': {
      const dynamic = obj.anchored === false;
      return new RigidBody({
        ...base,
        id: bodyIdFor(obj, 'physics', idStrategy),
        type: dynamic ? 'dynamic' : 'static',
        mass: dynamic ? Math.max(0.2, Math.abs(obj.scale.x * obj.scale.y * obj.scale.z)) : undefined,
        shape: { type: 'box', halfExtents: halfExtents(obj) },
        canTouch: isPassThrough ? false : phys.canTouch
      });
    }
    case 'ramp': {
      const slope = computeRampSlopeCollider(obj);
      return new RigidBody({
        ...base,
        id: bodyIdFor(obj, 'physics', idStrategy),
        type: 'static',
        rotation: slope.rotation,
        shape: { type: 'box', halfExtents: slope.halfExtents },
        canTouch: isPassThrough ? false : phys.canTouch
      });
    }
    case 'sphere': {
      const dynamic = obj.anchored === false;
      return new RigidBody({
        ...base,
        id: bodyIdFor(obj, 'physics', idStrategy),
        type: dynamic ? 'dynamic' : 'static',
        mass: dynamic ? Math.max(0.2, Math.abs(obj.scale.x * obj.scale.y * obj.scale.z)) : undefined,
        shape: {
          type: 'sphere',
          radius: Math.max(0.1, Math.max(Math.abs(obj.scale.x), Math.abs(obj.scale.y), Math.abs(obj.scale.z)) / 2)
        },
        canTouch: isPassThrough ? false : phys.canTouch
      });
    }
    case 'cylinder': {
      const dynamic = obj.anchored === false;
      return new RigidBody({
        ...base,
        id: bodyIdFor(obj, 'physics', idStrategy),
        type: dynamic ? 'dynamic' : 'static',
        mass: dynamic ? Math.max(0.2, Math.abs(obj.scale.x * obj.scale.y * obj.scale.z)) : undefined,
        shape: {
          type: 'cylinder',
          radius: Math.max(0.1, Math.abs(obj.scale.x) / 2),
          radiusZ: Math.max(0.1, Math.abs(obj.scale.z) / 2),
          halfHeight: Math.max(0.1, Math.abs(obj.scale.y) / 2)
        },
        canTouch: isPassThrough ? false : phys.canTouch
      });
    }
    case 'jump_pad':
    case 'hazard':
      return new RigidBody({
        ...base,
        id: bodyIdFor(obj, 'trigger', idStrategy),
        type: 'static',
        isTrigger: true,
        shape: { type: 'box', halfExtents: halfExtents(obj) },
        canTouch: phys.canTouch
      });
    case 'coin':
      return new RigidBody({
        ...base,
        id: bodyIdFor(obj, 'coin', idStrategy),
        type: 'static',
        isTrigger: true,
        shape: { type: 'sphere', radius: Math.max(0.5, Math.abs(obj.scale.x) * 0.6) },
        canTouch: phys.canTouch
      });
    default:
      return null;
  }
}

/** Returns the collider a world object contributes, or null when it has none. */
export function createObjectBody(obj: StudioObject): RigidBody | null {
  return buildPartRigidBody(obj, 'prefixed');
}
