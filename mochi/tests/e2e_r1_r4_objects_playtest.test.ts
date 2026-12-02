// Opaque-box E2E tests for F3 (R2): Multi-select gizmo persistence, Model group ops,
// Map Kit placement, below-zero placement, and Playtest Obby fall/respawn physics.

import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';

vi.mock('three', async () => {
  const actual = await vi.importActual<typeof import('three')>('three');
  class MockWebGLRenderer {
    domElement: HTMLCanvasElement;
    info = { render: { calls: 10, triangles: 500, lines: 0, points: 0 }, memory: { textures: 1, geometries: 1 } };
    shadowMap = { enabled: true, type: actual.PCFSoftShadowMap };
    toneMapping = actual.NoToneMapping;
    toneMappingExposure = 1;
    constructor({ canvas }: { canvas?: HTMLCanvasElement } = {}) {
      this.domElement = canvas || ({ width: 800, height: 450, clientWidth: 800, clientHeight: 450 } as HTMLCanvasElement);
    }
    setSize = vi.fn();
    setPixelRatio = vi.fn();
    render = vi.fn();
    dispose = vi.fn();
  }
  return { ...actual, WebGLRenderer: MockWebGLRenderer };
});

import { StudioScene } from '../src/engine/studio/studioScene';
import { GizmoTransformBroker } from '../src/engine/studio/gizmoBroker';
import {
  computeDropGroundUpdates,
  computeRotateSelection90Updates,
  computeSnapSelectionGridUpdates
} from '../src/engine/studio/mapLayoutOps';
import { collectClipboard, hasDanglingReferences, offsetClipboard, remapClipboard } from '../src/engine/studio/studioClipboard';
import { buildMapKitObjects, getMapKitItem } from '../src/engine/studio/mapKitCatalog';
import { generateMapBlueprint } from '../src/engine/studio/mapBlueprints';
import { evaluateMapReadiness, raycastMapSurface } from '../src/engine/studio/mapPlacement';
import { collectWithDescendants } from '../src/components/studio/useStudioDocument';
import { getTemplateById } from '../src/components/studio/templates/studioTemplates';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { PhysicsWorld } from '../src/engine/physics';
import { PlaytestRuntime } from '../src/engine/runtime/playtestRuntime';
import { collectSpawnPoints, FALLBACK_SPAWN, resolveSpawnPoint } from '../src/engine/scene/spawnResolver';
import { applyBatchOrSingleObjectUpdate, executeStudioCommand } from '../src/pages/studio/studioPageActions';
import { StudioPropertiesPanel } from '../src/components/studio/shell/StudioPropertiesPanel';
import { StudioPage } from '../src/pages/StudioPage';
import { I18nProvider } from '../src/i18n/context';
import { createMockCanvas, makeStudioPart } from './e2e_r1_r4_helpers';

