// Milestone M2 tests for Features #7a, #7b, and #7c:
// visible: false cross-runtime parity, unified collider semantics, and raycastable pass-through
// bodies across BOTH pure TypeScript SpatialHash and Rust WASM broadphase.

import { describe, it, expect, afterEach } from 'vitest';
import * as THREE from 'three';

import { PhysicsWorld, RigidBody, CharacterPhysicsController } from '../src/engine/physics';
import { buildLiveNode, buildNodeBody, buildNodeDef } from '../src/engine/runtime/nodeFactory';
import { createObjectBody } from '../src/engine/scene/sceneBodies';
import { createInstancedBatches, buildInstancedBatch } from '../src/engine/scene/instancedBatch';
import { loadWorldFromManifest } from '../src/engine/scene/sceneLoader';
import { clearCullTargets, updateDistanceCulling } from '../src/engine/scene/distanceCulling';
import {
  clearOcclusionTargets,
  registerOcclusionTarget,
  setOccluderBoxes,
  setOccludersFromPhysics,
  updateOcclusionCulling
} from '../src/engine/scene/occlusionCulling';
import { buildModelBody } from '../src/engine/scene/modelCollider';
import { GameRuntime } from '../src/engine/runtime/gameRuntime';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { createLuaNode } from '../src/engine/runtime/luaNodeApi';
import type { StudioObject, StudioObjectType } from '../src/engine/studio/types';
import { part } from './shellFixtures';

describe('M2 Feature 7a: visible: false Cross-Runtime Parity', () => {
  afterEach(() => {
    clearCullTargets();
    clearOcclusionTargets();
  });

  it('preserves visible: false in buildNodeDef, buildLiveNode, LiveNode.setVisible, and non-workspace nodes', () => {
    const hiddenDef = buildNodeDef({ type: 'block', visible: false }, 'vis_1');
    expect(hiddenDef.visible).toBe(false);
    const hiddenNode = buildLiveNode(hiddenDef);
    expect(hiddenNode.visible).toBe(false);
    expect(hiddenNode.mesh.visible).toBe(false);
    expect(hiddenNode.mesh.userData.authoredHidden).toBe(true);

    const visibleNode = buildLiveNode(buildNodeDef({ type: 'block' }, 'vis_2'));
    expect(visibleNode.visible).toBe(true);
    visibleNode.setVisible(false);
    expect(visibleNode.def.visible).toBe(false);
    expect(visibleNode.mesh.visible).toBe(false);
    expect(visibleNode.mesh.userData.authoredHidden).toBe(true);

    const scriptNode = buildLiveNode(buildNodeDef({ type: 'script' }, 'scr_1'));
    expect(scriptNode.mesh.children).toHaveLength(0);
    const storageNode = buildLiveNode(
      buildNodeDef({ type: 'block', serviceId: 'replicatedstorage' }, 'rep_1')
    );
    expect(storageNode.mesh.visible).toBe(false);
  });

  it('supports Instance.new(..., { Visible = false }) in Lua runtime', async () => {
    const scene = new THREE.Scene();
    const physics = new PhysicsWorld();
    const runtime = new GameRuntime({
      scene,
      physics,
      player: {
        id: 'p1', name: 'Tester',
        getPosition: () => ({ x: 0, y: 2, z: 0 }), setPosition: () => {}, setVelocity: () => {},
        applyImpulse: () => {}, respawn: () => {}, damage: () => {}, heal: () => {},
        getHealth: () => 100, setHealth: () => {}, getMaxHealth: () => 100
      },
      playerBodyId: 'p1',
      log: () => undefined
    });
    runtime.runWorldScript(
      'local p = Instance.new("Part", nil, { Name = "GhostPart", Visible = false, Position = Vector3.new(0, 3, 0) })'
    );
    await runtime.whenIdle();
    const spawned = runtime.world.findByName('GhostPart');
    expect(spawned?.visible).toBe(false);
    expect(spawned?.mesh.visible).toBe(false);
    runtime.dispose();
  });

  it('skips visible: false in createInstancedBatches/buildInstancedBatch and preserves hidden models during culling', () => {
    const visibleBlock = part({ id: 'b_vis', visible: true });
    const hiddenBlock = part({ id: 'b_hid', visible: false });
    const batches = createInstancedBatches([visibleBlock, hiddenBlock]);
    expect(batches).toHaveLength(1);
    expect(batches[0].count).toBe(1);
    expect(buildInstancedBatch([hiddenBlock], 'box')).toBeNull();

    const scene = new THREE.Scene();
    const physics = new PhysicsWorld();
    const hiddenModel = part({
      id: 'm_hid',
      type: 'model',
      visible: false,
      position: { x: 0, y: 0, z: -10 }
    });
    const loaded = loadWorldFromManifest(scene, { objects: [hiddenModel] }, physics);
    const modelMesh = loaded.meshes.find((m) => m.userData.id === 'm_hid')!;
    expect(modelMesh.visible).toBe(false);
    expect(modelMesh.userData.authoredHidden).toBe(true);

    // Register extra targets so occlusion culling actually runs (>= 8 targets, >= 16 occluders)
    for (let i = 0; i < 10; i++) {
      const dummy = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
      dummy.position.set(i * 5, 0, -5);
      registerOcclusionTarget(dummy);
    }
    setOccluderBoxes(new Float32Array(16 * 6));
    const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
    cam.position.set(0, 0, 10);
    cam.lookAt(0, 0, -10);
    cam.updateMatrixWorld();

    updateDistanceCulling(cam);
    updateOcclusionCulling(cam);
    expect(modelMesh.visible).toBe(false);
    loaded.dispose();
  });
});

