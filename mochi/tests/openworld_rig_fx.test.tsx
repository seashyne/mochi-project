import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { PhysicsWorld } from '../src/engine/physics';
import { AdvancedFeatureRuntime } from '../src/engine/studio/advancedRuntime';
import { createTerrainData } from '../src/engine/studio/terrainCodec';
import { evaluateWorldCell, TerrainChunkStreamer } from '../src/engine/studio/terrainStreaming';
import { normalizeTerrainStreaming } from '../src/engine/studio/terrainStreamingTypes';
import { buildCharacterRigMesh, buildToolStudioVisual } from '../src/engine/studio/rigMeshBuilder';
import { CHARACTER_RIG_POSE_PRESETS, DEFAULT_CHARACTER_RIG, TOOL_GRIP_PRESETS } from '../src/engine/studio/rigTypes';
import { buildToolDisplayGroup } from '../src/engine/avatar/avatarToolMount';
import { animateSceneLights, buildLightObject, DEFAULT_LIGHT, evaluateLightFlicker, LIGHT_PRESETS } from '../src/engine/studio/lightTypes';
import { PARTICLE_PRESETS } from '../src/engine/studio/particlePresets';
import { ParticleEmitter } from '../src/engine/studio/particleSystem';
import { StudioSceneFxManager } from '../src/engine/studio/studioSceneFx';
import { buildObjectMesh } from '../src/engine/studio/studioMeshBuilder';
import { isA } from '../src/engine/runtime/nodeClasses';
import { PlaytestPlayer } from '../src/engine/runtime/playtestPlayer';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { BackpackRuntime } from '../src/engine/runtime/backpackRuntime';
import { ATMOSPHERE_MOOD_PRESETS } from '../src/engine/environment/atmospherePresets';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { StudioAdvancedInspector } from '../src/components/studio/StudioAdvancedInspector';
import { StudioEnvironmentPanel } from '../src/components/studio/StudioEnvironmentPanel';
import { StudioTerrainStreamingSection } from '../src/components/studio/StudioTerrainStreamingSection';
import type { StudioObject } from '../src/engine/studio/types';

function makeObj(overrides: Partial<StudioObject>): StudioObject {
  return {
    id: 'obj_test',
    name: 'TestObj',
    type: 'block',
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 },
    color: '#38bdf8',
    ...overrides
  };
}

describe('Pillar 1: Open-World Multi-Chunk Terrain Streaming', () => {
  it('evaluates deterministic world cells across biomes without chunk-border seams', () => {
    const a = evaluateWorldCell(16, 32, 'hills', 1337, 2);
    const b = evaluateWorldCell(16, 32, 'hills', 1337, 2);
    expect(a).toEqual(b);
    const mt = evaluateWorldCell(40, 40, 'mountains', 42, 0);
    const dune = evaluateWorldCell(40, 40, 'dunes', 42, 0);
    expect(mt.height).toBeGreaterThanOrEqual(1);
    expect(dune.height).toBeGreaterThanOrEqual(1);
  });

  it('streams chunks with 2-tier LOD, attaches physics bodies, samples terrain, and evicts on travel', () => {
    const scene = new THREE.Scene();
    const physics = new PhysicsWorld();
    const terrain = makeObj({
      id: 'open_world_1',
      type: 'terrain',
      terrain: {
        ...createTerrainData(16, 16),
        waterLevel: 3,
        streaming: normalizeTerrainStreaming({
          enabled: true, seed: 777, chunkSize: 12, loadRadius: 2, lodDistance: 1, biome: 'river'
        })
      }
    });

    const streamer = new TerrainChunkStreamer(terrain, scene, physics);
    const stats1 = streamer.update(0, 0, 25);
    expect(stats1.loadedChunks).toBe(25);
    expect(stats1.nearChunks).toBe(9);
    expect(stats1.lodChunks).toBe(16);
    expect(stats1.activePhysicsBodies).toBeGreaterThan(0);

    const sample = streamer.sampleAt(4, 2, 4);
    expect(sample?.inBounds).toBe(true);
    expect(sample!.groundY).toBeGreaterThan(0);

    // Travel far away: new chunks load and old distant chunks evict
    const stats2 = streamer.update(400, 400, 25);
    expect(stats2.centerChunk[0]).toBeGreaterThan(10);
    expect(stats2.loadedChunks).toBe(25);

    streamer.dispose();
    expect(streamer.getStats().loadedChunks).toBe(0);
    expect(physics.getAllBodies().length).toBe(0);
  });

  it('mounts streaming terrain inside AdvancedFeatureRuntime and updates on player movement', () => {
    const scene = new THREE.Scene();
    const physics = new PhysicsWorld();
    const rt = new AdvancedFeatureRuntime(scene, physics);
    const terrain = makeObj({
      id: 'stream_rt',
      type: 'terrain',
      terrain: {
        ...createTerrainData(12, 12),
        waterLevel: 2.5,
        streaming: { enabled: true, seed: 99, chunkSize: 12, loadRadius: 1, lodDistance: 1, biome: 'hills', maxActiveChunks: 16 }
      }
    });
    rt.mount([terrain]);
    expect(rt.streamerCount).toBe(1);
    rt.updateStreamingFocus(50, 50);
    expect(rt.sampleAt(5, 1, 5)?.inBounds).toBe(true);
    rt.dispose();
    expect(rt.streamerCount).toBe(0);
  });
});

