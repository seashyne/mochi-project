// Verifies sun corona separation (no double-ring), tightened close-range player
// shadows + sky-bounce fill, PBR depth shader (POM, micro-shadow, cavity AO,
// macro anti-tiling, matte roughness floor), metric UV tiling parity, and world.setTime.

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CelestialSky } from '../src/engine/environment/celestialSky';
import { createSunCoronaTexture } from '../src/engine/environment/celestialSkyHelpers';
import { SceneEnvironment } from '../src/engine/environment/SceneEnvironment';
import {
  DEFAULT_SHADOW_HALF_EXTENT,
  MIN_SHADOW_HALF_EXTENT
} from '../src/engine/environment/sceneEnvironmentHelpers';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import {
  getMaterialPreset,
  getMaterialSurfaceProfile,
  MATERIAL_PRESETS
} from '../src/engine/materials/materialPresets';
import { applyMetricUvScale, tileMetersForSurface } from '../src/engine/materials/metricUvScale';
import { applyPbrDepthEnhancement } from '../src/engine/materials/pbrDepthShader';
import { createInstancedBatches } from '../src/engine/scene/instancedBatch';
import { buildObjectMesh as buildRuntimeMesh } from '../src/engine/scene/objectMeshes';
import { buildObjectMesh as buildStudioMesh } from '../src/engine/studio/studioMeshBuilder';
import { createRuntimeMaterial, setRuntimeTextureResolver } from '../src/engine/scene/runtimeMaterial';
import { LiveNode } from '../src/engine/runtime/liveNode';
import { buildWorldApi } from '../src/engine/runtime/luaWorldApi';
import { createLightingApi } from '../src/engine/runtime/luaLightingApi';
import type { StudioObject } from '../src/engine/studio/types';

function makeBlock(overrides: Partial<StudioObject> = {}): StudioObject {
  return {
    id: 'block_1',
    name: 'Grass_Terrain',
    type: 'block',
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 80, y: 1, z: 80 },
    color: '#22c55e',
    material: 'plastic',
    materialTexture: 'grass_field',
    anchored: true,
    ...overrides
  };
}

function measureMaxUv(geom: THREE.BufferGeometry): { maxU: number; maxV: number } {
  const uv = geom.getAttribute('uv');
  let maxU = 0;
  let maxV = 0;
  for (let i = 0; i < uv.count; i++) {
    maxU = Math.max(maxU, Math.abs(uv.getX(i)));
    maxV = Math.max(maxV, Math.abs(uv.getY(i)));
  }
  return { maxU, maxV };
}

