import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CharacterPhysicsController, PhysicsWorld, RigidBody } from '../src/engine/physics';
import { createPlayerRigidBody } from '../src/components/player/viewportHelpers';
import { PlaytestPlayer } from '../src/engine/runtime/playtestPlayer';
import { createPlayerHandle } from '../src/engine/runtime/playerSession';
import { PlayerNavigator } from '../src/engine/runtime/playerNavigator';
import { GameRuntime } from '../src/engine/runtime/gameRuntime';
import { StudioScriptRunner } from '../src/engine/runtime/studioScriptRunner';
import { loadWorldFromManifest } from '../src/engine/scene/sceneLoader';
import type { StudioObject } from '../src/engine/studio/types';

const zero = { x: 0, y: 0, z: 0 };
const thin = { type: 'box' as const, halfExtents: { x: 0.01, y: 2, z: 1 } };

function session(playtest = false) {
  const scene = new THREE.Scene();
  const physics = new PhysicsWorld(zero);
  const preview = playtest ? new PlaytestPlayer(physics, scene, { ...zero, y: 1 }) : null;
  const body = preview?.body ?? physics.addBody(createPlayerRigidBody('local'));
  body.setPosition(0, 2, 0);
  const controller = preview?.controller ?? new CharacterPhysicsController(body, physics);
  const player = preview ?? createPlayerHandle(controller, body, body.id, 'Tester');
  const logs: string[] = [];
  const runtime = new GameRuntime({
    scene, physics, player, controller, playerBodyId: body.id,
    log: (_level, message) => logs.push(message)
  });
  const dispose = () => { runtime.dispose(); preview?.dispose(); physics.clear(); };
  return { scene, physics, player, preview, body, runtime, logs, dispose };
}

const part = (id: string, x: number): StudioObject => ({
  id, name: id, type: 'block', color: '#ffffff', position: { x, y: 2, z: 0 }, rotation: zero,
  scale: { x: 0.2, y: 3, z: 1 }, anchored: true, canCollide: true
});

