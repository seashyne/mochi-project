import { describe, expect, it } from 'vitest';
import { PhysicsWorld, RigidBody, initWasmPhysics } from '../src/engine/physics';
import type { PhysicsConstraint, RigidBodyOptions } from '../src/engine/physics';

const zero = { x: 0, y: 0, z: 0 };
const ball = { type: 'sphere' as const, radius: 0.1 };
const plate = { type: 'box' as const, halfExtents: { x: 0.005, y: 5, z: 1 } };
const step = 1 / 60;

function scene() {
  const w = new PhysicsWorld(zero);
  w.maxSubSteps = 1;
  const add = (id: string, x: number, options: Partial<RigidBodyOptions> = {}) =>
    w.addBody(new RigidBody({ id, position: { x }, shape: ball, linearDamping: 0, ...options }));
  const joint = (patch: Partial<PhysicsConstraint> = {}) => w.addConstraint({
    id: 'pull', bodyAId: 'anchor', bodyBId: 'cargo', kind: 'rod', anchor: { ...zero, x: -1 },
    axis: { ...zero, y: 1 }, restLength: 1, stiffness: 1, damping: 0, ...patch
  });
  return { w, add, joint };
}

describe('continuous joint correction', () => {
  it.each(['rod', 'spring', 'rope', 'weld', 'hinge'] as const)('blocks a %s crossing a thin plate', kind => {
    const { w, add, joint } = scene();
    add('physics_anchor', 10, { type: 'static' });
    add('plate', 2, { type: 'static', shape: plate });
    const cargo = add('physics_cargo', 0);
    joint({ kind });
    w.step(step);
    expect(cargo.position.x).toBeCloseTo(1.895, 5);
    expect(cargo.getAABB().max.x).toBeCloseTo(1.995, 5);
    expect(cargo.prevPosition).toEqual(zero);
    expect(cargo.velocity).toEqual(zero);
    for (let i = 0; i < 10; i++) w.step(step);
    expect(cargo.position.x).toBeCloseTo(1.895, 5);
  });

  it('sweeps both endpoints in relative motion and keeps real velocity separate', () => {
    const { w, add, joint } = scene();
    const a = add('anchor', -3, { velocity: { z: 1 } });
    const b = add('cargo', 3, { velocity: { z: 1 } });
    joint({ kind: 'weld', anchor: { ...zero, x: -6 } });
    w.step(step);
    expect(a.position.x).toBeCloseTo(-0.1);
    expect(b.position.x).toBeCloseTo(0.1);
    for (const body of [a, b]) {
      expect(body.velocity).toEqual({ ...zero, z: 1 });
      expect(body.position.z).toBeCloseTo(step);
    }
  });

  it('keeps tangential correction, avoids bounce and reports only reachable triggers in this tick', () => {
    const { w, add, joint } = scene();
    add('anchor', 10, { type: 'static' });
    add('plate', 2, { type: 'static', shape: plate, material: { restitution: 1, friction: 1 } });
    add('front', 1, { type: 'static', shape: plate, isTrigger: true });
    add('behind', 3, { type: 'static', shape: plate, isTrigger: true });
    add('disabled', 1.5, { type: 'static', shape: plate, isTrigger: true, canTouch: false });
    add('ghost', 0.5, { type: 'static', shape: plate, isPassThrough: true });
    const cargo = add('cargo', 0, { material: { restitution: 1, friction: 1 } });
    joint({ kind: 'weld', anchor: { x: -1, y: 3, z: 0 } });
    const events: string[] = [];
    w.onTrigger(e => events.push(`${e.type}:${e.triggerBodyId}`));
    w.step(step);
    expect(events).toEqual(['enter:front']);
    expect(cargo.position.x).toBeCloseTo(1.895, 5);
    expect(cargo.position.y).toBeCloseTo(3);
    expect(cargo.velocity).toEqual(zero);
    w.step(step);
    expect(events).toEqual(['enter:front', 'exit:front']);
  });

  it('uses the post-integration pose of a moving obstacle exactly once', () => {
    const { w, add, joint } = scene();
    add('anchor', 10, { type: 'static' });
    const wall = add('wall', 2, { type: 'kinematic', velocity: { x: 60 }, shape: plate });
    const cargo = add('cargo', 0);
    joint();
    w.step(step);
    expect(cargo.position.x).toBeCloseTo(2.895, 5);
    expect(wall.position.x).toBeCloseTo(3);
    expect(wall.velocity.x).toBe(60);
  });

  it('respects disabled CCD, disabled player contacts and slack ropes', () => {
    const { w, add, joint } = scene();
    add('anchor', 10, { type: 'static' });
    const userData = { isPlayer: true };
    add('wall', 2, { type: 'static', shape: plate, userData });
    const cargo = add('cargo', 0, { userData });
    joint({ kind: 'rope', restLength: 12 });
    w.step(step);
    expect(cargo.position.x).toBe(0);
    joint();
    w.ccdMode = 'off';
    w.step(step);
    expect(cargo.position.x).toBe(9);
    w.ccdMode = 'always';
    w.allowPlayerCollisions = false;
    cargo.setPosition(0, 0, 0);
    w.step(step);
    expect(cargo.position.x).toBe(9);
  });

  it('clips a batch after all WASM joint iterations and updates the ray index', async () => {
    expect(await initWasmPhysics()).toBe(true);
    const { w, add, joint } = scene();
    w.constraintIterations = 4;
    for (let i = 0; i < 16; i++) {
      const z = i * 4;
      add('a' + i, 10, { type: 'static', position: { x: 10, z } });
      add('b' + i, 0, { position: { z } });
      add('wall' + i, 2, { type: 'static', shape: plate, position: { x: 2, z } });
      joint({ id: 'link' + i, bodyAId: 'a' + i, bodyBId: 'b' + i });
    }
    w.step(step);
    for (let i = 0; i < 16; i++) {
      const hit = w.raycast({ ...zero, z: i * 4 }, { ...zero, x: 1 }, 5);
      expect(hit.bodyId).toBe('b' + i);
      expect(hit.distance).toBeCloseTo(1.795, 4);
    }
    w.clear();
  });
});

