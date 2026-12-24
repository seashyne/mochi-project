// Creator-facing graphics knobs must resolve identically in Studio Playtest and
// the published Player, and LOD/culling thresholds must come from one source.

import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { computeRenderProfile } from '../src/components/player/applyGameSettings';
import { computeEngineRenderProfile } from '../src/engine/runtime/applyEngineSettings';
import { DEFAULT_GAME_SETTINGS } from '../src/store/useGameSettingsStore';
import { DEFAULT_RENDER_BUDGET } from '../src/engine/scene/renderBudget';
import {
  MODEL_LOD_DECIMATE_DISTANCE,
  MODEL_LOD_PROXY_DISTANCE
} from '../src/engine/assets/lodThresholds';
import {
  clearOcclusionTargets,
  getOcclusionStats,
  registerOcclusionTarget,
  setOccluderBoxes,
  updateOcclusionCulling
} from '../src/engine/scene/occlusionCulling';
import { syncLiveNodeMesh } from '../src/engine/runtime/liveNodeHelpers';
import type { StudioObject } from '../src/engine/studio/types';

describe('Player and Playtest resolve the same quality profile', () => {
  it('matches pixel ratio, shadows, bloom and far plane for every level', () => {
    for (const level of [1, 3, 4, 5, 7, 8, 10]) {
      const settings = { ...DEFAULT_GAME_SETTINGS, graphicsMode: 'manual' as const, qualityLevel: level };
      const player = computeRenderProfile(settings, 1);
      const playtest = computeEngineRenderProfile(settings, 1);
      expect(playtest.effectiveLevel).toBe(player.effectiveLevel);
      expect(playtest.pixelRatio).toBe(player.pixelRatio);
      expect(playtest.shadows).toBe(player.shadows);
      expect(playtest.bloom).toBe(player.bloom);
      expect(playtest.farPlane).toBe(player.farPlane);
    }
  });

  it('resolves auto mode the same way on both surfaces', () => {
    const settings = { ...DEFAULT_GAME_SETTINGS, graphicsMode: 'auto' as const };
    const player = computeRenderProfile(settings, 2);
    const playtest = computeEngineRenderProfile(settings, 2);
    expect(playtest.effectiveLevel).toBe(player.effectiveLevel);
    expect(playtest.pixelRatio).toBe(player.pixelRatio);
  });

  it('uses the shipped render budget so playtest cannot throttle bloom earlier', () => {
    for (const level of [1, 5, 10]) {
      const profile = computeEngineRenderProfile(
        { ...DEFAULT_GAME_SETTINGS, graphicsMode: 'manual', qualityLevel: level },
        1
      );
      expect(profile.maxDrawCalls).toBe(DEFAULT_RENDER_BUDGET.maxDrawCalls);
      expect(profile.maxTriangles).toBe(DEFAULT_RENDER_BUDGET.maxTriangles);
    }
  });

  it('keeps the creator-facing shadow and bloom thresholds intact', () => {
    const at3 = computeRenderProfile(
      { ...DEFAULT_GAME_SETTINGS, graphicsMode: 'manual', qualityLevel: 3 },
      1
    );
    const at4 = computeRenderProfile(
      { ...DEFAULT_GAME_SETTINGS, graphicsMode: 'manual', qualityLevel: 4 },
      1
    );
    const at5 = computeRenderProfile(
      { ...DEFAULT_GAME_SETTINGS, graphicsMode: 'manual', qualityLevel: 5 },
      1
    );
    expect(at3.shadows).toBe(false);
    expect(at4.shadows).toBe(true);
    expect(at4.bloom).toBe(false);
    expect(at5.bloom).toBe(true);
  });
});

describe('LOD thresholds and occlusion refresh', () => {
  it('publishes the same thresholds used by the batch classifier and THREE.LOD', () => {
    expect(MODEL_LOD_DECIMATE_DISTANCE).toBe(45);
    expect(MODEL_LOD_PROXY_DISTANCE).toBe(120);
    expect(MODEL_LOD_DECIMATE_DISTANCE).toBeLessThan(MODEL_LOD_PROXY_DISTANCE);
  });

  it('refreshes a registered occlusion box when a scripted transform syncs', () => {
    clearOcclusionTargets();
    // 16 occluders tile a wall at z=0; 8 targets behind it are all occluded.
    const boxes = new Float32Array(16 * 6);
    for (let i = 0; i < 16; i += 1) {
      const x0 = -20 + i * 2.5;
      boxes.set([x0, -20, -0.5, x0 + 2.5, 20, 0.5], i * 6);
    }
    setOccluderBoxes(boxes);

    const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500);
    camera.position.set(0, 0, 10);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();

    const targets: THREE.Mesh[] = [];
    const unregisters: Array<() => void> = [];
    for (let i = 0; i < 8; i += 1) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
      mesh.position.set(i - 3.5, 0, -5);
      targets.push(mesh);
      unregisters.push(registerOcclusionTarget(mesh));
    }
    const before = updateOcclusionCulling(camera);
    expect(before?.occluded).toBe(8);

    // Move one target in front of the wall. Without a refreshed box it would
    // still be tested at z=-5 and stay hidden.
    targets[0].position.set(0, 0, 8);
    syncLiveNodeMesh(targets[0], {} as StudioObject);
    const after = updateOcclusionCulling(camera);
    expect(after?.occluded).toBe(7);
    expect(getOcclusionStats()?.occluded).toBe(7);

    unregisters.forEach((fn) => fn());
    clearOcclusionTargets();
  });
});