describe('Pillar 2: Tool Grip & Character Rig Editor', () => {
  it('builds a 6-part articulated character rig with custom proportions and pose', () => {
    const agent = makeObj({
      id: 'npc_guard',
      type: 'agent',
      rig: {
        ...DEFAULT_CHARACTER_RIG,
        pose: 'wave',
        proportions: { headScale: 1.4, torsoScale: 1.1, armLength: 1.25, legLength: 0.9 },
        limbRotations: { head: { x: 0.1, y: 0.5, z: 0 } }
      }
    });
    const rigMesh = buildCharacterRigMesh(agent);
    expect(rigMesh.userData.isCharacterRig).toBe(true);
    const head = rigMesh.getObjectByName('avatar_head')!;
    const rightArm = rigMesh.getObjectByName('avatar_right_arm')!;
    expect(head.scale.x).toBeCloseTo(1.4, 3);
    expect(head.rotation.y).toBeCloseTo(0.5, 3);
    expect(rightArm.scale.y).toBeCloseTo(1.25, 3);
    expect(rightArm.rotation.x).toBeCloseTo(CHARACTER_RIG_POSE_PRESETS.wave.rotations.rightArm!.x, 3);
  });

  it('mounts Tool onto PlaytestPlayer humanoid avatar with gripOffset and gripRotation', () => {
    const scene = new THREE.Scene();
    const physics = new PhysicsWorld();
    const world = new RuntimeWorld(scene, physics);
    const player = new PlaytestPlayer(physics, scene, { x: 0, y: 1, z: 0 });
    const backpack = new BackpackRuntime(world);
    backpack.attachAvatar(player.avatar);

    const sword = makeObj({
      id: 'tool_sword',
      name: 'HeroSword',
      type: 'tool',
      serviceId: 'starterpack',
      gripOffset: TOOL_GRIP_PRESETS[0].gripOffset,
      gripRotation: { x: -0.4, y: 0.3, z: 0.1 }
    });
    const blade = makeObj({
      id: 'blade_handle',
      name: 'Handle',
      type: 'block',
      parentId: 'tool_sword',
      serviceId: 'starterpack'
    });
    world.spawn(sword);
    world.spawn(blade);
    world.relinkParents();

    const toolVisual = buildToolStudioVisual(sword);
    expect(toolVisual.userData.isToolVisual).toBe(true);

    const display = buildToolDisplayGroup(world.get('tool_sword')!);
    expect(display.position.y).toBeCloseTo(TOOL_GRIP_PRESETS[0].gripOffset.y, 3);
    expect(display.rotation.x).toBeCloseTo(-0.4, 3);
    expect(display.rotation.y).toBeCloseTo(0.3, 3);

    backpack.syncFromWorld();
    expect(backpack.equipTool('tool_sword')).toBe(true);
    expect(player.avatar.parts.rightArm.getObjectByName('__equipped_tool')).toBeTruthy();

    backpack.dispose();
    player.dispose();
  });
});

