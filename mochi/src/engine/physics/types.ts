// 3D Physics Engine type definitions, shapes, and collision manifold schemas
// Clean-room deterministic 60Hz physics interfaces

export interface PhysicsVec3 {
  x: number;
  y: number;
  z: number;
}

export interface AABB {
  min: PhysicsVec3;
  max: PhysicsVec3;
}

export type BodyType = 'dynamic' | 'static' | 'kinematic';

export type ColliderShapeType = 'box' | 'sphere' | 'cylinder';

export interface BoxShape {
  type: 'box';
  halfExtents: PhysicsVec3;
}

export interface SphereShape {
  type: 'sphere';
  radius: number;
}

export interface CylinderShape {
  type: 'cylinder';
  radius: number;
  /** Optional Z semi-axis for elliptical cylinders (defaults to `radius`). */
  radiusZ?: number;
  halfHeight: number;
}

export type ColliderShape = BoxShape | SphereShape | CylinderShape;

export interface PhysicsMaterial {
  friction: number;
  restitution: number;
  density?: number;
}

export interface RigidBodyOptions {
  id?: string;
  type?: BodyType;
  position?: Partial<PhysicsVec3>;
  velocity?: Partial<PhysicsVec3>;
  /** Euler XYZ radians; oriented boxes use it for narrowphase and bounds. */
  rotation?: Partial<PhysicsVec3>;
  /** Angular velocity in rad/s around X, Y, Z. */
  angularVelocity?: Partial<PhysicsVec3>;
  angularDamping?: number;
  mass?: number;
  shape: ColliderShape;
  material?: Partial<PhysicsMaterial>;
  linearDamping?: number;
  isTrigger?: boolean;
  /** When false, raycasts ignore this body even when it collides physically. Default true. */
  canQuery?: boolean;
  /** When false, trigger / touch events do not fire for this body. Default true. */
  canTouch?: boolean;
  /**
   * When true the body stays raycastable but never blocks an actor: it is skipped
   * when the solver builds solid contact manifolds. This is how a part with
   * `canCollide: false` stays selectable without acting as a wall.
   */
  isPassThrough?: boolean;
  /** When true (e.g. Truss ladders), characters can climb vertical faces of this body. Default false. */
  isClimbable?: boolean;
  userData?: Record<string, unknown>;
}

export interface CollisionManifold {
  bodyA: RigidBodyOptions & { id: string };
  bodyB: RigidBodyOptions & { id: string };
  normal: PhysicsVec3;
  depth: number;
  contactPoint: PhysicsVec3;
}

export interface RaycastHit {
  hit: boolean;
  point: PhysicsVec3;
  normal: PhysicsVec3;
  distance: number;
  bodyId: string | null;
}

export interface TriggerEvent {
  triggerBodyId: string;
  visitorBodyId: string;
  visitorPosition: PhysicsVec3;
  type: 'enter' | 'stay' | 'exit';
}
