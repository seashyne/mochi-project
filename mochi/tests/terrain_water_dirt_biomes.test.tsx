// End-to-end verification of the real Terrain system:
// - 11 materials (grass, dirt, mud, sand, rock, snow, water, lava, asphalt, ice, basalt)
// - True vertex color rendering (no green tint override on vertexColors meshes)
// - Translucent water surface mesh (`TerrainWaterSurface`) and `waterLevel` persistence
// - 7 procedural biomes (`hills`, `flat`, `island`, `river`, `lake`, `mountains`, `dunes`)
// - Live 3D Studio brush ring cursor (`TerrainBrushCursor`)
// - Water buoyancy/swimming, mud wading, and lava updraft in `AdvancedFeatureRuntime`
// - Live Lua `workspace.Terrain` (`FillBall`, `FillBlock`, `GenerateBiome`, `SetWaterLevel`, `GetMaterialAt`)

import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

import {
  DEFAULT_TERRAIN_BRUSH,
  TERRAIN_MATERIALS
} from '../src/engine/terrain/types';
import {
  createTerrainData,
  decodeTerrainGrid,
  normalizeTerrainData
} from '../src/engine/terrain/data/codec';
import { fillTerrainMaterial, fillTerrainRegion } from '../src/engine/terrain/regions/fill';
import { generateTerrainBiome, TERRAIN_BIOMES } from '../src/engine/terrain/generation/biomes';
import { resolveTerrainBrushHit } from '../src/engine/studio/terrain/hit';
import { sampleTerrainWorld } from '../src/engine/terrain/collision/sample';
import { syncTerrainWaterSurface } from '../src/engine/terrain/water/surface';
import { updateTerrainBrushCursor } from '../src/engine/studio/terrain/cursor';
import { applyMeshAppearance, buildObjectMesh } from '../src/engine/studio/studioMeshBuilder';
import { buildTerrainBodies } from '../src/engine/terrain/collision/bodies';
import { applyTerrainBrush } from '../src/engine/terrain/brushes/sculpt';
import { AdvancedFeatureRuntime } from '../src/engine/studio/advancedRuntime';
import { attachWorld } from '../src/engine/scene/attachWorld';
import { PhysicsWorld, RigidBody } from '../src/engine/physics';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { ScriptContext } from '../src/engine/runtime/scriptContext';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { StudioTerrainTools } from '../src/components/studio/StudioTerrainTools';
import type { StudioObject } from '../src/engine/studio/types';

function makeTerrainObj(terrain = createTerrainData(16, 16)): StudioObject {
  return {
    id: 'terrain_test',
    name: 'Terrain',
    type: 'terrain',
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    color: '#4f9a4a',
    terrain
  };
}

