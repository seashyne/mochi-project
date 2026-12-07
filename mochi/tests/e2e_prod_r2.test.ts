// Opaque-box E2E tests (Tiers 1-3) for R2 (Single-Side Resize, Gizmos, Pro Properties,
// Cross-Runtime Parity) and R1 x R2 pairwise combinations.

import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { addFallbackRigAndGrid, applyViewportPreferences, replaceSceneObjectMesh } from '../src/engine/studio/studioSceneFx';
import { SceneEnvironment } from '../src/engine/environment/SceneEnvironment';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { STUDIO_MATERIAL_CATALOG } from '../src/engine/studio/proceduralMaterials';
import { buildObjectMesh as buildRuntimeMesh } from '../src/engine/scene/objectMeshes';
import { computeOneSidedResize, FaceResizeHandlesController } from '../src/engine/studio/faceResizeHandles';
import { TransformGizmoController } from '../src/engine/studio/transformGizmo';
import { applyPatch, createPatchHistory, diffObjects, mergeObjectPatches } from '../src/components/studio/studioPatchHistory';
import { StudioObjectProperties } from '../src/components/studio/shell/StudioObjectProperties';
import { StudioPartQuickBar, StudioSizeQuickTools } from '../src/components/studio/shell/StudioPartQuickControls';
import { computeScrubbedValue } from '../src/components/studio/shell/ScrubNumberField';
import { loadWorldFromManifest, parseManifestObjects } from '../src/engine/scene/sceneLoader';
import { buildNodeBody, buildNodeDef } from '../src/engine/runtime/nodeFactory';
import { createObjectBody } from '../src/engine/scene/sceneBodies';
import { serializeNode } from '../src/engine/runtime/worldOpSerialize';
import { PhysicsWorld, RigidBody } from '../src/engine/physics';
import { selectionIdAt, type StudioEntry } from '../src/engine/studio/studioInteraction';
import { MATERIAL_PRESETS } from '../src/engine/materials/materialPresets';
import { createMockCanvas, makeCamera, makeHeadlessRuntime, makeProdPart, makeRayEntries, renderPlain } from './e2e_prod_helpers';

