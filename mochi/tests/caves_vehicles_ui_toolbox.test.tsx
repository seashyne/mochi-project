// End-to-end verification of the 4 engine & Studio upgrades:
// 1. 3D Caves, Walkthrough Tunnels & Overhang Voxel Terrain (brush, biome, split floor/roof colliders, Lua API)
// 2. 3D Angular RigidBody & 4-Wheel Raycast Vehicle Suspension (Rust WASM kernel vs TS parity + PhysicsWorld)
// 3. Interactive 2D Visual GUI Editor (pointer drag, 4-corner resize handles, runnable ScreenGui Luau sync)
// 4. Community Creator Prefab Marketplace (multi-part model sharing & insertion, starter catalog)

import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  PhysicsWorld, RaycastVehicle, RigidBody, initWasmPhysics,
  stepVehicleSuspensionTs, stepVehicleSuspensionWasm, type VehicleSuspensionParams
} from '../src/engine/physics';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { createTerrainData, decodeTerrainGrid } from '../src/engine/terrain/data/codec';
import { applyTerrainBrush } from '../src/engine/terrain/brushes/sculpt';
import { animateTerrainWater, syncTerrainWaterSurface } from '../src/engine/terrain/water/surface';
import { generateTerrainBiome } from '../src/engine/terrain/generation/biomes';
import { buildTerrainGeometry } from '../src/engine/terrain/meshing/geometry';
import { buildTerrainBodies } from '../src/engine/terrain/collision/bodies';
import { AdvancedFeatureRuntime } from '../src/engine/studio/advancedRuntime';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { ScriptContext } from '../src/engine/runtime/scriptContext';
import { StudioUiEditor } from '../src/components/studio/StudioUiEditor';
import { INITIAL_UI_NODES, computeDragPatch, generateStarterGuiLua } from '../src/components/studio/studioUiEditor.helpers';
import { StudioPublicToolboxPanel } from '../src/components/studio/StudioPublicToolboxPanel';
import { COMMUNITY_STARTER_PREFABS, buildToolboxPayload, instantiateToolboxEntry } from '../src/components/studio/toolboxCommunityPrefabs';
import type { StudioObject } from '../src/engine/studio/types';

describe('1. 3D Caves, Walkthrough Tunnels & Overhang Voxel Terrain', () => {
  it('carves a 3D walkthrough cave with the cave brush and emits floor + suspended roof geometry and colliders', () => {
    const base = createTerrainData(16, 16);
    const carved = applyTerrainBrush(base, 8, 8, {
      tool: 'cave', radius: 3, strength: 2, material: 'rock', flattenHeight: 2
    });
    expect(carved.caveFloors).toBeDefined();
    expect(carved.caveCeilings).toBeDefined();

    const grid = decodeTerrainGrid(carved)!;
    const centerIdx = 8 * grid.width + 8;
    expect(grid.caveFloors![centerIdx]).toBe(1);
    expect(grid.caveCeilings![centerIdx]).toBeGreaterThan(grid.caveFloors![centerIdx]);
    expect(grid.heights[centerIdx]).toBeGreaterThan(grid.caveCeilings![centerIdx]);

    const geom = buildTerrainGeometry(carved, { greedy: true });
    expect(Number(geom.userData.caveQuads)).toBeGreaterThan(0);

    const terrainObj: StudioObject = {
      id: 'terrain_cave_test', name: 'CaveTerrain', type: 'terrain',
      position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 },
      color: '#4f9a4a', terrain: carved
    };
    const bodies = buildTerrainBodies(terrainObj);
    const roofBodies = bodies.filter((b) => b.userData.caveRoof === true);
    expect(roofBodies.length).toBeGreaterThan(0);
    expect(roofBodies[0].getAABB().min.y).toBeGreaterThanOrEqual(4);
  });

  it('generates the cavern biome and supports workspace.Terrain:CarveTunnel / CarveCave in Luau', async () => {
    const cavern = generateTerrainBiome('cavern', 20, 20);
    expect(cavern.caveFloors).toBeDefined();
    expect(cavern.caveCeilings).toBeDefined();

    const scene = new THREE.Scene();
    const physics = new PhysicsWorld();
    const world = new RuntimeWorld(scene, physics);
    const features = new AdvancedFeatureRuntime(scene, physics);
    const terrainNode = world.spawn({
      id: 'terrain_cavern_node', name: 'Terrain', type: 'terrain',
      position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 },
      color: '#4f9a4a', anchored: true, canCollide: true,
      terrain: generateTerrainBiome('mountains', 20, 20)
    });
    features.mount([terrainNode.def]);

    let rebuiltCount = 0;
    const deps = {
      world,
      player: {
        getPosition: () => ({ x: 0, y: 4, z: 0 }), setPosition: () => undefined,
        getVelocity: () => ({ x: 0, y: 0, z: 0 }), setVelocity: () => undefined,
        getSpawnPoint: () => ({ x: 0, y: 4, z: 0 }), setSpawnPoint: () => undefined
      },
      audio: { play: () => undefined, stopAll: () => undefined, setMuted: () => undefined, isMuted: () => false },
      state: {
        addScore: () => undefined, getScore: () => 0, showNotification: () => undefined,
        getSnapshot: () => ({ scores: {}, notification: null })
      },
      log: () => undefined,
      setSpawnPoint: () => undefined,
      getSpawnPoint: () => ({ x: 0, y: 4, z: 0 }),
      getTime: () => 0,
      onTerrainUpdated: (obj: StudioObject) => { rebuiltCount += 1; features.rebuildTerrain(obj); }
    };

    const ctx = new ScriptContext({
      node: terrainNode,
      code: `
        workspace.Terrain:CarveTunnel(Vector3.new(0, 4, -10), Vector3.new(0, 4, 10), 4)
        workspace.Terrain:CarveCave(Vector3.new(0, 4, 0), 5)
      `,
      deps: deps as never,
      state: STARTER_ENVIRONMENT
    });
    await ctx.start();

    expect(rebuiltCount).toBe(2);
    expect(terrainNode.def.terrain?.caveFloors).toBeDefined();
    expect(terrainNode.def.terrain?.caveCeilings).toBeDefined();
    expect(physics.getAllBodies().some((b) => b.userData.caveRoof === true)).toBe(true);

    ctx.dispose();
    features.dispose();
  });
});