describe('Lighting, Sun Corona, PBR Depth, Metric UVs & world.setTime', () => {
  it('uses a dedicated soft radial corona texture for sunHalo instead of reusing sun.png', () => {
    const corona = createSunCoronaTexture();
    const scene = new THREE.Scene();
    const sky = new CelestialSky(scene);
    sky.apply(STARTER_ENVIRONMENT);
    const sprites: THREE.Sprite[] = [];
    scene.traverse((obj) => {
      if (obj instanceof THREE.Sprite) sprites.push(obj);
    });
    const sunHalo = sprites.find((s) => s.name === 'CelestialSunHalo') ?? sprites[0];
    const sunSprite = sprites.find((s) => s.name === 'CelestialSun') ?? sprites[1];

    expect(sunSprite).toBeDefined();
    expect(sunHalo).toBeDefined();
    expect(sunHalo.material.map).toBe(corona);
    expect(sunHalo.material.map).not.toBe(sunSprite.material.map);
    sky.dispose();
  });

  it('tightens close-range shadow frustum to 32m half-extent and adds opposite sky-bounce fill', () => {
    expect(DEFAULT_SHADOW_HALF_EXTENT).toBe(65);
    expect(MIN_SHADOW_HALF_EXTENT).toBe(32);
    const scene = new THREE.Scene();
    const env = new SceneEnvironment(scene, { ...STARTER_ENVIRONMENT });
    const skyFill = scene.children.find((c) => c.name === 'EnvironmentSkyFill');
    const sunLight = scene.children.find((c) => c.name === 'EnvironmentSun') as THREE.DirectionalLight;
    expect(skyFill).toBeInstanceOf(THREE.DirectionalLight);
    expect((skyFill as THREE.DirectionalLight).castShadow).toBe(false);
    expect(sunLight).toBeInstanceOf(THREE.DirectionalLight);
    expect(sunLight.shadow.camera.right).toBe(65);

    env.update(0.016, new THREE.Vector3(0, 6, 10), new THREE.Vector3(0, 1, 0));
    expect(sunLight.shadow.camera.right).toBe(32);

    env.update(0.016, new THREE.Vector3(150, 80, 150), new THREE.Vector3(0, 0, 0));
    expect(sunLight.shadow.camera.right).toBeGreaterThan(85);

    env.dispose();
    expect(scene.children.find((c) => c.name === 'EnvironmentSkyFill')).toBeUndefined();
  });

  it('exposes full 5-channel PBR presets (color, normal, roughness, height, ao) with matte nature profiles', () => {
    for (const preset of MATERIAL_PRESETS) {
      expect(preset.maps.height).toBe(`/materials/${preset.id}/height.jpg`);
      expect(preset.maps.ao).toBe(`/materials/${preset.id}/ao.jpg`);
    }
    expect(getMaterialPreset('metal_plate')?.maps.metalness).toBe('/materials/metal_plate/metalness.jpg');
    expect(getMaterialPreset('wood_planks')?.maps.metalness).toBe('/materials/wood_planks/metalness.jpg');

    const grass = getMaterialSurfaceProfile('grass_field');
    expect(grass.minRoughness).toBeGreaterThanOrEqual(0.78);
    expect(grass.parallaxScale).toBeGreaterThan(0.03);
    expect(grass.normalStrength).toBeGreaterThan(1.3);
    expect(grass.macroVariation).toBeGreaterThan(0.14);

    const marble = getMaterialSurfaceProfile('marble_white');
    expect(marble.minRoughness).toBeLessThan(0.2);
    expect(marble.parallaxScale).toBe(0);
  });

  it('compiles PBR depth shader patches cleanly with POM, micro-shadow, cavity AO, and macro variation', () => {
    const dummyColor = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
    const dummyNormal = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1);
    const dummyHeight = new THREE.DataTexture(new Uint8Array([180, 180, 180, 255]), 1, 1);
    const dummyAo = new THREE.DataTexture(new Uint8Array([220, 220, 220, 255]), 1, 1);

    setRuntimeTextureResolver(() => ({
      map: dummyColor,
      normalMap: dummyNormal,
      roughnessMap: null,
      aoMap: dummyAo,
      heightMap: dummyHeight,
      presetId: 'brick_red',
      category: 'masonry'
    }));

    try {
      const mat = createRuntimeMaterial(
        { material: 'plastic', materialTexture: 'brick_red' },
        { roughness: 0.48, metalness: 0.06 },
        false
      ) as THREE.MeshStandardMaterial;

      expect(mat.normalScale.x).toBeGreaterThan(1.4);
      expect(mat.aoMap).toBe(dummyAo);
      expect(mat.aoMap?.channel).toBe(0);
      expect(mat.customProgramCacheKey()).toBe('mochi-pbr-pom-v1');

      const mockShader = {
        uniforms: {} as Record<string, { value: unknown }>,
        vertexShader: THREE.ShaderLib.standard.vertexShader,
        fragmentShader: THREE.ShaderLib.standard.fragmentShader
      };
      mat.onBeforeCompile(mockShader as never, {} as never);

      expect(mockShader.uniforms.uMochiHeightMap?.value).toBe(dummyHeight);
      expect(mockShader.uniforms.uMochiParallax?.value).toBeGreaterThan(0.04);
      expect(mockShader.vertexShader).toContain('vMochiWorldPos');
      expect(mockShader.fragmentShader).toContain('#define MOCHI_HEIGHT_MAP');
      expect(mockShader.fragmentShader).toContain('mochiParallaxOcclude');
      expect(mockShader.fragmentShader).toContain('mochiMicroShadow');
      expect(mockShader.fragmentShader).toContain('textureGrad');
      expect(mockShader.fragmentShader).toContain('texture2D( map, mochiUv )');
      expect(mockShader.fragmentShader).toContain('texture2D( aoMap, mochiUv )');
    } finally {
      setRuntimeTextureResolver(null);
    }

    // Fallback path without heightMap still adds cavity & macro depth.
    const cdnMat = new THREE.MeshStandardMaterial({ normalMap: dummyNormal });
    applyPbrDepthEnhancement(cdnMat, {
      presetId: 'cdn:grass_101',
      category: 'nature',
      hasNormalMap: true
    });
    expect(cdnMat.customProgramCacheKey()).toBe('mochi-pbr-depth-v1');
    expect(cdnMat.userData.__mochiPbrDepth.minRoughness).toBeGreaterThanOrEqual(0.7);
  });

  it('scales metric UVs cleanly across Studio, Runtime, InstancedBatch, and live LiveNode resizing', () => {
    const floor = makeBlock({ scale: { x: 80, y: 1, z: 80 }, materialTexture: 'grass_field' });
    const tile = tileMetersForSurface(floor);
    expect(tile).toBe(3.0);

    const studioMesh = buildStudioMesh(floor) as THREE.Mesh;
    const runtimeMesh = buildRuntimeMesh(floor) as THREE.Mesh;
    expect(measureMaxUv(studioMesh.geometry).maxU).toBeCloseTo(80 / tile, 2);
    expect(measureMaxUv(runtimeMesh.geometry).maxU).toBeCloseTo(80 / tile, 2);

    // LiveNode.setScale dynamically updates UVs without stretching.
    const node = new LiveNode({ ...floor, scale: { x: 80, y: 1, z: 80 } }, runtimeMesh);
    node.setScale(12, 6, 12);
    expect(measureMaxUv(runtimeMesh.geometry).maxU).toBeCloseTo(12 / tile, 2);

    // Instanced batches keep differently-sized tiled surfaces in distinct scale buckets
    // while untextured plastic blocks still merge into a single batch.
    const smallBrick = makeBlock({ id: 'b2', scale: { x: 4, y: 4, z: 1 }, materialTexture: 'brick_red' });
    const bigBrick = makeBlock({ id: 'b3', scale: { x: 20, y: 4, z: 1 }, materialTexture: 'brick_red' });
    const brickBatches = createInstancedBatches([smallBrick, bigBrick]);
    expect(brickBatches.length).toBe(2);

    const plainA = makeBlock({ id: 'p1', scale: { x: 4, y: 1, z: 4 }, materialTexture: undefined });
    const plainB = makeBlock({ id: 'p2', scale: { x: 20, y: 2, z: 10 }, materialTexture: undefined });
    const plainBatches = createInstancedBatches([plainA, plainB]);
    expect(plainBatches.length).toBe(1);

    // Cylinder uses integer circumference repeats to avoid UV seam breaks.
    const pillar = makeBlock({ type: 'cylinder', scale: { x: 3, y: 9, z: 3 }, materialTexture: 'stone_paving' });
    const cylMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 24));
    applyMetricUvScale(cylMesh, pillar);
    const { maxU } = measureMaxUv(cylMesh.geometry);
    expect(Math.abs(maxU - Math.round(maxU))).toBeLessThan(1e-4);
  });

  it('implements world.setTime for HH:MM strings and numeric hours without error', () => {
    const lightingApi = createLightingApi();
    const logs: string[] = [];
    const worldApi = buildWorldApi(
      {
        world: {
          create: () => { throw new Error('unused'); },
          findByName: () => undefined,
          getAll: () => [],
          count: () => 0,
          setGravity: () => undefined,
          getGravity: () => ({ x: 0, y: -25, z: 0 }),
          getSpawnPoints: () => [],
          resolveSpawnPoint: () => ({ x: 0, y: 2, z: 0 })
        },
        audio: { play: () => undefined, loadSample: async () => undefined },
        lightingApi,
        setSpawnPoint: () => undefined,
        getSpawnPoint: () => ({ x: 0, y: 2, z: 0 }),
        getTime: () => 0,
        log: (_lvl, msg) => logs.push(msg)
      } as never,
      { resolveNode: () => undefined, wrapNode: () => ({}) }
    );

    const setTime = worldApi.setTime as (...args: unknown[]) => void;
    expect(typeof setTime).toBe('function');

    setTime('12:00');
    expect(lightingApi.ClockTime).toBeCloseTo(12, 2);

    setTime(worldApi, '18:30');
    expect(lightingApi.ClockTime).toBeCloseTo(18.5, 2);

    setTime(6.25);
    expect(lightingApi.ClockTime).toBeCloseTo(6.25, 2);
    expect(logs.length).toBe(3);
  });
});
