// 3D Physics World: rigid bodies, iterative contact solving, triggers, ray queries.
import { advanceContinuous, type CcdMode } from './continuous';

import { CollisionManifold, PhysicsVec3, RaycastHit, TriggerEvent } from './types';
import { sweptMove } from './sweptMove';
import { solveJointMotion } from './constraintMotion';
import { computeSubSteps } from './substeps';
import { RigidBody } from './body';
import { ColliderUtils } from './collider';
import { CollisionDetector } from './collision';
import { Vec3Math } from './math';
import { SpatialHash } from './spatialHash';
import { ConstraintSolver, PhysicsConstraint } from './constraints';
import { TriggerTracker } from './triggerTracker';
import { RaycastOptions, raycastBatchTs, raycastSingleTs } from './raycastFilter';
import { WasmSpatialIndex, type BatchRayQuery } from './wasmBroadphase';
import { resolveVelocityContactTs, solveVelocityContactsWasm } from './wasmSolver';

export type { RaycastOptions } from './raycastFilter';
export type { BatchRayQuery } from './wasmBroadphase';
export type TriggerListener = (event: TriggerEvent) => void;

export class PhysicsWorld {
  public gravity: PhysicsVec3;

  /** Velocity solver passes per step. Higher values stabilise stacks and piles. */
  public solverIterations = 10;
  /** Positional passes; each one re-derives depth so contacts converge. */
  public positionIterations = 3;
  /** Constraint passes per substep; >= 4 auto-routes 16+ joints to Rust/WASM. */
  public constraintIterations = 1;
  /** Impacts slower than this (m/s) do not bounce, which removes resting jitter. */
  public restitutionThreshold = 0.75;
  /** Penetration left untouched so contacts stay warm instead of oscillating. */
  public linearSlop = 0.005;
  /** Fraction of the remaining penetration corrected per step. */
  public baumgarte = 0.8;
  /** A body may travel at most this far (metres) inside one substep. */
  public maxSubStepDistance = 0.25;
  public maxSubSteps = 16;
  /** Auto casts fast movers. Always also casts slow and grazing trajectories. */
  public ccdMode: CcdMode = 'auto';

  private bodies: Map<string, RigidBody> = new Map();
  private triggerListeners: Set<TriggerListener> = new Set();
  private pendingTouches = new Set<string>();
  private triggers = new TriggerTracker();
  private constraintSolver = new ConstraintSolver();
  private broadphase = new SpatialHash();
  private wasmBroadphase = new WasmSpatialIndex();
  /** Set false to force the pure TypeScript SpatialHash (tests & benchmarks). */
  public useWasmBroadphase = true;
  /** When false, rigid bodies tagged `userData.isPlayer === true` pass through each other. */
  public allowPlayerCollisions = true;
  private bodyOrder = new Map<string, number>();
  private cachedList: RigidBody[] | null = null;

  constructor(gravity: PhysicsVec3 = { x: 0, y: -18.0, z: 0 }) {
    this.gravity = { ...gravity };
  }

  public addBody(body: RigidBody): RigidBody {
    this.bodies.set(body.id, body);
    this.cachedList = null;
    return body;
  }

  public removeBody(id: string): void {
    this.bodies.delete(id);
    for (const key of this.pendingTouches) {
      if (key.startsWith(id + '__') || key.endsWith('__' + id)) this.pendingTouches.delete(key);
    }
    this.cachedList = null;
  }

  public getBody(id: string): RigidBody | undefined {
    return this.bodies.get(id);
  }

  public getAllBodies(): RigidBody[] {
    return Array.from(this.bodies.values());
  }

  public onTrigger(listener: TriggerListener): () => void {
    this.triggerListeners.add(listener);
    return () => this.triggerListeners.delete(listener);
  }

  public addConstraint(constraint: PhysicsConstraint): void {
    this.constraintSolver.add(constraint);
  }

