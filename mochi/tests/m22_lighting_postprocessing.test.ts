// M22 verification: ambientColor, outdoorAmbientColor, brightness, diffuseScale,
// specularScale, selective bloom & color grading within WebGL2 budget, and the
// live Lua Lighting service API.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import * as THREE from 'three';
import {
  STARTER_ENVIRONMENT,
  normalizeEnvironmentState
} from '../src/engine/environment/environmentTypes';
import { SceneEnvironment } from '../src/engine/environment/SceneEnvironment';
import { isValidSkyboxId } from '../src/engine/environment/skyboxPresets';
import {
  DEFAULT_POST_PROCESSING_CONFIG,
  PostProcessingPipeline,
  isColorGradingNeutral,
  normalizePostProcessingConfig
} from '../src/engine/rendering/PostProcessingPipeline';
import { PhysicsWorld } from '../src/engine/physics';
import { OBJECT_TYPE_DEFAULTS, StudioObject } from '../src/engine/studio/types';
import { AudioBus } from '../src/engine/runtime/audioBus';
import { GameRuntime } from '../src/engine/runtime/gameRuntime';
import { GameState } from '../src/engine/runtime/gameState';
import { attachWorld } from '../src/engine/scene/attachWorld';
import { createLightingApi } from '../src/engine/runtime/luaLightingApi';
import { RuntimeApiDeps, createPlayerApi } from '../src/engine/runtime/luaNodeApi';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { ScriptContext } from '../src/engine/runtime/scriptContext';
import { RuntimePlayerHandle, RuntimeVec3 } from '../src/engine/runtime/types';

class StubPlayer implements RuntimePlayerHandle {
  readonly id = 'p1';
  readonly name = 'Tester';
  position: RuntimeVec3 = { x: 0, y: 2, z: 0 };
  getPosition(): RuntimeVec3 { return this.position; }
  setPosition(x: number, y: number, z: number): void { this.position = { x, y, z }; }
  setVelocity(): void {}
  applyImpulse(): void {}
  respawn(): void {}
  damage(): void {}
  heal(): void {}
  getHealth(): number { return 100; }
  setHealth(): void {}
  getMaxHealth(): number { return 100; }
}

function hostPart(): StudioObject {
  const defaults = OBJECT_TYPE_DEFAULTS.block;
  return {
    id: 'host',
    name: 'host',
    type: 'block',
    position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { ...defaults.defaultScale },
    color: '#6366f1',
    anchored: true,
    canCollide: true
  };
}