describe('2. 3D Angular RigidBody & 4-Wheel Raycast Vehicle Suspension (Rust Kernel Parity)', () => {
  it('matches Rust WASM step_vehicle_suspension against the TypeScript reference', async () => {
    expect(await initWasmPhysics()).toBe(true);

    const velTs = new Float32Array([1.5, -0.8, 4.0, 0.05, 0.0, -0.02]);
    const velWasm = new Float32Array(velTs);
    const offsets = new Float32Array([-1.1, -0.4, 1.6, 1.1, -0.4, 1.6, -1.1, -0.4, -1.6, 1.1, -0.4, -1.6]);
    const hitDists = new Float32Array([0.85, 0.9, 0.8, 0.88]);
    const params: VehicleSuspensionParams = {
      invMass: 1 / 12, invInertia: 1 / 18, restLength: 1.25,
      springK: 48, damperC: 6.5, throttleForce: 28,
      steerYawRate: 1.4, brakeDamping: 0, lateralGrip: 7.5
    };
    const forward: [number, number] = [0, 1];

    const resTs = stepVehicleSuspensionTs(velTs, offsets, hitDists, params, forward, 1 / 60);
    const resWasm = stepVehicleSuspensionWasm(velWasm, offsets, hitDists, params, forward, 1 / 60);

    expect(resWasm).not.toBeNull();
    expect(resWasm!.groundedWheels).toBe(4);
    expect(resWasm!.groundedWheels).toBe(resTs.groundedWheels);
    for (let i = 0; i < 4; i++) expect(resWasm!.compressions[i]).toBeCloseTo(resTs.compressions[i], 5);
    for (let i = 0; i < 6; i++) expect(velWasm[i]).toBeCloseTo(velTs[i], 5);
  });

  it('drives and steers a 4-wheel RaycastVehicle over a static floor in PhysicsWorld', () => {
    const world = new PhysicsWorld();
    world.addBody(new RigidBody({
      id: 'ground', type: 'static', position: { x: 0, y: -0.5, z: 0 },
      shape: { type: 'box', halfExtents: { x: 50, y: 0.5, z: 50 } }
    }));
    const chassis = world.addBody(new RigidBody({
      id: 'car_chassis', type: 'dynamic', mass: 10, position: { x: 0, y: 1.1, z: 0 },
      shape: { type: 'box', halfExtents: { x: 1.2, y: 0.4, z: 2.0 } }
    }));

    const vehicle = new RaycastVehicle(chassis);
    vehicle.throttle = 1.0;
    vehicle.steer = 0.6;

    for (let step = 0; step < 20; step++) {
      expect(vehicle.step(world, 1 / 60).groundedWheels).toBeGreaterThan(0);
      world.step(1 / 60);
    }
    expect(chassis.position.z).toBeGreaterThan(0.05);
    expect(chassis.rotation.y).toBeGreaterThan(0.01);
  });
});

describe('3. Interactive 2D Visual GUI Editor (Drag, Resize Handles & Luau ScreenGui Sync)', () => {
  it('renders 4-corner resize handles, computes drag/resize patches, and exports a runnable ScreenGui Luau block', () => {
    const html = renderToString(<StudioUiEditor onApplyLuaUi={() => undefined} />);
    expect(html).toContain('ui-resize-nw');
    expect(html).toContain('ui-resize-ne');
    expect(html).toContain('ui-resize-sw');
    expect(html).toContain('ui-resize-se');

    const baseSession = {
      nodeId: 'ui_1', startClientX: 100, startClientY: 100,
      startX: 30, startY: 6, startW: 40, startH: 12
    };
    expect(computeDragPatch({ ...baseSession, mode: 'move' }, 15, 20)).toEqual({ xPct: 45, yPct: 26 });
    expect(computeDragPatch({ ...baseSession, mode: 'se' }, 10, 8)).toEqual({ xPct: 30, yPct: 6, wPct: 50, hPct: 20 });

    const syncedLua = generateStarterGuiLua(INITIAL_UI_NODES, true);
    expect(syncedLua).toContain('-- [BEGIN StudioStarterGui]');
    expect(syncedLua).toContain('Instance.new("ScreenGui", playerGui)');
    expect(syncedLua).toContain('Instance.new("TextButton", screenGui)');
    expect(syncedLua).toContain('Color3.fromHex("#22c55e")');
    expect(syncedLua).toContain('-- [END StudioStarterGui]');
  });
});

