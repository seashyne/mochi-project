// Distance/anchor constraint solver. Runs once per physics substep before contact
// resolution so joints stay tight when the iterative solver pushes bodies apart.

import type { ConstraintKind } from '../studio/advancedTypes';
import { RigidBody } from './body';
import { PhysicsVec3 } from './types';
import { solveConstraintsWasm } from './wasmConstraints';

export interface PhysicsConstraint {
  id: string;
  kind: ConstraintKind;
  bodyAId: string;
  bodyBId: string;
  stiffness: number;
  damping: number;
  restLength: number;
  axis: PhysicsVec3;
  /** Captured rest offset for weld/hinge; null until the first solve. */
  anchor: PhysicsVec3 | null;
}

/** Loader-prefixed body ids (sceneBodies) and raw ids (nodeFactory) both resolve. */
export function resolveConstraintBody(
  bodies: Map<string, RigidBody>,
  id: string
): RigidBody | undefined {
  return bodies.get(id) ?? bodies.get(`physics_${id}`) ?? bodies.get(`trigger_${id}`);
}

export class ConstraintSolver {
  private readonly constraints = new Map<string, PhysicsConstraint>();
  private cachedList: PhysicsConstraint[] | null = null;
  /** Set false to force pure TypeScript solving (tests & benchmarks). */
  public useKernel = true;

  add(constraint: PhysicsConstraint): void {
    this.constraints.set(constraint.id, constraint);
    this.cachedList = null;
  }

  remove(id: string): void {
    this.constraints.delete(id);
    this.cachedList = null;
  }

  clear(): void {
    this.constraints.clear();
    this.cachedList = null;
  }

  list(): PhysicsConstraint[] {
    if (!this.cachedList) this.cachedList = Array.from(this.constraints.values());
    return this.cachedList;
  }

  /** Bind before gravity or initial velocity changes the authored offset. */
  captureAnchors(bodies: Map<string, RigidBody>): void {
    for (const c of this.list()) {
      if (c.anchor || (c.kind !== 'weld' && c.kind !== 'hinge')) continue;
      const a = resolveConstraintBody(bodies, c.bodyAId)?.position;
      const b = resolveConstraintBody(bodies, c.bodyBId)?.position;
      if (a && b) c.anchor = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
    }
  }

  solve(bodies: Map<string, RigidBody>, _dt: number, iterations = 1): void {
    const items = this.list();
    if (items.length === 0 || iterations <= 0) return;
    // Per docs/KERNEL_AUDIT.md: 1-pass constraint marshalling costs more than inline
    // scalar math, while multi-iteration passes (>= 4) amortize packing and win in Rust.
    if (
      this.useKernel &&
      iterations >= 4 &&
      items.length >= 16 &&
      solveConstraintsWasm(items, bodies, iterations)
    ) {
      return;
    }
    for (let pass = 0; pass < iterations; pass += 1) {
      for (let i = 0; i < items.length; i += 1) {
        this.solveOne(items[i], bodies);
      }
    }
  }

  private solveOne(c: PhysicsConstraint, bodies: Map<string, RigidBody>): void {
    const a = resolveConstraintBody(bodies, c.bodyAId);
    const b = resolveConstraintBody(bodies, c.bodyBId);
    if (!a || !b || a === b) return;
    const total = a.invMass + b.invMass;
    if (total <= 0) return;

    const dx = b.position.x - a.position.x;
    const dy = b.position.y - a.position.y;
    const dz = b.position.z - a.position.z;
    const dist = Math.hypot(dx, dy, dz) || 1e-6;

    if ((c.kind === 'weld' || c.kind === 'hinge') && !c.anchor) {
      c.anchor = { x: dx, y: dy, z: dz };
    }

    let ex = 0;
    let ey = 0;
    let ez = 0;

    if (c.kind === 'weld' || c.kind === 'hinge') {
      const anchor = c.anchor!;
      ex = dx - anchor.x;
      ey = dy - anchor.y;
      ez = dz - anchor.z;
      if (c.kind === 'hinge') {
        const len = Math.hypot(c.axis.x, c.axis.y, c.axis.z);
        if (len > 1e-6) {
          const ax = c.axis.x / len;
          const ay = c.axis.y / len;
          const az = c.axis.z / len;
          const along = ex * ax + ey * ay + ez * az;
          ex -= along * ax;
          ey -= along * ay;
          ez -= along * az;
        }
      }
    } else {
      const error = dist - c.restLength;
      if (c.kind === 'rope' && error <= 0) return;
      const scale = error / dist;
      ex = dx * scale;
      ey = dy * scale;
      ez = dz * scale;
    }

    const gain = Math.min(1, Math.max(0, c.kind === 'spring' ? c.stiffness * 0.35 : c.stiffness));
    const wa = a.invMass / total;
    const wb = b.invMass / total;

    if (a.type === 'dynamic') {
      a.position.x += ex * wa * gain;
      a.position.y += ey * wa * gain;
      a.position.z += ez * wa * gain;
      a.updateAABB();
    }
    if (b.type === 'dynamic') {
      b.position.x -= ex * wb * gain;
      b.position.y -= ey * wb * gain;
      b.position.z -= ez * wb * gain;
      b.updateAABB();
    }

    if (c.damping <= 0) return;
    const errLen = Math.hypot(ex, ey, ez);
    if (errLen <= 1e-6) return;
    const nx = ex / errLen;
    const ny = ey / errLen;
    const nz = ez / errLen;
    const rel = (b.velocity.x - a.velocity.x) * nx
      + (b.velocity.y - a.velocity.y) * ny
      + (b.velocity.z - a.velocity.z) * nz;
    const impulse = rel * c.damping * gain;
    if (a.type === 'dynamic') {
      a.velocity.x += nx * impulse * wa;
      a.velocity.y += ny * impulse * wa;
      a.velocity.z += nz * impulse * wa;
    }
    if (b.type === 'dynamic') {
      b.velocity.x -= nx * impulse * wb;
      b.velocity.y -= ny * impulse * wb;
      b.velocity.z -= nz * impulse * wb;
    }
  }
}