describe('E2E F3 (R2): Object Manipulation, Models & Obby Playtest', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('Tier 1: Happy Path Requirements', () => {
    it('T1-F3-1: multi-select GizmoTransformBroker propagates deltas and StudioPage avoids startup selection desync', () => {
      const objs = new Map([
        ['a', makeStudioPart('a', 'block', { position: { x: 0, y: 1, z: 0 } })],
        ['b', makeStudioPart('b', 'block', { position: { x: 4, y: 1, z: 2 } })]
      ]);
      const broker = new GizmoTransformBroker({
        getSelectedIds: () => ['a', 'b'],
        getObject: (id) => objs.get(id),
        getMode: () => 'translate',
        apply: (id, tr) => {
          const cur = objs.get(id)!;
          objs.set(id, { ...cur, ...tr });
        }
      });
      const batchCalls: Array<Array<{ id: string }>> = [];
      broker.setCallbacks(vi.fn(), (updates) => batchCalls.push(updates));

      broker.setDragging(true);
      broker.change({ position: { x: 3, y: 2, z: -1 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 2, y: 2, z: 2 } });
      broker.setDragging(false);

      expect(objs.get('a')!.position).toEqual({ x: 3, y: 2, z: -1 });
      expect(objs.get('b')!.position).toEqual({ x: 7, y: 2, z: 1 });
      expect(batchCalls).toHaveLength(1);
      expect(batchCalls[0].map((u) => u.id)).toEqual(['a', 'b']);

      // StudioPage startup must keep selectedService and selectedObject synchronized (not Lighting in Properties while part is selected)
      const studioHtml = renderToString(
        React.createElement(I18nProvider, {
          initialLocale: 'en',
          children: React.createElement(StudioPage, { onGamePublished: vi.fn() })
        })
      );
      expect(studioHtml).toContain('Studio');
      const lightingInspectorActive = studioHtml.includes('Atmosphere Presets') && studioHtml.includes('LightingService');
      const baseplateSelectedInTree = studioHtml.includes('Baseplate_Platform');
      // If a workspace part is selected by default, Properties should show it, or nothing should be selected while Lighting is active
      expect(lightingInspectorActive && baseplateSelectedInTree && studioHtml.includes('border-studio-accent')).toBe(false);
    });

    it('T1-F3-2: Model group layout ops and clipboard duplication keep hierarchy intact', () => {
      const model = makeStudioPart('m1', 'model', { position: { x: 0, y: 0, z: 0 } });
      const c1 = makeStudioPart('c1', 'block', { parentId: 'm1', position: { x: 2.3, y: 4, z: 0.2 } });
      const c2 = makeStudioPart('c2', 'block', { parentId: 'm1', position: { x: -2.1, y: 4, z: 0.2 } });
      const floor = makeStudioPart('fl', 'platform', { position: { x: 0, y: -0.5, z: 0 }, scale: { x: 30, y: 1, z: 30 } });
      const all = [floor, model, c1, c2];

      const rotPatches = computeRotateSelection90Updates(all, ['m1']);
      expect(rotPatches.some((p) => p.id === 'c1' && Math.abs(p.updates.position!.z - -2.3) < 0.01)).toBe(true);

      const snapPatches = computeSnapSelectionGridUpdates(all, ['m1'], 2);
      expect(snapPatches.find((p) => p.id === 'm1')?.updates.position).toEqual({ x: 0, y: 0, z: 0 });

      const dropPatches = computeDropGroundUpdates(all, ['m1']);
      expect(dropPatches.find((p) => p.id === 'm1')?.updates.position?.y).toBe(0);

      let seq = 0;
      const copied = collectClipboard(all, ['m1']);
      expect(copied).toHaveLength(3);
      const pasted = offsetClipboard(remapClipboard(copied, (t) => `dup_${t}_${++seq}`), 1);
      expect(pasted).toHaveLength(3);
      expect(hasDanglingReferences(pasted, [...all, ...pasted])).toBe(false);
      const newModel = pasted.find((o) => o.type === 'model')!;
      expect(pasted.filter((o) => o.parentId === newModel.id)).toHaveLength(2);
    });

    it('T1-F3-3: Map Kit stamping and Sky Obby blueprint produce playable map readiness', () => {
      const kitItem = getMapKitItem('spawn_gate');
      expect(kitItem).toBeDefined();
      const stamped = buildMapKitObjects(kitItem!, { x: 0, y: 0, z: 0 }, 0, 'kit_test');
      expect(stamped.length).toBeGreaterThanOrEqual(1);

      const blueprint = generateMapBlueprint('sky_obby');
      const report = evaluateMapReadiness(blueprint.objects);
      expect(report.hasSpawn).toBe(true);
      expect(report.hasGround).toBe(true);
      expect(report.playable).toBe(true);
      expect(report.warnings).toEqual([]);
    });

    it('T1-F3-4: StudioScene selection, gizmo mode/space, and snapshot export/import round-trip cleanly', () => {
      const canvas = createMockCanvas(800, 600);
      const scene = new StudioScene();
      scene.init(canvas as unknown as HTMLCanvasElement);
      scene.addObject(makeStudioPart('p1', 'block'));
      scene.addObject(makeStudioPart('p2', 'sphere', { position: { x: 4, y: 1, z: 0 } }));

      scene.selectObjects(['p1', 'p2']);
      expect(scene.getSelectedIds()).toEqual(['p1', 'p2']);

      scene.setGizmoMode('rotate');
      expect(scene.getGizmoMode()).toBe('rotate');
      scene.setGizmoSpace('local');
      expect(scene.getGizmoSpace()).toBe('local');

      const snap = scene.exportSnapshot('Test Map');
      expect(snap.objects).toHaveLength(2);
      scene.clearAll();
      expect(scene.exportSnapshot('Empty').objects).toHaveLength(0);
      scene.importSnapshot(snap);
      expect(scene.exportSnapshot('Restored').objects.map((o) => o.id)).toEqual(['p1', 'p2']);
      scene.destroy();
    });

    it('T1-F3-5: PlaytestRuntime on Obby template omits blocking y=0 runtime_floor so falling reaches y=-6 lava', async () => {
      const obby = getTemplateById('obby')!;
      expect(obby).toBeDefined();
      const addedBodyIds: string[] = [];
      const origAddBody = PhysicsWorld.prototype.addBody;
      vi.spyOn(PhysicsWorld.prototype, 'addBody').mockImplementation(function (this: PhysicsWorld, body) {
        addedBodyIds.push(body.id);
        return origAddBody.call(this, body);
      });
      vi.stubGlobal('requestAnimationFrame', () => 1);
      vi.stubGlobal('cancelAnimationFrame', vi.fn());

      const canvas = createMockCanvas(800, 450);
      const runtime = new PlaytestRuntime({
        canvas: canvas as unknown as HTMLCanvasElement,
        objects: obby.objects,
        title: obby.name,
        environment: STARTER_ENVIRONMENT
      });

      await runtime.start();
      runtime.dispose();

      expect(addedBodyIds).toContain('obby_hazard_lava');
      // Obby map has hazards below y=0 (Lava_Hazard_Floor at y=-6): runtime_floor at y=0 must NOT block falling!
      expect(addedBodyIds).not.toContain('runtime_floor');
    });
  });

  describe('Tier 2: Placement, Spawn, Batching & Hierarchy Edge Cases', () => {
    it('T2-F3-1: raycastMapSurface places objects on below-zero platforms without clamping y to >= 0', () => {
      const canvas = createMockCanvas(400, 400);
      const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
      camera.position.set(0, 5, 12);
      camera.lookAt(0, -5, 0);
      camera.updateMatrixWorld(true);

      const subFloor = new THREE.Mesh(new THREE.BoxGeometry(20, 1, 20), new THREE.MeshBasicMaterial());
      subFloor.position.set(0, -5.5, 0);
      subFloor.updateMatrixWorld(true);

      const entries = new Map([
        ['sub_floor', { data: makeStudioPart('sub_floor', 'platform', { position: { x: 0, y: -5.5, z: 0 }, scale: { x: 20, y: 1, z: 20 } }), mesh: subFloor }]
      ]);

      const hit = raycastMapSurface(camera, entries, canvas as unknown as HTMLCanvasElement, 200, 200, 1);
      expect(hit).not.toBeNull();
      expect(hit!.y).toBeLessThan(0);
    });

    it('T2-F3-2: spawnResolver resolves zone, neutral, elevated/below-zero spawns, and empty fallback', () => {
      const spawns = collectSpawnPoints([
        makeStudioPart('s_red', 'spawn', { position: { x: 10, y: -4, z: 0 }, scale: { x: 4, y: 0.4, z: 4 }, neutral: false, spawnZone: 'Red' }),
        makeStudioPart('s_neutral', 'spawn', { position: { x: 0, y: 2, z: 0 }, scale: { x: 4, y: 0.4, z: 4 }, neutral: true })
      ]);
      expect(resolveSpawnPoint(spawns, { zone: 'red' })).toEqual({ x: 10, y: -2.8, z: 0 });
      expect(resolveSpawnPoint(spawns, { zone: 'missing' })).toEqual({ x: 0, y: 3.2, z: 0 });
      expect(resolveSpawnPoint([])).toEqual(FALLBACK_SPAWN);
    });

    it('T2-F3-3: batchable property updates sync across multi-select while empty selection renders guidance', () => {
      const updated: Array<{ id: string; patch: Record<string, unknown> }> = [];
      applyBatchOrSingleObjectUpdate(
        ['p1', 'p2', 'p3'],
        'p1',
        { color: '#22d3ee', material: 'metal' },
        (id, patch) => updated.push({ id, patch })
      );
      expect(updated.map((u) => u.id)).toEqual(['p1', 'p2', 'p3']);

      updated.length = 0;
      applyBatchOrSingleObjectUpdate(
        ['p1', 'p2', 'p3'],
        'p1',
        { name: 'OnlyPrimary' },
        (id, patch) => updated.push({ id, patch })
      );
      expect(updated.map((u) => u.id)).toEqual(['p1']);

      const emptyHtml = renderToString(
        React.createElement(StudioPropertiesPanel, {
          selectedObject: null,
          selectedService: null,
          selectedCount: 0,
          objects: [],
          environment: STARTER_ENVIRONMENT,
          onEnvironmentChange: vi.fn(),
          onUpdateObject: vi.fn()
        })
      );
      expect(emptyHtml).toContain('Nothing is selected');
    });

    it('T2-F3-4: executeStudioCommand routes valid commands, ignores whitespace, and forwards Lua', () => {
      const onPlay = vi.fn();
      const onAddObject = vi.fn(() => 'new_1');
      const onEnvironmentChange = vi.fn();
      const onRunLua = vi.fn(async () => {});
      const ctx = {
        onPlay, onStop: vi.fn(), onSave: vi.fn(), onPublish: vi.fn(), onClearLogs: vi.fn(),
        onSelectAll: vi.fn(), onUndo: vi.fn(), onRedo: vi.fn(), onDeleteSelection: vi.fn(),
        onDuplicateSelection: vi.fn(), onAddObject, onBakeLightmap: vi.fn(), onExportProject: vi.fn(),
        onImportProject: vi.fn(), onEnvironmentChange, onRunLua, log: vi.fn()
      };

      executeStudioCommand('   ', ctx);
      expect(onPlay).not.toHaveBeenCalled();

      executeStudioCommand('play', ctx);
      executeStudioCommand('insert spawn', ctx);
      executeStudioCommand('time 18.5', ctx);
      executeStudioCommand('print("hello")', ctx);

      expect(onPlay).toHaveBeenCalledTimes(1);
      expect(onAddObject).toHaveBeenCalledWith('spawn');
      expect(onEnvironmentChange).toHaveBeenCalled();
      expect(onRunLua).toHaveBeenCalledWith('print("hello")');
    });

    it('T2-F3-5: collectWithDescendants removes nested Model children cleanly with no dangling references', () => {
      const root = makeStudioPart('root_m', 'model');
      const child = makeStudioPart('child_m', 'model', { parentId: 'root_m' });
      const leaf = makeStudioPart('leaf_p', 'block', { parentId: 'child_m' });
      const survivor = makeStudioPart('keep_p', 'block');
      const all = [root, child, leaf, survivor];

      const doomed = collectWithDescendants(all, ['root_m']);
      expect([...doomed].sort()).toEqual(['child_m', 'leaf_p', 'root_m']);
      const remaining = all.filter((o) => !doomed.has(o.id));
      expect(remaining.map((o) => o.id)).toEqual(['keep_p']);
      expect(hasDanglingReferences(remaining, remaining)).toBe(false);
    });
  });
});