describe('4. Community Creator Prefab Marketplace (Multi-Part Model Share & Insert)', () => {
  it('renders starter prefabs, shows the Share button for selectedObject, and serializes/instantiates multi-part models', () => {
    const parentModel: StudioObject = {
      id: 'model_tower', name: 'GuardTower', type: 'model',
      position: { x: 0, y: 2, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 2, y: 4, z: 2 }, color: '#64748b'
    };
    const roofPart: StudioObject = {
      id: 'part_roof', parentId: 'model_tower', name: 'TowerRoof', type: 'ramp',
      position: { x: 0, y: 5, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 2.5, y: 1.5, z: 2.5 }, color: '#ef4444'
    };

    const html = renderToString(
      <StudioPublicToolboxPanel
        token={null}
        selectedObject={parentModel}
        objects={[parentModel, roofPart]}
        onInsertObject={() => undefined}
      />
    );
    expect(html).toContain('Cyber Speeder Vehicle');
    expect(html).toContain('GuardTower');
    expect(COMMUNITY_STARTER_PREFABS.length).toBeGreaterThanOrEqual(5);

    const payload = buildToolboxPayload(parentModel, [parentModel, roofPart]);
    const inserted: StudioObject[] = [];
    const count = instantiateToolboxEntry(
      { id: 'test_tower', creatorName: 'You', kind: 'model', name: 'GuardTower', description: '2-part tower', payload, usesCount: 1, verified: true },
      (_type, preset) => { if (preset) inserted.push(preset); }
    );

    expect(count).toBe(2);
    expect(inserted).toHaveLength(2);
    expect(inserted[0].name).toBe('GuardTower');
    expect(inserted[1].name).toBe('TowerRoof');
    expect(inserted[1].parentId).toBe(inserted[0].id);
  });

  it('carves swimmable water pools with the water brush, animates 3D waves, supports Space swimUp, and floats in standalone WaterVolume parts', () => {
    const base = generateTerrainBiome('flat', 12, 12);
    const watered = applyTerrainBrush(base, 6, 6, {
      tool: 'water', radius: 3, strength: 2, material: 'water', flattenHeight: 1
    });
    expect(watered.waterLevel).toBeGreaterThanOrEqual(2.4);

    const host = new THREE.Object3D();
    syncTerrainWaterSurface(host, watered);
    const waterMesh = host.getObjectByName('TerrainWaterSurface') as THREE.Mesh;
    expect(waterMesh).toBeDefined();
    const posBefore = (waterMesh.geometry.getAttribute('position').array as Float32Array)[1];
    expect(animateTerrainWater(host, 1.25)).toBe(1);
    const posAfter = (waterMesh.geometry.getAttribute('position').array as Float32Array)[1];
    expect(posAfter).not.toBe(posBefore);

    const scene = new THREE.Scene();
    const physics = new PhysicsWorld();
    const features = new AdvancedFeatureRuntime(scene, physics);
    const poolPart: StudioObject = {
      id: 'pool_1', name: 'WaterPoolVolume', type: 'block',
      position: { x: 20, y: 2, z: 20 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 8, y: 4, z: 8 },
      color: '#2f89d8', tags: ['Water']
    };
    const terrainObj: StudioObject = {
      id: 't_water', name: 'Terrain', type: 'terrain',
      position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 },
      color: '#4f9a4a', terrain: watered
    };
    features.mount([terrainObj, poolPart]);

    // Safe spawn elevation lifts a buried y=0.1 spawn above the terrain/water surface
    const safeSpawn = features.resolveSafeSpawnPosition({ x: 0, y: 0.1, z: 0 });
    expect(safeSpawn.y).toBeGreaterThan(4);

    // Active swimUp (Space key) inside the standalone 3D WaterPoolVolume at (20, 1.5, 20)
    let swimmerVel = { x: 0, y: -1, z: 0 };
    const sample = features.applyPlayerSurfacePhysics(
      {
        getPosition: () => ({ x: 20, y: 1.5, z: 20 }),
        getVelocity: () => swimmerVel,
        setVelocity: (v) => { swimmerVel = v; }
      },
      1 / 60,
      { swimUp: true }
    );
    expect(sample?.material).toBe('water');
    expect(swimmerVel.y).toBeGreaterThanOrEqual(5.4);
    features.dispose();
  });
});
