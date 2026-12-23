// 3D Rigid Body representation with semi-implicit Euler integration
// Supports dynamic, static, and kinematic physics bodies with custom restitution and friction

import { BodyType, ColliderShape, PhysicsMaterial, PhysicsVec3, RigidBodyOptions } from './types';
import { Vec3Math } from './math';
import { AABB, ColliderUtils } from './collider';
import { isIdentityRotation, orientedBoxAABB, rotationMatrix } from './oriented';

let nextBodyId = 1;

export class RigidBody {
  public readonly id: string;
  public type: BodyType;
  public position: PhysicsVec3;
  public prevPosition: PhysicsVec3;
  public velocity: PhysicsVec3;
  public force: PhysicsVec3;
  public mass: number;
  public invMass: number;
  public shape: ColliderShape;
  public material: PhysicsMaterial;
  public linearDamping: number;
  public isTrigger: boolean;
  public canQuery: boolean;
  public canTouch: boolean;
  /** Raycastable but never solid: skipped when the solver builds contact manifolds. */
  public isPassThrough: boolean;
  public isClimbable: boolean;
  public userData: Record<string, unknown>;
  /** Optional static triangle surface inside this body's broadphase bounds. */
  public surface?: {
    contact: (a: RigidBody, b: RigidBody) => import('./types').CollisionManifold | null;
    cast: (a: RigidBody, b: RigidBody, dt: number) => import('./convexCast').Impact | null;
    ray: (origin: PhysicsVec3, dir: PhysicsVec3, distance: number) => import('./types').RaycastHit | null;
  };
  /** Euler XYZ radians. Only box colliders use it for narrowphase orientation. */
  public rotation: PhysicsVec3;
  public angularVelocity: PhysicsVec3;
  public torque: PhysicsVec3;
  public angularDamping: number;
  public invInertia: number;

  private aabb: AABB;
  private rotationMat: number[] | null = null;

  constructor(options: RigidBodyOptions) {
    this.id = options.id || `body_${nextBodyId++}`;
    this.type = options.type || 'dynamic';
    this.position = {
      x: options.position?.x ?? 0,
      y: options.position?.y ?? 0,
      z: options.position?.z ?? 0
    };
    this.prevPosition = Vec3Math.clone(this.position);
    this.velocity = {
      x: options.velocity?.x ?? 0,
      y: options.velocity?.y ?? 0,
      z: options.velocity?.z ?? 0
    };
    this.force = { x: 0, y: 0, z: 0 };
    this.shape = options.shape;
    this.isTrigger = Boolean(options.isTrigger);
    this.canQuery = options.canQuery !== false;
    this.canTouch = options.canTouch !== false;
    this.isPassThrough = Boolean(options.isPassThrough);
    this.isClimbable = Boolean(options.isClimbable);
    this.userData = options.userData ? { ...options.userData } : {};

    // Static and kinematic bodies have 0 inverse mass (infinite effective mass)
    if (this.type === 'static' || this.type === 'kinematic') {
      this.mass = Infinity;
      this.invMass = 0;
      this.invInertia = 0;
    } else {
      this.mass = Math.max(0.001, options.mass ?? 1.0);
      this.invMass = 1 / this.mass;
      this.invInertia = 1 / (this.mass * 1.5);
    }

    this.material = {
      friction: options.material?.friction ?? 0.3,
      restitution: options.material?.restitution ?? 0.1
    };
    this.linearDamping = options.linearDamping ?? 0.02;
    this.angularDamping = options.angularDamping ?? 1.8;
    this.angularVelocity = {
      x: options.angularVelocity?.x ?? 0,
      y: options.angularVelocity?.y ?? 0,
      z: options.angularVelocity?.z ?? 0
    };
    this.torque = { x: 0, y: 0, z: 0 };
    this.rotation = {
      x: options.rotation?.x ?? 0,
      y: options.rotation?.y ?? 0,
      z: options.rotation?.z ?? 0
    };
    if ((this.shape.type === 'box' || this.shape.type === 'cylinder') && !isIdentityRotation(this.rotation)) {
      this.rotationMat = rotationMatrix(this.rotation);
    }
    this.aabb = this.computeAABB();
  }

  public applyForce(f: PhysicsVec3): void {
    if (this.type !== 'dynamic') return;
    this.force.x += f.x;
    this.force.y += f.y;
    this.force.z += f.z;
  }

  public applyImpulse(impulse: PhysicsVec3): void {
    if (this.type !== 'dynamic') return;
    this.velocity.x += impulse.x * this.invMass;
    this.velocity.y += impulse.y * this.invMass;
    this.velocity.z += impulse.z * this.invMass;
  }