it('stops an authored rope at the same plate in playtest and the published scene loader', async () => {
  const { Scene } = await import('three');
  const { AdvancedFeatureRuntime } = await import('../src/engine/studio/advancedRuntime');
  const { buildNodeBody } = await import('../src/engine/runtime/nodeFactory');
  const { loadWorldFromManifest } = await import('../src/engine/scene/sceneLoader');
  const part = (id: string, x: number) => ({
    id, name: id, type: 'block' as const, position: { ...zero, x }, rotation: zero,
    scale: { x: 0.2, y: 1, z: 1 }, color: '#aaaabb', anchored: id !== 'cargo', canCollide: true
  });
  const objects = [
    part('anchor', 10), part('cargo', 0), part('plate', 2),
    { ...part('link', 0), type: 'constraint' as const, constraint: {
      kind: 'rope' as const, attachment0: 'anchor', attachment1: 'cargo',
      axis: { ...zero, y: 1 }, stiffness: 1, restLength: 1, damping: 0
    } }
  ];
  for (const published of [false, true]) {
    const { w } = scene();
    const stage = new Scene();
    const runtime = new AdvancedFeatureRuntime(stage, w);
    const loaded = published ? loadWorldFromManifest(stage, JSON.stringify({ objects }), w) : null;
    if (!loaded) {
      for (const object of objects) {
        const body = buildNodeBody(object);
        if (body) w.addBody(body);
      }
    } else {
      await loaded.ready;
    }
    runtime.mount(loaded?.objects ?? objects);
    expect(w.getConstraints()).toHaveLength(1);
    for (let i = 0; i < 5; i++) w.step(step);
    expect(w.getBody(published ? 'physics_cargo' : 'cargo')?.position.x).toBeCloseTo(1.8, 5);
    runtime.dispose();
    loaded?.dispose();
    w.clear();
  }
});