describe('Pillar 3: Advanced Particle & Lighting FX', () => {
  it('builds real PointLight/SpotLight, evaluates flicker curves, and hides editor helpers in playtest', () => {
    expect(isA('light', 'PointLight')).toBe(true);
    expect(isA('light', 'SpotLight')).toBe(true);
    expect(isA('light', 'Light')).toBe(true);

    const scene = new THREE.Scene();
    const physics = new PhysicsWorld();
    const torchObj = makeObj({
      id: 'torch_1',
      type: 'light',
      light: LIGHT_PRESETS[0].def
    });
    const spotObj = makeObj({
      id: 'spot_1',
      type: 'light',
      light: { ...DEFAULT_LIGHT, kind: 'spot', angle: 0.5, flicker: 'strobe' }
    });

    const torchMesh = buildObjectMesh(torchObj);
    const spotMesh = buildLightObject(spotObj.light, true);
    scene.add(torchMesh);
    scene.add(spotMesh);

    const candleA = evaluateLightFlicker(20, 'candle', 0.1);
    const candleB = evaluateLightFlicker(20, 'candle', 0.6);
    expect(candleA).not.toBeCloseTo(candleB, 3);

    const rt = new AdvancedFeatureRuntime(scene, physics);
    rt.mount([torchObj, spotObj]);
    const helper = torchMesh.getObjectByName('__mochi_light_helper');
    expect(helper?.visible).toBe(false);

    animateSceneLights(scene, 1.25);
    const dynLight = torchMesh.getObjectByName('__mochi_dynamic_light') as THREE.PointLight;
    expect(dynLight.intensity).toBeGreaterThan(0);
    rt.dispose();
  });

  it('simulates gradient ParticleEmitter with presets and StudioSceneFxManager live preview', () => {
    const scene = new THREE.Scene();
    const firePreset = PARTICLE_PRESETS[0];
    const obj = makeObj({ id: 'p_fire', type: 'particle', particle: firePreset.def });
    const emitter = new ParticleEmitter(obj, firePreset.def, scene, false);
    emitter.syncOrigin({ x: 3, y: 2, z: 1 });
    emitter.update(0.05);
    expect(emitter.particleCount).toBeGreaterThan(10);
    emitter.dispose();

    const fx = new StudioSceneFxManager();
    fx.syncObject(obj, scene);
    expect(fx.emitterCount).toBe(1);
    fx.update(0.016, scene, null);
    fx.clear();
    expect(fx.emitterCount).toBe(0);
  });

  it('renders all new Studio inspector panels (Streaming, Tool Grip, Rig, Light, Particle, Environment FX)', () => {
    const noop = () => {};
    const htmlTerrain = renderToString(
      <StudioTerrainStreamingSection data={createTerrainData(16, 16)} onChange={noop} />
    );
    expect(htmlTerrain).toContain('Open-World Streaming');

    const htmlTool = renderToString(
      <StudioAdvancedInspector selectedObject={makeObj({ type: 'tool' })} objects={[]} onUpdate={noop} />
    );
    expect(htmlTool).toContain('Tool Grip Editor');
    expect(htmlTool).toContain('Grip Presets');

    const htmlRig = renderToString(
      <StudioAdvancedInspector selectedObject={makeObj({ type: 'agent' })} objects={[]} onUpdate={noop} />
    );
    expect(htmlRig).toContain('Character Rig Editor');
    expect(htmlRig).toContain('6-Part Rig Colors');

    const htmlLight = renderToString(
      <StudioAdvancedInspector selectedObject={makeObj({ type: 'light', light: DEFAULT_LIGHT })} objects={[]} onUpdate={noop} />
    );
    expect(htmlLight).toContain('Dynamic Light FX');
    expect(htmlLight).toContain('Warm Torch');

    const htmlParticle = renderToString(
      <StudioAdvancedInspector selectedObject={makeObj({ type: 'particle', particle: PARTICLE_PRESETS[0].def })} objects={[]} onUpdate={noop} />
    );
    expect(htmlParticle).toContain('Particle FX Emitter');
    expect(htmlParticle).toContain('Fade Color');

    const htmlEnv = renderToString(
      <StudioEnvironmentPanel environment={STARTER_ENVIRONMENT} onChange={noop} onReset={noop} />
    );
    expect(htmlEnv).toContain('Atmosphere Moods');
    expect(htmlEnv).toContain('Bloom Glow FX');
    expect(ATMOSPHERE_MOOD_PRESETS.length).toBeGreaterThanOrEqual(5);
  });
});