describe('scripted player collision', () => {
  it.each([false, true])('clips a Lua displacement, preserves momentum and queues only reachable touches (preview=%s)', async preview => {
    const s = session(preview);
    let loaded: ReturnType<typeof loadWorldFromManifest> | undefined;
    try {
      const touches: string[] = [];
      s.physics.onTrigger(e => touches.push(e.type + ':' + e.triggerBodyId));
      for (const x of [1, 4]) s.physics.addBody(new RigidBody({
        id: String(x), type: 'static', position: { x, y: 2 }, shape: thin, isTrigger: true
      }));
      const objects = [{ ...part('decoration', 0.8), canCollide: false }, part('wall', 3)];
      if (preview) s.runtime.seedObjects(objects);
      else {
        loaded = loadWorldFromManifest(s.scene, JSON.stringify({ objects }), s.physics);
        await loaded.ready;
        s.runtime.sync(loaded.objects, loaded.bindings);
      }
      await s.runtime.executeCode(`
        player.setVelocity(0, 0, 2)
        local f = player.moveSwept(10, 0, 0)
        print("fraction=" .. tostring(math.floor(f * 100 + 0.5)))
      `);
      expect(s.logs).toContain('fraction=23');
      expect(s.body.position.x).toBeCloseTo(2.3, 5);
      expect(s.body.velocity.z).toBe(2);
      if (s.preview) expect(s.preview.mesh.position.x).toBeCloseTo(2.3);
      expect(touches).toEqual([]);
      s.physics.step(1 / 60);
      expect(touches).toEqual(['enter:1']);
      await s.runtime.executeCode('player.Position = Vector3.new(8, 2, 0)');
      expect(s.body.position.x).toBe(8);
    } finally { loaded?.dispose(); s.dispose(); }
  });

  it('respects player collision settings and can travel along a floor after a vertical sweep', async () => {
    const s = session();
    try {
      s.physics.addBody(new RigidBody({
        type: 'static', shape: { type: 'box', halfExtents: { x: 20, y: 0.1, z: 20 } }
      }));
      s.physics.addBody(createPlayerRigidBody('peer', { x: 3, y: 0.7, z: 0 }));
      await s.runtime.executeCode('player.moveSwept(0, -100, 0)');
      expect(s.body.position.y).toBeCloseTo(0.7, 5);
      await s.runtime.executeCode('player.moveSwept(10, 0, 0)');
      expect(s.body.position.x).toBeCloseTo(1.8, 5);
      s.physics.allowPlayerCollisions = false;
      await s.runtime.executeCode('player.moveSwept(10, 0, 0)');
      expect(s.body.position.x).toBeCloseTo(11.8, 5);
    } finally { s.dispose(); }
  });

  it('tests each segment of a long frame without cutting a corner', () => {
    const s = session();
    try {
      const navigator = new PlayerNavigator(s.player);
      expect(navigator.begin([{ x: 4, z: 0 }, { x: NaN, z: 4 }])).toBe(false);
      s.physics.addBody(new RigidBody({ shape: thin, type: 'static', position: { x: 2, y: 2, z: 2 } }));
      navigator.begin([{ x: 4, z: 0 }, { x: 4, z: 4 }], 100);
      navigator.update(1);
      expect(s.body.position).toEqual({ x: 4, y: 2, z: 4 });
      s.body.setPosition(0, 2, 0);
      s.physics.addBody(new RigidBody({ shape: thin, type: 'static', position: { x: 2, y: 2 } }));
      navigator.begin([{ x: 4, z: 0 }, { x: 4, z: 4 }], 100);
      navigator.update(1);
      expect(s.body.position.x).toBeCloseTo(1.39);
      expect(s.body.position.z).toBe(0);
      expect(navigator.isActive).toBe(false);
    } finally { s.dispose(); }
  });

  it('fires MoveToFinished once with the result when a wall enters an existing route', async () => {
    const s = session();
    try {
      const extent = { ...part('bounds', 0), scale: { x: 32, y: 1, z: 32 }, canCollide: false };
      s.runtime.sync([extent], new Map());
      await s.runtime.executeCode(`
        local hum = player.Character.Humanoid
        hum.MoveToFinished:Connect(function(ok) print("done=" .. tostring(ok)) end)
        print("started=" .. tostring(player.moveTo(8, 0, 100)))
      `);
      expect(s.logs).toContain('started=true');
      s.physics.addBody(new RigidBody({ id: 'gate', shape: thin, type: 'static', position: { x: 2, y: 2 } }));
      s.runtime.update(1);
      s.runtime.update(0.01);
      s.runtime.update(0.01);
      expect(s.body.position.x).toBeCloseTo(1.39);
      expect(s.logs.filter(msg => msg.startsWith('done='))).toEqual(['done=false']);
      s.physics.removeBody('gate');
      await s.runtime.executeCode('player.moveTo(8, 0, 100)', 'resume');
      s.runtime.update(1);
      s.runtime.update(0.01);
      expect(s.logs.filter(msg => msg.startsWith('done='))).toEqual(['done=false', 'done=true']);
      await s.runtime.executeCode('assert(player.moveTo(0, 0, 100)); player.stopMoving()', 'cancel');
      s.runtime.update(0.01);
      expect(s.logs.filter(msg => msg.startsWith('done='))).toEqual(['done=false', 'done=true', 'done=false']);
    } finally { s.dispose(); }
  });

  it('runs a swept vector against seeded Studio objects and rejects malformed input', async () => {
    const runner = new StudioScriptRunner();
    try {
      const result = await runner.run(`
        assert(player.moveSwept(0/0, 0, 0) == 0)
        assert(player.moveSwept({x = 4}) == 0)
        assert(player.moveSwept(1, 0) == 0)
        assert(player.moveSwept(0, 0, 0) == 1)
        local amount = player:moveSwept(Vector3.new(10, 0, 0))
        assert(math.abs(amount - 0.23) < 0.00001)
        assert(math.abs(player.Position.x - 2.3) < 0.00001)
        assert(player.moveSwept(-1, 0, 0) == 1)
      `, [part('wall', 3)]);
      expect(result.errorMessage).toBeNull();
    } finally { runner.dispose(); }
  });
});