describe('M2 Feature 7b: Unified Collider Semantics Parity', () => {
  it('matches buildNodeBody and createObjectBody across physical & trigger types', () => {
    const cases: Array<{ obj: StudioObject; expectedType: string; expectedTrigger: boolean }> = [
      { obj: part({ id: 'u_block', type: 'block' }), expectedType: 'static', expectedTrigger: false },
      { obj: part({ id: 'u_spawn', type: 'spawn' }), expectedType: 'static', expectedTrigger: false },
      { obj: part({ id: 'u_plat', type: 'platform' }), expectedType: 'kinematic', expectedTrigger: false },
      { obj: part({ id: 'u_haz', type: 'hazard', canCollide: false }), expectedType: 'static', expectedTrigger: true },
      { obj: part({ id: 'u_jp', type: 'jump_pad', canCollide: false }), expectedType: 'static', expectedTrigger: true },
      { obj: part({ id: 'u_coin', type: 'coin', canCollide: false }), expectedType: 'static', expectedTrigger: true }
    ];

    for (const { obj, expectedType, expectedTrigger } of cases) {
      const playBody = buildNodeBody(obj);
      const pubBody = createObjectBody(obj);
      expect(playBody).not.toBeNull();
      expect(pubBody).not.toBeNull();
      expect(playBody!.type).toBe(expectedType);
      expect(pubBody!.type).toBe(expectedType);
      expect(playBody!.isTrigger).toBe(expectedTrigger);
      expect(pubBody!.isTrigger).toBe(expectedTrigger);
      expect(playBody!.shape).toEqual(pubBody!.shape);
      if (expectedTrigger) {
        expect(playBody!.canTouch).toBe(true);
        expect(pubBody!.canTouch).toBe(true);
      }
      // Inert (canCollide: false, canQuery: false) returns null for every physical type
      const inert = { ...obj, canCollide: false, canQuery: false };
      expect(buildNodeBody(inert)).toBeNull();
      expect(createObjectBody(inert)).toBeNull();
    }
  });

  it('returns null from both builders for all non-physical types', () => {
    const nonPhysical: StudioObjectType[] = [
      'script', 'local_script', 'module_script', 'sound', 'light', 'agent',
      'folder', 'model', 'terrain', 'constraint', 'particle'
    ];
    for (const type of nonPhysical) {
      const obj = part({ id: `np_${type}`, type });
      expect(buildNodeBody(obj)).toBeNull();
      expect(createObjectBody(obj)).toBeNull();
    }
  });
});

