// Runtime physics verification for Studio Pro Part properties:
// Truss climbing, Ice/surface Friction, Elasticity rebound, CanTouch gating,
// published Player manifest parity, and live Lua property updates.

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CharacterPhysicsController, PhysicsWorld, RigidBody, TriggerEvent } from '../src/engine/physics';
import { createObjectBody, resolvePartPhysicsProps } from '../src/engine/scene/sceneBodies';
import { loadWorldFromManifest, parseManifestObjects } from '../src/engine/scene/sceneLoader';
import { buildNodeBody, resolveLuaClass } from '../src/engine/runtime/nodeFactory';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { ScriptContext } from '../src/engine/runtime/scriptContext';
import { GameState } from '../src/engine/runtime/gameState';
import { AudioBus } from '../src/engine/runtime/audioBus';
import { createPlayerApi, type RuntimeApiDeps } from '../src/engine/runtime/luaNodeApi';
import { OBJECT_TYPE_DEFAULTS, type StudioObject } from '../src/engine/studio/types';

function makePart(id: string, overrides: Partial<StudioObject> = {}): StudioObject {
  const type = overrides.type ?? 'block';
  const def = OBJECT_TYPE_DEFAULTS[type];
  return {
    id, name: id, type,
    position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 },
    scale: { ...def.defaultScale }, color: def.defaultColor,
    anchored: true, canCollide: true, ...overrides
  };
}

function addFloorAndPlayer(world: PhysicsWorld, opts: { friction?: number; restitution?: number; playerY?: number; halfW?: number } = {}) {
  const hw = opts.halfW ?? 20;
  world.addBody(new RigidBody({
    id: 'floor', type: 'static', position: { x: 0, y: -0.5, z: 0 },
    shape: { type: 'box', halfExtents: { x: hw, y: 0.5, z: hw } },
    material: { friction: opts.friction ?? 0.5, restitution: opts.restitution ?? 0.1 }
  }));
  const player = new RigidBody({
    id: 'player', type: 'dynamic', position: { x: 0, y: opts.playerY ?? 0.5, z: 0 },
    shape: { type: 'sphere', radius: 0.5 }, material: { friction: 0.35, restitution: 0 }
  });
  world.addBody(player);
  return player;
}