describe('E2E Production R2: Resize, Gizmos, Pro Properties & Cross-Runtime Parity', () => {
  describe('Tier 1: R2 Core Happy Path', () => {
    it('T1-R2-1: computeOneSidedResize scales only target axis and anchors opposite face', () => {
      const resPos = computeOneSidedResize({ startPos: { x: 0, y: 1, z: 0 }, startScale: { x: 4, y: 2, z: 4 }, rotation: { x: 0, y: 0, z: 0 }, axis: 'x', sign: 1, delta: 2 });
      expect(resPos.scale).toEqual({ x: 6, y: 2, z: 4 });
      expect(resPos.position.x - resPos.scale.x / 2).toBeCloseTo(-2, 3);
      const resNegY = computeOneSidedResize({ startPos: { x: 0, y: 2, z: 0 }, startScale: { x: 2, y: 2, z: 2 }, rotation: { x: 0, y: 0, z: 0 }, axis: 'y', sign: -1, delta: 2 });
      expect(resNegY.scale.y).toBe(4);
      expect(resNegY.position.y + resNegY.scale.y / 2).toBeCloseTo(3, 3);
    });

    it('T1-R2-2: TransformGizmoController scale disables plane handles and patch history isolates structural rebuilds', () => {
      const gizmo = new TransformGizmoController();
      const scene = new THREE.Scene();
      gizmo.init(makeCamera(), createMockCanvas() as unknown as HTMLElement, scene);
      gizmo.setMode('scale');
      expect(gizmo.isShowXYZE()).toBe(false);
      const ctrl = (gizmo as unknown as { controls: { showXY: boolean; showYZ: boolean; showXZ: boolean } }).controls;
      expect(ctrl.showXY || ctrl.showYZ || ctrl.showXZ).toBe(false);
      gizmo.dispose(scene);
      const base = [makeProdPart('p1')];
      const moved = [{ ...base[0], position: { x: 5, y: 1, z: 0 } }];
      const hist = createPatchHistory();
      const p = diffObjects(base, moved)!;
      hist.record(p, { mergeKey: 'drag_p1' });
      expect(mergeObjectPatches(p, diffObjects(moved, [{ ...base[0], position: { x: 8, y: 1, z: 0 } }])!)?.updated[0].after.position.x).toBe(8);
      const addPatch = diffObjects(moved, [...moved, makeProdPart('p2')])!;
      expect(mergeObjectPatches(p, addPatch)).toBeNull();
      const entry = { data: base[0], mesh: new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2)) };
      expect(replaceSceneObjectMesh(scene, entry, { position: { x: 5, y: 1, z: 0 } })).toBe(false);
      expect(applyPatch(moved, hist.undo()!)[0].position.x).toBe(0);
    });

    it('T1-R2-3: Properties UI renders 1-Side +/- tools, visibility/collision toggles, 15 materials, and 24 textures', () => {
      const obj = makeProdPart('p1', 'block', { visible: false, canCollide: false, transparency: 0.4 });
      const propsHtml = renderPlain(React.createElement(StudioObjectProperties, { object: obj, onUpdate: vi.fn() }));
      const quickHtml = renderPlain(React.createElement(StudioPartQuickBar, { object: obj, onUpdate: vi.fn() }));
      const sizeHtml = renderPlain(React.createElement(StudioSizeQuickTools, { object: obj, onUpdate: vi.fn() }));
      expect(quickHtml).toContain('Hidden');
      expect(quickHtml).toContain('Pass-Through');
      for (const tok of ['+X', '-X', '-Y', '-Z']) expect(sizeHtml).toContain(tok);
      expect([STUDIO_MATERIAL_CATALOG.length, MATERIAL_PRESETS.length >= 24]).toEqual([15, true]);
      expect(propsHtml).toContain('Transparency');
      expect(propsHtml).toContain('Diamond Plate');
    });

    it('T1-R2-4: Manifest round-trip and GameRuntime.sync preserve visibility, materials, collision, and tags', () => {
      const src = makeProdPart('prop_part', 'block', { visible: false, transparency: 0.35, material: 'marble', materialTexture: 'brick_wall', canCollide: true, canQuery: true, castShadow: false, tags: ['VIP'], attributes: { level: 3 } });
      expect(parseManifestObjects(JSON.stringify({ objects: [src] }))[0]).toMatchObject({ visible: false, transparency: 0.35, material: 'marble', materialTexture: 'brick_wall', castShadow: false, tags: ['VIP'], attributes: { level: 3 } });
      const { scene, physics, runtime } = makeHeadlessRuntime();
      const loaded = loadWorldFromManifest(scene, JSON.stringify({ objects: [src] }), physics);
      runtime.sync(loaded.objects, loaded.bindings);
      const node = runtime.world.get('prop_part')!;
      expect([node.mesh.visible, node.visible]).toEqual([false, false]);
      runtime.dispose();
    });

    it('T1-R2-5: canCollide=false with canQuery=true creates raycastable pass-through body across Studio & Runtime', () => {
      const passObj = makeProdPart('pass_1', 'block', { position: { x: 0, y: 1, z: 0 }, scale: { x: 4, y: 4, z: 4 }, canCollide: false, canQuery: true });
      expect(buildNodeBody(buildNodeDef({ ...passObj }, 'pass_1'))).not.toBeNull();
      const bodyFromLoader = createObjectBody(passObj);
      expect(bodyFromLoader).not.toBeNull();
      const physics = new PhysicsWorld();
      physics.addBody(bodyFromLoader!);
      const hit = physics.raycast({ x: 0, y: 1, z: 10 }, { x: 0, y: 0, z: -1 }, 30);
      expect([hit.hit, hit.bodyId]).toEqual([true, bodyFromLoader!.id]);
      const mover = new RigidBody({ id: 'dyn_ball', type: 'dynamic', mass: 1, position: { x: 0, y: 1, z: 5 }, velocity: { x: 0, y: 0, z: -20 }, shape: { type: 'sphere', radius: 0.5 } });
      physics.addBody(mover);
      for (let i = 0; i < 30; i++) physics.step(1 / 60);
      expect(mover.position.z).toBeLessThan(0);
    });
  });

  describe('Tier 2: R2 Boundaries, Guards & Edge Cases', () => {
    it('T2-R2-1: computeOneSidedResize enforces minSize >= 0.1, snapStep, and rotated opposite-face lock', () => {
      const res = computeOneSidedResize({ startPos: { x: 0, y: 1, z: 0 }, startScale: { x: 2, y: 2, z: 2 }, rotation: { x: 0, y: Math.PI / 2, z: 0 }, axis: 'x', sign: 1, delta: 2, snapStep: 0.5 });
      expect(res.scale.x).toBe(4);
      expect(Math.abs(res.position.z)).toBeCloseTo(1, 2);
      expect(computeOneSidedResize({ startPos: { x: 0, y: 1, z: 0 }, startScale: { x: 1, y: 1, z: 1 }, rotation: { x: 0, y: 0, z: 0 }, axis: 'y', sign: 1, delta: -5 }).scale.y).toBeGreaterThanOrEqual(0.1);
    });

    it('T2-R2-2: FaceResizeHandlesController disables handles for non-resizable types and locked objects', () => {
      const ctrl = new FaceResizeHandlesController();
      const scene = new THREE.Scene();
      const cam = makeCamera();
      ctrl.mount(scene);
      const group = scene.getObjectByName('__mochi_face_resize_handles')!;
      ctrl.sync(makeProdPart('scr_1', 'script'), true, cam);
      expect(group.visible).toBe(false);
      ctrl.sync(makeProdPart('lock_1', 'block', { locked: true }), true, cam);
      expect(group.visible).toBe(false);
      ctrl.dispose(scene);
    });

    it('T2-R2-3: computeScrubbedValue enforces min/max, Shift/Alt/Ctrl modifiers, and prevents -0', () => {
      expect(computeScrubbedValue({ startValue: 1, deltaX: -6, step: 1 })).toBe(0);
      expect(Object.is(computeScrubbedValue({ startValue: 0, deltaX: -0.001, step: 0.1 }), -0)).toBe(false);
      expect(computeScrubbedValue({ startValue: 5, deltaX: 60, step: 1, shiftKey: true })).toBe(6);
      expect(computeScrubbedValue({ startValue: 5, deltaX: 6, step: 1, altKey: true, max: 8 })).toBe(8);
      expect(computeScrubbedValue({ startValue: 0.3, deltaX: 6, step: 0.5, ctrlKey: true, min: 0 })).toBe(1);
    });

    it('T2-R2-4: canQuery=false blocks raycast/selectionIdAt and visible=false hides LiveNode mesh on adopt', () => {
      const hidden = makeProdPart('h1', 'block', { visible: false, canCollide: false, canQuery: false });
      const queryBlocked = makeProdPart('nq_1', 'block', { position: { x: 0, y: 1, z: 0 }, scale: { x: 4, y: 4, z: 4 }, canCollide: true, canQuery: false });
      const { runtime, physics } = makeHeadlessRuntime();
      const loaderBody = createObjectBody(queryBlocked)!;
      const runtimeBody = buildNodeBody(buildNodeDef({ ...queryBlocked }, 'nq_rt'))!;
      expect([loaderBody.canQuery, runtimeBody.canQuery]).toEqual([false, false]);
      physics.addBody(loaderBody);
      expect(physics.raycast({ x: 0, y: 1, z: 10 }, { x: 0, y: 0, z: -1 }, 30).hit).toBe(false);
      const rtPhysics = new PhysicsWorld();
      rtPhysics.addBody(runtimeBody);
      expect(rtPhysics.raycast({ x: 0, y: 1, z: 10 }, { x: 0, y: 0, z: -1 }, 30).hit).toBe(false);
      const node = runtime.world.adopt(hidden, buildRuntimeMesh(hidden), null);
      expect([node.visible, node.mesh.visible]).toEqual([false, false]);
      expect(selectionIdAt(makeCamera([0, 0, 10], [0, 0, 0]), makeRayEntries(), createMockCanvas(400, 400) as unknown as HTMLCanvasElement, 200, 200)).toBe('open_id');
      const entries = new Map<string, StudioEntry>([['h1', { data: hidden, mesh: buildRuntimeMesh(hidden) }]]);
      expect(selectionIdAt(makeCamera([0, 1, 10], [0, 1, 0]), entries, createMockCanvas(400, 400) as unknown as HTMLCanvasElement, 200, 200)).toBeUndefined();
      runtime.dispose();
    });

    it('T2-R2-5: serializeNode and parseManifestObjects preserve surface and query/visibility fields', () => {
      const serialized = serializeNode(makeProdPart('ser_1', 'block', { visible: false, transparency: 0.6, canCollide: false, canQuery: true, material: 'ice', materialTexture: 'ice_sheet', castShadow: false }));
      expect(serialized).toMatchObject({ visible: false, transparency: 0.6, canQuery: true, materialTexture: 'ice_sheet' });
      expect(parseManifestObjects(JSON.stringify({ objects: [serialized] }))[0]).toMatchObject({ visible: false, canQuery: true });
    });
  });

  describe('Tier 3: R1 x R2 Pairwise Combinations', () => {
    it('T3-R1xR2-1: Rotated neon part resize -> serialize -> loadWorldFromManifest -> single-sun scene parity', () => {
      const start = makeProdPart('neon_rot', 'block', { position: { x: 0, y: 2, z: 0 }, scale: { x: 2, y: 2, z: 2 }, rotation: { x: 0, y: Math.PI / 2, z: 0 }, color: '#ec4899', material: 'neon' });
      const resized = computeOneSidedResize({ startPos: start.position, startScale: start.scale, rotation: start.rotation, axis: 'x', sign: 1, delta: 2 });
      const updated = serializeNode({ ...start, position: resized.position, scale: resized.scale });
      const scene = new THREE.Scene();
      const env = new SceneEnvironment(scene, STARTER_ENVIRONMENT);
      const loaded = loadWorldFromManifest(scene, JSON.stringify({ objects: [updated] }), new PhysicsWorld());
      expect(loaded.objects[0].scale.x).toBe(4);
      const mat = ((loaded.bindings.get('neon_rot')?.mesh ?? loaded.meshes[0]) as THREE.Mesh).material as THREE.MeshStandardMaterial;
      expect(mat.emissive.getHex()).toBe(new THREE.Color('#ec4899').getHex());
      expect(scene.children.filter((c) => c.name === 'EnvironmentSun')).toHaveLength(1);
      loaded.dispose();
      env.dispose();
    });

    it('T3-R1xR2-2: Hidden pass-through queryable part + StudioGroundGrid toggle work independently end-to-end', () => {
      const part = makeProdPart('ghost_btn', 'block', { position: { x: 0, y: 2, z: 0 }, scale: { x: 3, y: 3, z: 3 }, visible: false, canCollide: false, canQuery: true });
      const { scene, physics, runtime } = makeHeadlessRuntime();
      addFallbackRigAndGrid(scene);
      applyViewportPreferences(scene, null, null, null, { showGrid: true });
      const loaded = loadWorldFromManifest(scene, JSON.stringify({ objects: [part] }), physics);
      runtime.sync(loaded.objects, loaded.bindings);
      expect([scene.getObjectByName('StudioGroundGrid')?.visible, runtime.world.get('ghost_btn')?.mesh.visible]).toEqual([true, false]);
      expect(physics.raycast({ x: 0, y: 2, z: 8 }, { x: 0, y: 0, z: -1 }, 20).hit).toBe(true);
      runtime.dispose();
    });
  });
});
