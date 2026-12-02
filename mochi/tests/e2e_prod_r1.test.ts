// Opaque-box E2E tests (Tiers 1-2) for R1:
// 3D Viewport Camera, Grid Toggle, Single-Sun Lighting & Part Color Consistency.

import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { StudioCameraRig } from '../src/engine/studio/studioCameraRig';
import { frameObjects } from '../src/engine/studio/sceneFraming';
import { addFallbackRigAndGrid, applyViewportPreferences } from '../src/engine/studio/studioSceneFx';
import { StudioViewportOverlay } from '../src/components/studio/StudioViewportOverlay';
import { SceneEnvironment } from '../src/engine/environment/SceneEnvironment';
import { computeDayNightLightProfile } from '../src/engine/environment/atmosphereSky';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { buildProceduralStudioMaterial } from '../src/engine/studio/proceduralMaterials';
import { clampTransparency, createRuntimeMaterial } from '../src/engine/scene/runtimeMaterial';
import { applyMeshAppearance, buildObjectMesh as buildStudioMesh } from '../src/engine/studio/studioMeshBuilder';
import { buildObjectMesh as buildRuntimeMesh } from '../src/engine/scene/objectMeshes';
import { DEFAULT_SNAP_CONFIG } from '../src/engine/studio/transformGizmo';
import { createFakeRenderer, makeCamera, makeProdPart, renderPlain } from './e2e_prod_helpers';