  public removeConstraint(id: string): void {
    this.constraintSolver.remove(id);
  }

  public clearConstraints(): void {
    this.constraintSolver.clear();
  }

  public getConstraints(): PhysicsConstraint[] {
    return this.constraintSolver.list();
  }

  public clear(): void {
    this.bodies.clear();
    this.bodyOrder.clear();
    this.cachedList = null;
    this.pendingTouches.clear();
    this.triggers.clear();
    this.constraintSolver.clear();
    this.triggerListeners.clear();
    this.broadphase.clear();
    this.wasmBroadphase.dispose();
  }

  /** Clip a scripted displacement at the first obstacle. Returns the fraction travelled. */
  public moveSwept(body: RigidBody, delta: PhysicsVec3, ignoreBodyId?: string): number {
    return sweptMove(body, delta, this.list(), ignoreBodyId, this.allowPlayerCollisions, this.pendingTouches);
  }

  public step(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0) return;
    this.constraintSolver.captureAnchors(this.bodies);
    const steps = computeSubSteps(this.bodies.values(), dt, this.gravity, this.maxSubSteps, this.maxSubStepDistance);
    const h = dt / steps;
    const overlaps = this.pendingTouches;
    this.pendingTouches = new Set<string>();

    for (let i = 0; i < steps; i++) {
      this.substep(h, overlaps, i === 0, i === steps - 1);
    }