describe('Pro Part Runtime Physics (Truss, Friction, Elasticity, CanTouch)', () => {
  it('resolves material default friction, explicit clamps, canTouch, and climbable flags', () => {
    const ice = resolvePartPhysicsProps(makePart('ice', { material: 'ice' }));
    expect(ice.friction).toBeCloseTo(0.04, 3);
    expect(ice.restitution).toBeCloseTo(0.1, 3);
    expect(ice.canTouch).toBe(true);
    expect(ice.isClimbable).toBe(false);

    const bouncy = resolvePartPhysicsProps(
      makePart('pad', { friction: 5, elasticity: 1.5, canTouch: false, tags: ['Climbable'] })
    );
    expect(bouncy.friction).toBe(2);
    expect(bouncy.restitution).toBe(1);
    expect(bouncy.canTouch).toBe(false);
    expect(bouncy.isClimbable).toBe(true);

    const truss = resolvePartPhysicsProps(makePart('ladder', { type: 'truss' }));
    expect(truss.isClimbable).toBe(true);
  });

  it('suppresses PhysicsWorld trigger events when CanTouch is false', () => {
    const world = new PhysicsWorld({ x: 0, y: 0, z: 0 });
    const events: TriggerEvent[] = [];
    world.onTrigger((e) => events.push(e));

    const disabledTrigger = new RigidBody({
      id: 'hazard_no_touch',
      type: 'static',
      isTrigger: true,
      canTouch: false,
      position: { x: 0, y: 0, z: 0 },
      shape: { type: 'box', halfExtents: { x: 2, y: 2, z: 2 } }
    });
    const activeTrigger = new RigidBody({
      id: 'hazard_touch',
      type: 'static',
      isTrigger: true,
      canTouch: true,
      position: { x: 10, y: 0, z: 0 },
      shape: { type: 'box', halfExtents: { x: 2, y: 2, z: 2 } }
    });
    const visitor = new RigidBody({
      id: 'player',
      type: 'dynamic',
      position: { x: 0, y: 0, z: 0 },
      shape: { type: 'sphere', radius: 0.5 }
    });
    world.addBody(disabledTrigger);
    world.addBody(activeTrigger);
    world.addBody(visitor);

    world.step(1 / 60);
    expect(events).toHaveLength(0);

    visitor.setPosition(10, 0, 0);
    world.step(1 / 60);
    expect(events.some((e) => e.triggerBodyId === 'hazard_touch' && e.type === 'enter')).toBe(true);
  });

  it('glides significantly farther on slippery Ice friction than on standard Plastic', () => {
    const runSlideTest = (friction: number) => {
      const world = new PhysicsWorld({ x: 0, y: -18, z: 0 });
      const player = addFloorAndPlayer(world, { friction, halfW: 40 });
      const controller = new CharacterPhysicsController(player, world, { walkSpeed: 8.0 });

      world.step(1 / 60);
      controller.update({ x: 0, y: 1 }, false, false, 1 / 60);
      player.velocity.z = 8.0;
      const startZ = player.position.z;

      for (let i = 0; i < 25; i++) {
        controller.update({ x: 0, y: 0 }, false, false, 1 / 60);
        world.step(1 / 60);
      }
      return { endSpeed: Math.abs(player.velocity.z), slideDist: player.position.z - startZ };
    };

    const iceResult = runSlideTest(0.04);
    const plasticResult = runSlideTest(0.5);

    expect(iceResult.endSpeed).toBeGreaterThan(3.5);
    expect(plasticResult.endSpeed).toBeLessThan(0.15);
    expect(iceResult.slideDist).toBeGreaterThan(plasticResult.slideDist * 3);
  });

  it('rebounds upward when landing on high-Elasticity part and settles on normal floor', () => {
    const runDropTest = (restitution: number) => {
      const world = new PhysicsWorld({ x: 0, y: -18, z: 0 });
      const player = addFloorAndPlayer(world, { restitution, playerY: 4.5, halfW: 10 });
      const controller = new CharacterPhysicsController(player, world);

      let maxReboundVy = 0;
      for (let i = 0; i < 65; i++) {
        world.step(1 / 60);
        controller.update({ x: 0, y: 0 }, false, false, 1 / 60);
        if (player.velocity.y > maxReboundVy) maxReboundVy = player.velocity.y;
      }
      return { maxReboundVy, grounded: controller.getGrounded() };
    };

    const bouncy = runDropTest(0.85);
    const normal = runDropTest(0.1);

    expect(bouncy.maxReboundVy).toBeGreaterThan(5.0);
    expect(normal.maxReboundVy).toBeLessThan(0.2);
    expect(normal.grounded).toBe(true);
  });

  it('climbs up, holds rung, climbs down, and leaps off a climbable Truss ladder', () => {
    const world = new PhysicsWorld({ x: 0, y: -18, z: 0 });
    const player = addFloorAndPlayer(world);
    world.addBody(new RigidBody({
      id: 'truss_1', type: 'static', isClimbable: true,
      position: { x: 0, y: 4.0, z: 1.5 },
      shape: { type: 'box', halfExtents: { x: 1.0, y: 4.0, z: 1.0 } }
    }));
    const controller = new CharacterPhysicsController(player, world, { jumpVelocity: 10.5 });

    // Climb UP by holding forward (W) toward truss at +Z
    for (let i = 0; i < 36; i++) {
      controller.update({ x: 0, y: 1 }, false, false, 1 / 60, 0);
      world.step(1 / 60);
    }
    expect(controller.getClimbing()).toBe(true);
    const climbedY = player.position.y;
    expect(climbedY).toBeGreaterThan(3.0);

    // Hold rung with neutral input (zero gravity droop)
    for (let i = 0; i < 20; i++) {
      controller.update({ x: 0, y: 0 }, false, false, 1 / 60, 0);
      world.step(1 / 60);
    }
    expect(controller.getClimbing()).toBe(true);
    expect(Math.abs(player.position.y - climbedY)).toBeLessThan(0.08);

    // Climb DOWN by holding backward (S)
    for (let i = 0; i < 15; i++) {
      controller.update({ x: 0, y: -1 }, false, false, 1 / 60, 0);
      world.step(1 / 60);
    }
    expect(player.position.y).toBeLessThan(climbedY - 0.8);

    // Jump OFF ladder
    controller.update({ x: 0, y: 0 }, true, false, 1 / 60, 0);
    expect(controller.getClimbing()).toBe(false);
    expect(player.velocity.y).toBeGreaterThan(8.0);
    expect(player.velocity.z).toBeLessThan(-3.0);
  });

  it('maintains collider and manifest parity across Playtest, Player loader, and Lua scripts', async () => {
    expect(resolveLuaClass('TrussPart')).toBe('truss');
    expect(resolveLuaClass('CornerWedgePart')).toBe('corner_wedge');

    const csgPart = makePart('csg_union', {
      material: 'diamond_plate',
      reflectance: 0.4,
      friction: 0.08,
      elasticity: 0.9,
      canTouch: false,
      locked: true,
      csgMesh: {
        op: 'union',
        positions: [0, 0, 0, 1, 0, 0, 0, 1, 0],
        normals: [0, 0, 1, 0, 0, 1, 0, 0, 1]
      }
    });
    const trussPart = makePart('truss_pub', { type: 'truss', position: { x: 5, y: 3, z: 0 } });
    const cornerPart = makePart('cw_pub', { type: 'corner_wedge', material: 'ice', position: { x: -5, y: 1, z: 0 } });

    const parsed = parseManifestObjects({ objects: [csgPart, trussPart, cornerPart] });
    const pCsg = parsed.find((o) => o.id === 'csg_union')!;
    expect(pCsg.material).toBe('diamond_plate');
    expect(pCsg.reflectance).toBeCloseTo(0.4);
    expect(pCsg.friction).toBeCloseTo(0.08);
    expect(pCsg.elasticity).toBeCloseTo(0.9);
    expect(pCsg.canTouch).toBe(false);
    expect(pCsg.locked).toBe(true);
    expect(pCsg.csgMesh?.positions).toHaveLength(9);

    for (const part of [pCsg, trussPart, cornerPart]) {
      const pubBody = createObjectBody(part)!;
      const playBody = buildNodeBody(part)!;
      expect(pubBody).not.toBeNull();
      expect(playBody).not.toBeNull();
      expect(pubBody.material.friction).toBeCloseTo(playBody.material.friction, 4);
      expect(pubBody.material.restitution).toBeCloseTo(playBody.material.restitution, 4);
      expect(pubBody.canTouch).toBe(playBody.canTouch);
      expect(pubBody.isClimbable).toBe(playBody.isClimbable);
    }

    const loaded = loadWorldFromManifest(new THREE.Scene(), { objects: [csgPart, trussPart] }, new PhysicsWorld());
    const csgMeshObj = loaded.meshes.find((m) => m.userData?.id === 'csg_union');
    expect(csgMeshObj).toBeDefined();
    expect(loaded.bodies.some((b) => b.isClimbable)).toBe(true);
    loaded.dispose();

    // Lua runtime live property mutations sync directly to RigidBody
    const physics = new PhysicsWorld();
    const world = new RuntimeWorld(new THREE.Scene(), physics);
    const node = world.spawn(makePart('lua_part', { position: { x: 0, y: 1, z: 0 } }));
    const deps: RuntimeApiDeps = {
      world,
      player: {
        id: 'p1', name: 'Tester',
        getPosition: () => ({ x: 0, y: 2, z: 0 }), setPosition: () => {}, setVelocity: () => {},
        applyImpulse: () => {}, respawn: () => {}, damage: () => {}, heal: () => {},
        getHealth: () => 100, setHealth: () => {}, getMaxHealth: () => 100
      },
      audio: { play: () => {}, setListener: () => {}, setMuted: () => {}, isMuted: () => false } as unknown as AudioBus,
      state: new GameState(),
      log: () => {},
      setSpawnPoint: () => {},
      getSpawnPoint: () => ({ x: 0, y: 0, z: 0 }),
      getTime: () => 0
    };
    deps.playerApi = createPlayerApi(deps);
    const ctx = new ScriptContext({
      node,
      code: `
        script.Parent.CanTouch = false
        script.Parent.Friction = 0.05
        script.Parent.Elasticity = 0.92
      `,
      deps
    });
    await ctx.start();
    expect(node.body?.canTouch).toBe(false);
    expect(node.body?.material.friction).toBeCloseTo(0.05, 3);
    expect(node.body?.material.restitution).toBeCloseTo(0.92, 3);
    ctx.dispose();
    world.clear();
  });
});