describe('Real Terrain System (Sculpting, Water, Dirt, Ground, Biomes, Physics & Lua)', () => {
  it('supports all 11 terrain materials and persists waterLevel through codec normalization', () => {
    expect(TERRAIN_MATERIALS).toEqual([
      'grass', 'rock', 'sand', 'snow', 'mud', 'lava', 'water',
      'dirt', 'asphalt', 'ice', 'basalt'
    ]);
    const dirtFilled = fillTerrainMaterial(createTerrainData(8, 8), 'dirt', 3);
    const withWater = { ...dirtFilled, waterLevel: 2.4 };
    const normalized = normalizeTerrainData(withWater);
    expect(normalized).not.toBeNull();
    expect(normalized?.waterLevel).toBeCloseTo(2.4, 5);
    const grid = decodeTerrainGrid(normalized!)!;
    expect(grid.waterLevel).toBeCloseTo(2.4, 5);
    expect(TERRAIN_MATERIALS[grid.materials[0]]).toBe('dirt');
  });

  it('keeps Terrain vertexColors mesh material white so water, dirt, sand, and snow are not tinted green', () => {
    const obj = makeTerrainObj(generateTerrainBiome('island', 16, 16));
    const mesh = buildObjectMesh(obj) as THREE.Mesh;
    applyMeshAppearance(mesh, obj);
    const mat = mesh.material as THREE.MeshStandardMaterial;
    expect(mat.vertexColors).toBe(true);
    expect(mat.color.getHexString()).toBe('ffffff');
    // Island biome has waterLevel > 0, so the translucent water surface mesh must be attached
    const waterSurface = mesh.getObjectByName('TerrainWaterSurface') as THREE.Mesh | undefined;
    expect(waterSurface).toBeDefined();
    expect((waterSurface!.material as THREE.MeshStandardMaterial).transparent).toBe(true);
  });

  it('generates all 8 procedural biomes with authentic materials and water levels', () => {
    expect(TERRAIN_BIOMES).toHaveLength(8);
    for (const biome of TERRAIN_BIOMES) {
      const data = generateTerrainBiome(biome.id, 16, 16);
      const grid = decodeTerrainGrid(data);
      expect(grid).not.toBeNull();
      expect(grid!.heights.some((h) => h > 0)).toBe(true);
    }
    const island = generateTerrainBiome('island', 20, 20);
    expect((island.waterLevel ?? 0) > 0).toBe(true);
    const river = generateTerrainBiome('river', 20, 20);
    expect((river.waterLevel ?? 0) > 0).toBe(true);
  });

  it('attaches and removes the translucent TerrainWaterSurface mesh dynamically', () => {
    const host = new THREE.Mesh();
    const dry = fillTerrainMaterial(createTerrainData(8, 8), 'dirt', 3);
    syncTerrainWaterSurface(host, dry);
    expect(host.getObjectByName('TerrainWaterSurface')).toBeUndefined();

    syncTerrainWaterSurface(host, { ...dry, waterLevel: 4.0 });
    expect(host.getObjectByName('TerrainWaterSurface')).toBeDefined();

    syncTerrainWaterSurface(host, { ...dry, waterLevel: 0 });
    expect(host.getObjectByName('TerrainWaterSurface')).toBeUndefined();
  });

  it('renders the 3D TerrainBrushCursor ring in the Studio scene on hover and hides when brush is off', () => {
    const scene = new THREE.Scene();
    const obj = makeTerrainObj(generateTerrainBiome('flat', 8, 8));
    const mesh = buildObjectMesh(obj);
    scene.add(mesh);

    const hit = resolveTerrainBrushHit(mesh, obj.terrain!, new THREE.Vector3(0, 4, 0));
    expect(hit).not.toBeNull();

    updateTerrainBrushCursor(scene, hit, { ...DEFAULT_TERRAIN_BRUSH, tool: 'paint', material: 'dirt', radius: 3 });
    const ring = scene.getObjectByName('TerrainBrushCursor') as THREE.Mesh | undefined;
    expect(ring).toBeDefined();
    expect(ring?.visible).toBe(true);

    updateTerrainBrushCursor(scene, null, null);
    expect(ring?.visible).toBe(false);
  });

  it('applies water buoyancy lift, mud wading drag, and lava updraft in AdvancedFeatureRuntime', () => {
    const scene = new THREE.Scene();
    const physics = new PhysicsWorld();
    const runtime = new AdvancedFeatureRuntime(scene, physics);

    const floodedDirt = { ...fillTerrainMaterial(createTerrainData(12, 12), 'dirt', 1), waterLevel: 4 };
    const terrainObj = makeTerrainObj(floodedDirt);
    runtime.mount([terrainObj]);

    let velocity = { x: 4, y: -3, z: 4 };
    const swimmer = {
      getPosition: () => ({ x: 0, y: 3, z: 0 }), // groundY=2, waterY=8 -> submergedDepth=5
      getVelocity: () => velocity,
      setVelocity: (v: { x: number; y: number; z: number }) => { velocity = v; }
    };

    const sample = runtime.applyPlayerSurfacePhysics(swimmer, 0.05);
    expect(sample?.material).toBe('water');
    expect((sample?.submergedDepth ?? 0) > 4).toBe(true);
    // Buoyancy lifts vertical velocity upward and damps horizontal speed
    expect(velocity.y).toBeGreaterThan(-3);
    expect(velocity.x).toBeLessThan(4);

    // Rebuild live with lava surface
    const lavaTerrain = fillTerrainMaterial(createTerrainData(12, 12), 'lava', 2);
    runtime.rebuildTerrain({ ...terrainObj, terrain: lavaTerrain });
    velocity = { x: 1, y: 0, z: 1 };
    runtime.applyPlayerSurfacePhysics(
      {
        getPosition: () => ({ x: 0, y: 4.2, z: 0 }),
        getVelocity: () => velocity,
        setVelocity: (v) => { velocity = v; }
      },
      0.05
    );
    expect(velocity.y).toBeGreaterThanOrEqual(11);
    runtime.dispose();
  });

  it('executes workspace.Terrain Lua API (GenerateBiome, FillBall, FillBlock, SetWaterLevel, GetMaterialAt)', async () => {
    const scene = new THREE.Scene();
    const physics = new PhysicsWorld();
    const world = new RuntimeWorld(scene, physics);
    const features = new AdvancedFeatureRuntime(scene, physics);
    const terrainNode = world.spawn(makeTerrainObj(generateTerrainBiome('flat', 16, 16)));
    features.mount([terrainNode.def]);

    const logs: string[] = [];
    const deps = {
      world,
      player: {
        getPosition: () => ({ x: 0, y: 4, z: 0 }),
        setPosition: () => undefined,
        getVelocity: () => ({ x: 0, y: 0, z: 0 }),
        setVelocity: () => undefined,
        getSpawnPoint: () => ({ x: 0, y: 4, z: 0 }),
        setSpawnPoint: () => undefined
      },
      audio: { play: () => undefined, stopAll: () => undefined, setMuted: () => undefined, isMuted: () => false },
      state: {
        addScore: () => undefined,
        getScore: () => 0,
        showNotification: () => undefined,
        getSnapshot: () => ({ scores: {}, notification: null })
      },
      log: (_level: string, msg: string) => logs.push(msg),
      setSpawnPoint: () => undefined,
      getSpawnPoint: () => ({ x: 0, y: 4, z: 0 }),
      getTime: () => 0,
      onTerrainUpdated: (obj: StudioObject) => features.rebuildTerrain(obj)
    };

    const code = `
      workspace.Terrain:GenerateBiome("flat", 16, 16)
      workspace.Terrain:FillBlock({ x = 0, y = 4, z = 0 }, { x = 8, y = 4, z = 8 }, "Dirt")
      workspace.Terrain:FillBall({ x = 6, y = 6, z = 6 }, 4, "Rock")
      workspace.Terrain:SetWaterLevel(3.5)
      local matCenter = workspace.Terrain:GetMaterialAt(0, 0)
      local waterH = workspace.Terrain:GetWaterHeightAt(0, 0)
      print("terrain_lua:" .. tostring(matCenter) .. ":" .. tostring(waterH))
    `;
    const ctx = new ScriptContext({
      node: terrainNode,
      code,
      deps: deps as never,
      state: STARTER_ENVIRONMENT
    });
    await ctx.start();

    expect(logs.some((l) => l.startsWith('terrain_lua:'))).toBe(true);
    expect(terrainNode.def.terrain?.waterLevel).toBe(3.5);
    expect(terrainNode.mesh.getObjectByName('TerrainWaterSurface')).toBeDefined();
    expect(sampleTerrainWorld(terrainNode.def, 6, 6).material).toBe('rock');

    ctx.dispose();
    features.dispose();
  });

  it('renders Water Level, Biome Generator, and Base Surface Fill controls in StudioTerrainTools', () => {
    const html = renderToString(
      <StudioTerrainTools
        brush={DEFAULT_TERRAIN_BRUSH}
        onBrushChange={vi.fn()}
        isSculpting={true}
        onToggleSculpting={vi.fn()}
        onAddTerrain={vi.fn()}
        onAddParticle={vi.fn()}
        onCreateConstraint={vi.fn()}
        selectionCount={1}
        waterLevel={2.4}
        onWaterLevelChange={vi.fn()}
        onGenerateBiome={vi.fn()}
        onFillMaterial={vi.fn()}
      />
    );
    expect(html).toContain('Water Level');
    expect(html).toContain('2.4');
    expect(html).toContain('Island &amp; Ocean');
    expect(html).toContain('River Valley');
    expect(html).toContain('Dirt');
    expect(fillTerrainRegion(createTerrainData(8, 8), { shape: 'ball', localX: 0, localY: 2, localZ: 0, radius: 3, material: 'dirt' })).toBeDefined();
  });

  it('carves a 1-voxel-deep swimmable riverbed collider for painted water cells and floats dynamic bodies in attachWorld', () => {
    // 1. Paint water across a flat h=2 (4m) field -> riverbed collider drops to 1 voxel (2m) so players swim in the 2m basin
    let data = generateTerrainBiome('flat', 6, 6);
    data = applyTerrainBrush(data, 3, 3, { ...DEFAULT_TERRAIN_BRUSH, tool: 'paint', material: 'water', radius: 10 });
    const bodies = buildTerrainBodies(makeTerrainObj(data));
    expect(bodies).toHaveLength(1);
    expect(bodies[0].getAABB().max.y).toBe(2);

    // 2. Mount a published manifest through attachWorld (real Player pipeline) and verify water mesh + buoyancy
    const scene = new THREE.Scene();
    const physics = new PhysicsWorld();
    const islandObj = makeTerrainObj({ ...fillTerrainMaterial(createTerrainData(10, 10), 'dirt', 1), waterLevel: 4 });
    const attachment = attachWorld(scene, JSON.stringify({ objects: [islandObj] }), physics);

    expect(scene.getObjectByName('TerrainWaterSurface')).toBeDefined();
    const crate = new RigidBody({
      id: 'floating_crate',
      type: 'dynamic',
      position: { x: 0, y: 3, z: 0 },
      velocity: { x: 2, y: -4, z: 0 },
      shape: { type: 'box', halfExtents: { x: 0.5, y: 0.5, z: 0.5 } },
      mass: 1
    });
    physics.addBody(crate);
    attachment.tick?.(0.05);
    expect(crate.velocity.y).toBeGreaterThan(-4);
    attachment.dispose();
  });
});