  public applyTorque(t: PhysicsVec3): void {
    if (this.type !== 'dynamic') return;
    this.torque.x += t.x;
    this.torque.y += t.y;
    this.torque.z += t.z;
  }

  public applyAngularImpulse(imp: PhysicsVec3): void {
    if (this.type !== 'dynamic') return;
    this.angularVelocity.x += imp.x * this.invInertia;
    this.angularVelocity.y += imp.y * this.invInertia;
    this.angularVelocity.z += imp.z * this.invInertia;
  }

  public setVelocity(x: number, y: number, z: number): void {
    this.velocity.x = x;
    this.velocity.y = y;
    this.velocity.z = z;
  }

  public setPosition(x: number, y: number, z: number): void {
    this.position.x = x;
    this.position.y = y;
    this.position.z = z;
    this.prevPosition = Vec3Math.clone(this.position);
    this.updateAABB();
  }

  public updateAABB(): void {
    this.aabb = this.computeAABB();
  }

  /** Replaces the collider orientation and refreshes the world bounds. */
  public setRotation(x: number, y: number, z: number): void {
    this.rotation.x = x;
    this.rotation.y = y;
    this.rotation.z = z;
    this.rotationMat =
      (this.shape.type === 'box' || this.shape.type === 'cylinder') && !isIdentityRotation(this.rotation)
        ? rotationMatrix(this.rotation)
        : null;
    this.updateAABB();
  }

  public get isOriented(): boolean {
    return this.rotationMat !== null;
  }

  public getRotationMatrix(): number[] | null {
    return this.rotationMat;
  }

  private computeAABB(): AABB {
    if (this.rotationMat && this.shape.type === 'box') {
      return orientedBoxAABB(this.shape.halfExtents, this.position, this.rotationMat);
    }
    if (this.rotationMat && this.shape.type === 'cylinder') {
      return orientedBoxAABB(
        { x: this.shape.radius, y: this.shape.halfHeight, z: this.shape.radiusZ ?? this.shape.radius },
        this.position,
        this.rotationMat
      );
    }
    return ColliderUtils.computeAABB(this.shape, this.position);
  }

  public getAABB(): AABB {
    return this.aabb;
  }

  public integrateVelocity(dt: number, gravity: PhysicsVec3, finalStep = true): void {
    if (this.type !== 'dynamic') return;

    // Apply gravity acceleration
    this.velocity.x += (this.force.x * this.invMass + gravity.x) * dt;
    this.velocity.y += (this.force.y * this.invMass + gravity.y) * dt;
    this.velocity.z += (this.force.z * this.invMass + gravity.z) * dt;

    // Apply linear damping
    const dampingFactor = Math.max(0, 1 - this.linearDamping * dt);
    this.velocity.x *= dampingFactor;
    this.velocity.y *= dampingFactor;
    this.velocity.z *= dampingFactor;

    // Integrate torque and angular damping
    this.angularVelocity.x += this.torque.x * this.invInertia * dt;
    this.angularVelocity.y += this.torque.y * this.invInertia * dt;
    this.angularVelocity.z += this.torque.z * this.invInertia * dt;
    const angDamp = Math.max(0, 1 - this.angularDamping * dt);
    this.angularVelocity.x *= angDamp;
    this.angularVelocity.y *= angDamp;
    this.angularVelocity.z *= angDamp;
    // External loads act for the entire world tick, including every substep.
    if (finalStep) {
      this.force.x = this.force.y = this.force.z = 0;
      this.torque.x = this.torque.y = this.torque.z = 0;
    }
  }

  public integratePosition(dt: number, firstStep = true): void {
    if (this.type === 'static') return;

    if (firstStep) this.prevPosition = Vec3Math.clone(this.position);
    this.position.x += this.velocity.x * dt;
    this.position.y += this.velocity.y * dt;
    this.position.z += this.velocity.z * dt;
    if (
      Math.abs(this.angularVelocity.x) > 1e-6 ||
      Math.abs(this.angularVelocity.y) > 1e-6 ||
      Math.abs(this.angularVelocity.z) > 1e-6
    ) {
      this.setRotation(
        this.rotation.x + this.angularVelocity.x * dt,
        this.rotation.y + this.angularVelocity.y * dt,
        this.rotation.z + this.angularVelocity.z * dt
      );
    } else {
      this.updateAABB();
    }
  }

  public interpolatePosition(alpha: number): PhysicsVec3 {
    return Vec3Math.lerp(this.prevPosition, this.position, alpha);
  }
}