describe('M22: Lighting, Environment & Post-Processing', () => {
  it('applies ambientColor, outdoorAmbientColor, brightness, diffuseScale, and specularScale to SceneEnvironment', () => {
    const scene = new THREE.Scene();
    const state = normalizeEnvironmentState(
      {
        ambientColor: '#d1fae5',
        outdoorAmbientColor: '#bbf7d0',
        brightness: 1.8,
        diffuseScale: 0.7,
        specularScale: 0.25,
        ambientIntensity: 0.8
      },
      isValidSkyboxId
    );

    const env = new SceneEnvironment(scene, state);
    env.applyLighting(state);

    const ambient = env.getAmbient();
    const sun = env.getSun();
    expect('#' + ambient.color.getHexString()).toBe('#d1fae5');
    expect('#' + ambient.groundColor.getHexString()).toBe('#bbf7d0');
    expect(ambient.intensity).toBeCloseTo(0.8 * 1.8, 3);
    expect(sun.intensity).toBeGreaterThan(1.8);
    expect(env.getState().diffuseScale).toBeCloseTo(0.7, 3);
    expect(env.getState().specularScale).toBeCloseTo(0.25, 3);
    env.dispose();
  });

  it('configures selective bloom and color grading and throttles bloom when WebGL2 budget is exceeded', () => {
    const cfg = normalizePostProcessingConfig({
      bloomEnabled: true,
      bloomIntensity: 1.2,
      bloomThreshold: 0.9,
      contrast: 1.15,
      saturation: 1.25,
      tintColor: '#fef3c7'
    });
    expect(cfg.bloomIntensity).toBeCloseTo(1.2);
    expect(cfg.bloomThreshold).toBeCloseTo(0.9);
    expect(isColorGradingNeutral(cfg)).toBe(false);
    expect(isColorGradingNeutral(DEFAULT_POST_PROCESSING_CONFIG)).toBe(true);

    const fakeRenderer = {
      domElement: { width: 800, height: 450 },
      info: {
        render: { calls: 400, triangles: 200_000, lines: 0, points: 0 },
        memory: { textures: 4, geometries: 10 }
      },
      render: vi.fn()
    } as unknown as THREE.WebGLRenderer;

    const pipeline = new PostProcessingPipeline(
      fakeRenderer,
      new THREE.Scene(),
      new THREE.PerspectiveCamera(),
      cfg
    );

    expect(pipeline.evaluateBudget()).toBe(true);
    expect(pipeline.isBudgetThrottled()).toBe(false);
    expect(pipeline.isBloomActive()).toBe(true);
    expect(pipeline.isGradingActive()).toBe(true);

    // Exceed WebGL2 frame budget (1,500 draw calls / 1.5M triangles) -> bloom auto-throttled
    expect(
      pipeline.evaluateBudget({
        drawCalls: 1850,
        triangles: 1_600_000,
        lines: 0,
        points: 0,
        textures: 4,
        geometries: 10
      })
    ).toBe(false);
    expect(pipeline.isBudgetThrottled()).toBe(true);
    expect(pipeline.isBloomActive()).toBe(false);
  });

  describe('Lua Lighting service API', () => {
    let world: RuntimeWorld;
    let state: GameState;
    let deps: RuntimeApiDeps;
    let logs: Array<{ level: string; message: string }>;
    let contexts: ScriptContext[];
    let sceneEnv: SceneEnvironment;

    beforeEach(() => {
      const scene = new THREE.Scene();
      sceneEnv = new SceneEnvironment(scene, STARTER_ENVIRONMENT);
      world = new RuntimeWorld(scene, new PhysicsWorld());
      state = new GameState();
      logs = [];
      contexts = [];
      deps = {
        world,
        player: new StubPlayer(),
        audio: { play: vi.fn(), setListener: () => {}, setMuted: () => {}, isMuted: () => false } as unknown as AudioBus,
        state,
        log: (level, message) => logs.push({ level, message }),
        setSpawnPoint: () => {},
        getSpawnPoint: () => ({ x: 0, y: 0, z: 0 }),
        getTime: () => 0,
        lightingApi: createLightingApi({ environment: sceneEnv, state: STARTER_ENVIRONMENT })
      };
      deps.playerApi = createPlayerApi(deps);
    });

    afterEach(() => {
      for (const ctx of contexts) ctx.dispose();
      sceneEnv.dispose();
      world.clear();
      state.dispose();
    });

    it('reads and writes Lighting properties, fires signals, and updates SceneEnvironment', async () => {
      const node = world.spawn(hostPart());
      const script = `
        local fired = 0
        Lighting:GetPropertyChangedSignal("Brightness"):Connect(function()
          fired = fired + 1
        end)
        Lighting.Ambient = Color3.fromRGB(209, 250, 229)
        Lighting.OutdoorAmbient = "#bbf7d0"
        Lighting.Brightness = 1.6
        Lighting.EnvironmentDiffuseScale = 0.65
        Lighting.EnvironmentSpecularScale = 0.15
        Lighting.ClockTime = 14
        Lighting.FogEnabled = true
        Lighting.FogColor = "#93c5fd"
        Lighting.BloomIntensity = 0.9
        Lighting.Contrast = 1.2
        print("ambient:" .. Lighting.Ambient .. ":" .. Lighting.OutdoorAmbient)
        print("scales:" .. string.format("%.2f:%.2f:%.2f", Lighting.Brightness, Lighting.DiffuseScale, Lighting.SpecularScale))
        print("clock:" .. string.format("%.0f", Lighting.ClockTime) .. ":fired:" .. tostring(fired))
        print("post:" .. string.format("%.1f:%.1f", Lighting.BloomIntensity, Lighting.Contrast))
      `;

      const ctx = new ScriptContext({ node, code: script, deps });
      contexts.push(ctx);
      await ctx.start();

      expect(logs.filter((l) => l.level === 'error')).toEqual([]);
      const msgs = logs.map((l) => l.message);
      expect(msgs).toContain('ambient:#d1fae5:#bbf7d0');
      expect(msgs).toContain('scales:1.60:0.65:0.15');
      expect(msgs).toContain('clock:14:fired:1');
      expect(msgs).toContain('post:0.9:1.2');

      expect('#' + sceneEnv.getAmbient().color.getHexString()).toBe('#d1fae5');
      expect('#' + sceneEnv.getAmbient().groundColor.getHexString()).toBe('#bbf7d0');
      expect(sceneEnv.getState().brightness).toBeCloseTo(1.6, 2);
      expect(sceneEnv.getState().fogEnabled).toBe(true);
    });

    it('wires GameRuntime.setLightingBridge and PostProcessingPipeline lifecycle end-to-end', async () => {
      const fakeRenderer = {
        domElement: { width: 800, height: 450 },
        info: {
          render: { calls: 120, triangles: 50_000, lines: 0, points: 0 },
          memory: { textures: 2, geometries: 4 }
        },
        render: vi.fn()
      } as unknown as THREE.WebGLRenderer;

      const scene = new THREE.Scene();
      const physics = new PhysicsWorld();
      const env = new SceneEnvironment(scene, STARTER_ENVIRONMENT);
      const pipeline = new PostProcessingPipeline(fakeRenderer, scene, new THREE.PerspectiveCamera());
      const runtime = new GameRuntime({
        scene,
        physics,
        player: new StubPlayer(),
        playerBodyId: 'p1',
        environmentState: STARTER_ENVIRONMENT
      });

      runtime.setLightingBridge(env, pipeline, STARTER_ENVIRONMENT);
      await runtime.executeCode(`
        Lighting.Brightness = 1.9
        Lighting.Ambient = "#a7f3d0"
        Lighting.BloomIntensity = 1.35
        Lighting.Saturation = 1.4
      `);

      expect(env.getState().brightness).toBeCloseTo(1.9, 2);
      expect(env.getState().ambientColor).toBe('#a7f3d0');
      expect(pipeline.getConfig().bloomIntensity).toBeCloseTo(1.35, 2);
      expect(pipeline.getConfig().saturation).toBeCloseTo(1.4, 2);

      // Verify attachWorld surfaces normalized M22 environment state
      const manifest = JSON.stringify({
        objects: [],
        environment: { brightness: 1.5, ambientColor: '#fde68a', diffuseScale: 0.8 }
      });
      const attachment = attachWorld(new THREE.Scene(), manifest, new PhysicsWorld());
      expect(attachment.environmentState.brightness).toBeCloseTo(1.5, 2);
      expect(attachment.environmentState.ambientColor).toBe('#fde68a');
      expect(attachment.environmentState.diffuseScale).toBeCloseTo(0.8, 2);

      attachment.dispose();
      runtime.dispose();
      pipeline.dispose();
      env.dispose();
    });
  });
});