describe('M2 Feature 7c: Raycastable Pass-Through (canCollide: false, canQuery: true)', () => {
  for (const useWasmBroadphase of [false, true]) {
    const modeLabel = useWasmBroadphase ? 'WASM' : 'TS';

    it(`[${modeLabel}] lets CharacterPhysicsController fall through pass-through floor while raycasts hit it`, () => {
      const world = new PhysicsWorld({ x: 0, y: -18, z: 0 });
      world.useWasmBroadphase = useWasmBroadphase;

      const passFloor = createObjectBody(
        part({
          id: 'pass_floor',
          position: { x: 0, y: 4, z: 0 },
          scale: { x: 10, y: 1, z: 10 },
          canCollide: false,
          canQuery: true
        })
      )!;
      const solidFloor = createObjectBody(
        part({
          id: 'solid_floor',
          position: { x: 0, y: 0, z: 0 },
          scale: { x: 10, y: 1, z: 10 },
          canCollide: true,
          canQuery: true
        })
      )!;
      const inertFloor = createObjectBody(
        part({
          id: 'inert_floor',
          position: { x: 0, y: 7, z: 0 },
          scale: { x: 10, y: 1, z: 10 },
          canCollide: false,
          canQuery: false
        })
      );
      expect(inertFloor).toBeNull();

      world.addBody(passFloor);
      world.addBody(solidFloor);

      // Explicit raycast hits pass-through floor, while occluder collection excludes it
      const rayHit = world.raycast({ x: 0, y: 8, z: 0 }, { x: 0, y: -1, z: 0 }, 20);
      expect(rayHit.hit).toBe(true);
      expect(rayHit.bodyId).toBe(passFloor.id);
      expect(setOccludersFromPhysics(world)).toBe(1);

      // Character standing right above pass-through floor falls straight through to solid floor
      const player = new RigidBody({
        id: 'player',
        type: 'dynamic',
        mass: 1,
        position: { x: 0, y: 5.5, z: 0 },
        shape: { type: 'box', halfExtents: { x: 0.4, y: 0.9, z: 0.4 } }
      });
      world.addBody(player);
      const controller = new CharacterPhysicsController(player, world);

      for (let i = 0; i < 6; i++) {
        controller.update({ x: 0, y: 0 }, false, false, 1 / 60);
        world.step(1 / 60);
      }
      expect(controller.getGrounded()).toBe(false);

      for (let i = 0; i < 60; i++) {
        controller.update({ x: 0, y: 0 }, false, false, 1 / 60);
        world.step(1 / 60);
      }
      expect(player.position.y).toBeLessThan(2.5);
      expect(controller.getGrounded()).toBe(true);
    });
  }

  it('toggles isPassThrough (not isTrigger) on Lua CanCollide and supports pass-through models', () => {
    const scene = new THREE.Scene();
    const physics = new PhysicsWorld();
    const world = new RuntimeWorld(scene, physics);
    const node = world.spawn(part({ id: 'lua_pass', position: { x: 0, y: 2, z: 0 } }));
    const proxy = createLuaNode(node, {
      world,
      player: {
        id: 'p1', name: 'Tester',
        getPosition: () => ({ x: 0, y: 2, z: 0 }), setPosition: () => {}, setVelocity: () => {},
        applyImpulse: () => {}, respawn: () => {}, damage: () => {}, heal: () => {},
        getHealth: () => 100, setHealth: () => {}, getMaxHealth: () => 100
      },
      audio: { play: () => {}, setListener: () => {}, setMuted: () => {}, isMuted: () => false } as never,
      state: { notify: () => {}, setLeaderboard: () => {} } as never,
      log: () => {},
      setSpawnPoint: () => {},
      getSpawnPoint: () => ({ x: 0, y: 0, z: 0 }),
      getTime: () => 0
    });

    proxy.CanCollide = false;
    expect(node.body?.isPassThrough).toBe(true);
    expect(node.body?.isTrigger).toBe(false);
    expect(world.raycast({ x: 0, y: 2, z: 10 }, { x: 0, y: 0, z: -1 }, 30).hit).toBe(true);

    proxy.CanCollide = true;
    expect(node.body?.isPassThrough).toBe(false);

    const passModel = part({ id: 'm_pass', type: 'model', canCollide: false, canQuery: true });
    const modelBody = buildModelBody(passModel, { x: 2, y: 2, z: 2 });
    expect(modelBody.isPassThrough).toBe(true);
    expect(modelBody.canQuery).toBe(true);
    expect(modelBody.canTouch).toBe(false);
  });
});