    // Trigger bookkeeping runs once per step so listeners see enter/stay/exit
    // exactly as they would without substepping.
    this.triggers.commit(overlaps, this.emitTriggerEvent, (id) => this.bodies.get(id)?.position);
  }

  private substep(dt: number, overlaps: Set<string>, first: boolean, last: boolean): void {
    const bodiesList = this.list();

    for (const body of bodiesList) body.integrateVelocity(dt, this.gravity, last);
    advanceContinuous(bodiesList, dt, first, overlaps, this.allowPlayerCollisions, this.restitutionThreshold, this.ccdMode);
    solveJointMotion(this.constraintSolver, this.bodies, dt, this.constraintIterations,
      this.ccdMode, this.allowPlayerCollisions, overlaps);

    const manifolds: CollisionManifold[] = [];
    const visitPair = (a: RigidBody, b: RigidBody) => {
      if (!this.allowPlayerCollisions && a.userData?.isPlayer === true && b.userData?.isPlayer === true) {
        return;
      }
      if (a.isTrigger || b.isTrigger) {
        const manifold = CollisionDetector.testCollision(a, b);
        if (!manifold) return;
        if (!a.canTouch || !b.canTouch) return;
        const trigger = a.isTrigger ? a : b;
        const visitor = a.isTrigger ? b : a;
        overlaps.add(`${trigger.id}__${visitor.id}`);
        return;
      }
      // A pass-through body is raycastable but never solid, so it produces no
      // contact manifold and cannot stop an actor.
      if (a.isPassThrough || b.isPassThrough) return;
      const manifold = CollisionDetector.testCollision(a, b);
      if (!manifold) return;
      manifolds.push(manifold);
    };

    if (!this.useWasmBroadphase || !this.wasmBroadphase.forEachPair(bodiesList, visitPair)) {
      this.broadphase.rebuild(bodiesList);
      this.broadphase.forEachPair((a, b) => {
        if (!ColliderUtils.testAABBOverlap(a.getAABB(), b.getAABB())) return;
        visitPair(a, b);
      });
    }

    if (manifolds.length > 1) {
      const idx = this.bodyOrder;
      if (!idx.size) {
        for (let i = 0; i < bodiesList.length; i++) idx.set(bodiesList[i].id, i);
      }
      manifolds.sort((m1, m2) => {
        const a1 = idx.get(m1.bodyA.id) ?? 0;
        const a2 = idx.get(m2.bodyA.id) ?? 0;
        if (a1 !== a2) return a1 - a2;
        return (idx.get(m1.bodyB.id) ?? 0) - (idx.get(m2.bodyB.id) ?? 0);
      });
    }

    this.solveManifolds(manifolds);
  }

  /** Velocity passes first, then positional passes that converge on the slop band. */
  public solveManifolds(manifolds: CollisionManifold[]): void {
    if (
      !this.useWasmBroadphase ||
      manifolds.length < 4 ||
      !solveVelocityContactsWasm(manifolds, this.solverIterations, this.restitutionThreshold)
    ) {
      // A single contact has no neighbouring impulse to undo its resolution.
      const passes = manifolds.length <= 1 ? Math.min(1, this.solverIterations) : this.solverIterations;
      for (let i = 0; i < passes; i++) {
        for (const m of manifolds) this.resolveVelocity(m, i === 0);
      }
    }
    for (let i = 0; i < this.positionIterations; i++) {
      for (const m of manifolds) this.correctPosition(m);
    }
  }

  /** Single-manifold convenience wrapper (velocity + position). */
  public resolveCollision(m: CollisionManifold): void {
    this.resolveVelocity(m, true);
    this.correctPosition(m);
  }

  private resolveVelocity(m: CollisionManifold, allowRestitution: boolean): void {
    resolveVelocityContactTs(m, allowRestitution, this.restitutionThreshold);
  }

  private correctPosition(m: CollisionManifold): void {
    const a = m.bodyA as RigidBody;
    const b = m.bodyB as RigidBody;

    const totalInvMass = a.invMass + b.invMass;
    if (totalInvMass <= 0) return;

    // Depth is re-derived from the current transforms: resolving a neighbouring
    // contact can re-introduce overlap, and a stale depth would never see it.
    const fresh = CollisionDetector.testCollision(a, b);
    if (!fresh) return;

    const penetration = fresh.depth - this.linearSlop;
    if (penetration <= 0) return;

    const correctionMag = (penetration / totalInvMass) * this.baumgarte;
    const correction = Vec3Math.scale(fresh.normal, correctionMag);

    if (a.type === 'dynamic') {
      a.position.x -= correction.x * a.invMass;
      a.position.y -= correction.y * a.invMass;
      a.position.z -= correction.z * a.invMass;
      a.updateAABB();
    }
    if (b.type === 'dynamic') {
      b.position.x += correction.x * b.invMass;
      b.position.y += correction.y * b.invMass;
      b.position.z += correction.z * b.invMass;
      b.updateAABB();
    }
  }

  public raycast(
    origin: PhysicsVec3,
    direction: PhysicsVec3,
    maxDistance = 100,
    options?: RaycastOptions
  ): RaycastHit {
    const bodiesList = this.list();
    if (this.useWasmBroadphase) {
      const hits = this.wasmBroadphase.raycastBatch(
        bodiesList,
        [{ origin, direction, maxDistance }],
        options
      );
      if (hits) return hits[0];
    }
    return raycastSingleTs(this.broadphase, bodiesList, origin, direction, maxDistance, options);
  }

  public raycastBatch(rays: BatchRayQuery[], options?: RaycastOptions): RaycastHit[] {
    if (rays.length === 0) return [];
    const bodiesList = this.list();
    if (this.useWasmBroadphase) {
      const hits = this.wasmBroadphase.raycastBatch(bodiesList, rays, options);
      if (hits) return hits;
    }
    return raycastBatchTs(this.broadphase, bodiesList, rays, options);
  }

  private list(): RigidBody[] {
    if (!this.cachedList) {
      this.cachedList = Array.from(this.bodies.values());
      this.bodyOrder.clear();
    }
    return this.cachedList;
  }

  private emitTriggerEvent = (event: TriggerEvent): void => {
    for (const listener of this.triggerListeners) {
      try {
        listener(event);
      } catch (err) {
        console.error('Trigger listener error:', err);
      }
    }
  };
}