describe('E2E Production R1: Viewport, Camera, Grid, Lighting & Color Consistency', () => {
  describe('Tier 1: R1 Core Happy Path', () => {
    it('T1-R1-1: StudioCameraRig orbit, look, pan, and centered/cursor dollyZoom avoid target drift', () => {
      const rig = new StudioCameraRig(makeCamera());
      rig.focus({ x: 4, y: 2, z: -6 }, 20);
      rig.orbit(45, -20);
      expect(rig.getState().target).toEqual({ x: 4, y: 2, z: -6 });
      rig.dollyZoom(-120, null);
      rig.dollyZoom(120, null);
      expect(rig.getState().target.x).toBeCloseTo(4, 2);
      expect(rig.getState().target.z).toBeCloseTo(-6, 2);
      const rayDir = new THREE.Vector3(0.2, 0, -1).normalize();
      rig.dollyZoom(-120, rayDir);
      rig.dollyZoom(120, rayDir);
      rig.dollyZoom(120, rayDir);
      expect(rig.getState().target.x).toBeCloseTo(4, 2);
      expect(rig.getState().target.y).toBeCloseTo(2, 2);
      expect(rig.getState().target.z).toBeCloseTo(-6, 2);
      rig.pan(24, 12);
      rig.look(15, -10);
      expect(Number.isFinite(rig.getState().target.x) && Number.isFinite(rig.getState().phi)).toBe(true);
    });

    it('T1-R1-2: StudioGroundGrid toggles via applyViewportPreferences and ViewportOverlay renders toggle', () => {
      const scene = new THREE.Scene();
      addFallbackRigAndGrid(scene);
      const grid = scene.getObjectByName('StudioGroundGrid')!;
      expect(grid.visible).toBe(false);
      applyViewportPreferences(scene, null, null, null, { showGrid: true });
      expect(grid.visible).toBe(true);
      applyViewportPreferences(scene, null, null, null, { showGrid: false });
      expect(grid.visible).toBe(false);
      const html = renderPlain(React.createElement(StudioViewportOverlay, {
        activeGizmoMode: 'translate', onGizmoMode: vi.fn(), isSnapping: false, onToggleSnapping: vi.fn(),
        snapConfig: DEFAULT_SNAP_CONFIG, onSnapConfig: vi.fn(), flyMode: false, onToggleFly: vi.fn(),
        onView: vi.fn(), onFocus: vi.fn()
      }));
      expect(html).toContain('data-testid="viewport-grid-toggle"');
      expect(html).toContain('aria-pressed="false"');
    });

    it('T1-R1-3: SceneEnvironment guarantees single EnvironmentSun without partial double-sun bleed-through', () => {
      const scene = new THREE.Scene();
      addFallbackRigAndGrid(scene);
      const env = new SceneEnvironment(scene, STARTER_ENVIRONMENT);
      expect(scene.getObjectByName('StudioFallbackSun')?.visible).toBe(false);
      expect(scene.getObjectByName('StudioFallbackAmbient')?.visible).toBe(false);
      expect(scene.children.filter((c) => c.name === 'EnvironmentSun')).toHaveLength(1);
      expect(env.getCelestial().sunSprite.visible).toBe(true);
      const opacity = computeDayNightLightProfile(STARTER_ENVIRONMENT).atmoOverlayOpacity;
      expect(opacity === 1 || opacity === 0).toBe(true);
      env.dispose();
    });

    it('T1-R1-4: Procedural Studio and Runtime materials match surface properties and tint cleanly', () => {
      const color = new THREE.Color('#ff3b30');
      const sNeon = buildProceduralStudioMaterial(color, 'neon', 0, 0);
      const rNeon = createRuntimeMaterial({ material: 'neon' }, { color }, false, color) as THREE.MeshStandardMaterial;
      expect(sNeon.emissiveIntensity).toBeCloseTo(rNeon.emissiveIntensity, 2);
      expect(sNeon.emissive.getHex()).toBe(rNeon.emissive.getHex());
      const sGlass = buildProceduralStudioMaterial(color, 'glass');
      const rGlass = createRuntimeMaterial({ material: 'glass' }, { color }, false, color) as THREE.MeshStandardMaterial;
      expect(sGlass.transparent && rGlass.transparent).toBe(true);
      expect(sGlass.opacity).toBeCloseTo(rGlass.opacity, 2);
      const part = makeProdPart('c1', 'block', { color: '#22c55e', material: 'plastic' });
      const mesh = buildStudioMesh(part) as THREE.Mesh;
      applyMeshAppearance(mesh, { ...part, color: '#eab308' });
      expect((mesh.material as THREE.MeshStandardMaterial).color.getHexString()).toBe(new THREE.Color('#eab308').getHexString());
    });

    it('T1-R1-5: frameObjects frames single parts and multi-part Models accurately', () => {
      const rig = new StudioCameraRig(makeCamera());
      const partMesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
      partMesh.position.set(12, 4, -8);
      partMesh.updateMatrixWorld(true);
      expect(frameObjects(rig, [partMesh])).toBe(true);
      expect(rig.getState().target.x).toBeCloseTo(12, 2);
      const modelGroup = new THREE.Group();
      const childB = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
      childB.position.set(10, 0, 0);
      modelGroup.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2)), childB);
      modelGroup.updateMatrixWorld(true);
      expect(frameObjects(rig, [modelGroup])).toBe(true);
      expect(rig.getState().target.x).toBeCloseTo(5, 1);
    });
  });

  describe('Tier 2: R1 Boundaries, Guards & Edge Cases', () => {
    it('T2-R1-1: StudioCameraRig clamps phi, zoom radius, and rejects NaN/Infinity prefs', () => {
      const rig = new StudioCameraRig(makeCamera());
      rig.orbit(0, 99999);
      expect(rig.getState().phi).toBeGreaterThanOrEqual(0.1);
      rig.orbit(0, -99999);
      expect(rig.getState().phi).toBeLessThanOrEqual(Math.PI - 0.15 + 1e-6);
      rig.zoom(-99999);
      expect(rig.getState().radius).toBe(2);
      rig.zoom(99999);
      expect(rig.getState().radius).toBe(200);
      rig.setPreferences({ orbitSensitivity: Number.NaN, flySpeed: Number.POSITIVE_INFINITY });
      rig.orbit(10, 10);
      expect(Number.isFinite(rig.getState().theta)).toBe(true);
    });

    it('T2-R1-2: frameObjects handles empty selection cleanly without NaN camera state', () => {
      const rig = new StudioCameraRig(makeCamera());
      const before = rig.getState();
      expect(frameObjects(rig, [])).toBe(false);
      expect(rig.getState()).toEqual(before);
    });

    it('T2-R1-3: SceneEnvironment hides CelestialSun at night and keeps [-65, 65] shadow bounds', () => {
      const scene = new THREE.Scene();
      const env = new SceneEnvironment(scene, { ...STARTER_ENVIRONMENT, skyboxId: 'night_moon', sunElevation: -20 });
      expect(env.getCelestial().sunSprite.visible).toBe(false);
      expect(env.getCelestial().moonSprite.visible).toBe(true);
      expect(env.getSun().shadow.camera.left).toBeLessThanOrEqual(-65);
      expect(env.getSun().shadow.camera.right).toBeGreaterThanOrEqual(65);
      env.dispose();
    });

    it('T2-R1-4: clampTransparency clamps outliers and hazard mesh height matches between Studio and Runtime', () => {
      expect([clampTransparency(-5), clampTransparency(3), clampTransparency(Number.NaN)]).toEqual([0, 1, 0]);
      const haz = makeProdPart('haz_1', 'hazard');
      const sBox = new THREE.Box3().setFromObject(buildStudioMesh(haz)).getSize(new THREE.Vector3());
      const rBox = new THREE.Box3().setFromObject(buildRuntimeMesh(haz)).getSize(new THREE.Vector3());
      expect(sBox.y).toBeCloseTo(rBox.y, 2);
    });

    it('T2-R1-5: applyViewportPreferences clamps cameraFov to [45, 90] and toggles shadowsEnabled', () => {
      const cam = makeCamera();
      const renderer = createFakeRenderer();
      applyViewportPreferences(null, cam, renderer, null, { cameraFov: 160, shadowsEnabled: false });
      expect([cam.fov, renderer.shadowMap.enabled]).toEqual([90, false]);
      applyViewportPreferences(null, cam, renderer, null, { cameraFov: 10, shadowsEnabled: true });
      expect([cam.fov, renderer.shadowMap.enabled]).toEqual([45, true]);
    });
  });
});
