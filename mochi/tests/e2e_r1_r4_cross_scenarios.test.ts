// Opaque-box E2E tests: Tier 3 pairwise combinations + Tier 4 realistic scenarios (S1-S5).
// Strictly <= 300 lines, zero emojis, imports only from ../src/.

import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';

vi.mock('three', async () => {
  const actual = await vi.importActual<typeof import('three')>('three');
  class MockWebGLRenderer {
    domElement: HTMLCanvasElement;
    info = { render: { calls: 40, triangles: 2000, lines: 0, points: 0 }, memory: { textures: 2, geometries: 2 } };
    shadowMap = { enabled: true, type: actual.PCFSoftShadowMap };
    toneMapping = actual.NoToneMapping;
    toneMappingExposure = 1;
    constructor({ canvas }: { canvas?: HTMLCanvasElement } = {}) {
      this.domElement = canvas || ({ width: 800, height: 450, clientWidth: 800, clientHeight: 450 } as HTMLCanvasElement);
    }
    setSize = vi.fn(); setPixelRatio = vi.fn(); render = vi.fn(); dispose = vi.fn();
  }
  return { ...actual, WebGLRenderer: MockWebGLRenderer };
});

import { ApiClient } from '../src/api/client';
import { MultipartUploader } from '../src/api/multipartUpload';
import { AssetLibraryApi } from '../src/api/assetLibrary';
import { StudioDraftsApi } from '../src/api/studioDrafts';
import { STARTER_ENVIRONMENT, type EnvironmentState } from '../src/engine/environment/environmentTypes';
import { SceneEnvironment } from '../src/engine/environment/SceneEnvironment';
import { computeDayNightLightProfile } from '../src/engine/environment/atmosphereSky';
import { COLOR_GRADING_SHADER, DEFAULT_POST_PROCESSING_CONFIG, PostProcessingPipeline } from '../src/engine/rendering/PostProcessingPipeline';
import { applySettingsToEngine, type EngineSettingsValues } from '../src/engine/runtime/applyEngineSettings';
import { buildProceduralStudioMaterial } from '../src/engine/studio/proceduralMaterials';
import { createRuntimeMaterial, setRuntimeTextureResolver, type MaterialChoice } from '../src/engine/scene/runtimeMaterial';
import { resolveWorldEnvironment } from '../src/engine/scene/attachWorld';
import { parseManifestObjects } from '../src/engine/scene/sceneLoader';
import { StudioCameraRig } from '../src/engine/studio/studioCameraRig';
import { attachStudioScenePointer } from '../src/engine/studio/studioScenePointer';
import { StudioScene } from '../src/engine/studio/studioScene';
import { GizmoTransformBroker } from '../src/engine/studio/gizmoBroker';
import { computeRotateSelection90Updates, computeSnapSelectionGridUpdates } from '../src/engine/studio/mapLayoutOps';
import { buildMapKitObjects, getMapKitItem } from '../src/engine/studio/mapKitCatalog';
import { evaluateMapReadiness } from '../src/engine/studio/mapPlacement';
import { collectClipboard, remapClipboard } from '../src/engine/studio/studioClipboard';
import { getTemplateById } from '../src/components/studio/templates/studioTemplates';
import { StudioViewport } from '../src/pages/studio/StudioViewport';
import { applyBatchOrSingleObjectUpdate } from '../src/pages/studio/studioPageActions';
import { StudioMaterialLibraryPanel } from '../src/components/studio/StudioMaterialLibraryPanel';
import { PhysicsWorld } from '../src/engine/physics';
import { PlaytestRuntime } from '../src/engine/runtime/playtestRuntime';
import { I18nProvider } from '../src/i18n/context';
import {
  createFakeEventTarget, createFakeR2CloudSimulator, createFakeRenderer,
  createMockCanvas, createMockTextureSet, makeStudioPart, withMockFetchAsync, withMockGlobals
} from './e2e_r1_r4_helpers';

describe('E2E Tier 3 (Pairwise) & Tier 4 (Scenarios S1-S5)', () => {
  afterEach(() => { setRuntimeTextureResolver(null); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  describe('Tier 3: Cross-Feature Pairwise Combinations', () => {
    it('T3-1 (F1+F4): custom HDR skybox lowers daytime atmoOverlayOpacity while selective bloom stays intact', () => {
      const envState: EnvironmentState = {
        ...STARTER_ENVIRONMENT,
        customSkyboxUrl: 'https://access-assets.tonnam.online/api/v1/assets/file/assets/sha256/custom_hdr',
        customSkyboxFormat: 'hdr', bloomEnabled: true, bloomThreshold: 1.2, bloomIntensity: 0.3
      };
      const defaultProfile = computeDayNightLightProfile(STARTER_ENVIRONMENT);
      const customProfile = computeDayNightLightProfile(envState);
      expect(defaultProfile.atmoOverlayOpacity).toBeGreaterThanOrEqual(0.25);
      expect(customProfile.atmoOverlayOpacity).toBeLessThan(defaultProfile.atmoOverlayOpacity);

      const renderer = createFakeRenderer();
      const pipeline = new PostProcessingPipeline(renderer, new THREE.Scene(), new THREE.PerspectiveCamera(), {
        bloomEnabled: false, bloomIntensity: 0.3, bloomThreshold: 1.2
      });
      const settings: EngineSettingsValues = {
        graphicsMode: 'manual', qualityLevel: 8, shadowsEnabled: true, bloomEnabled: true, bloomIntensity: 0.8,
        fov: 60, masterVolume: 80, sfxVolume: 80, musicVolume: 80, cameraSensitivity: 1
      };
      applySettingsToEngine(settings, { renderer, pipeline }, 1);
      expect(pipeline.getConfig().bloomEnabled).toBe(false);
      pipeline.dispose();
    });

    it('T3-2 (F1+F5): 5-map PBR material and balanced neon SpawnLocation coexist under PostProcessingPipeline', () => {
      const texSet = createMockTextureSet('https://cdn.example.com/brick.png', true);
      setRuntimeTextureResolver(() => texSet);
      const pbrMat = createRuntimeMaterial(
        { textureUrl: 'https://cdn.example.com/brick.png', metalnessTextureUrl: 'https://cdn.example.com/m.png' } as unknown as MaterialChoice,
        { color: 0xffffff }, false
      ) as THREE.MeshStandardMaterial;
      const neonMat = buildProceduralStudioMaterial(new THREE.Color('#00a2ff'), 'neon');
      expect(pbrMat.metalnessMap).toBe(texSet.metalnessMap);
      expect(neonMat.emissiveIntensity).toBeLessThanOrEqual(0.75);
      expect(COLOR_GRADING_SHADER.fragmentShader).not.toContain('clamp(color, 0.0, 1.0)');
    });

    it('T3-3 (F2+F3): upward orbit + Model group multi-transform & 90-degree rotation stay cohesive', () => {
      const rig = new StudioCameraRig(new THREE.PerspectiveCamera(50, 1.5, 0.1, 1000));
      rig.orbit(30, -280);
      expect(rig.getState().phi).toBeGreaterThan(Math.PI / 2);
      const model = makeStudioPart('m', 'model', { position: { x: 0, y: 0, z: 0 } });
      const child = makeStudioPart('c', 'block', { parentId: 'm', position: { x: 2, y: 1, z: 0 } });
      const patches = computeRotateSelection90Updates([model, child], ['m']);
      expect(patches.find((p) => p.id === 'c')?.updates.position?.z).toBeCloseTo(-2, 2);
    });

    it('T3-4 (F3+F4): Obby below-zero map + R2 custom skybox round-trip through draft save and manifest load', async () => {
      const sim = createFakeR2CloudSimulator();
      const client = new ApiClient({ baseUrl: 'https://api.tonnam.online', authToken: 'tok_c' });
      const uploader = new MultipartUploader(client);
      const lib = new AssetLibraryApi(client);
      const drafts = new StudioDraftsApi(client);
      const obby = getTemplateById('obby')!;

      await withMockFetchAsync(sim.fetch, async () => {
        const sky = await uploader.upload(new Blob([new Uint8Array([1, 2])], { type: 'image/x-exr' }), { filename: 'obby.exr', token: 'tok_c' });
        const { keys } = await lib.listAccessKeys('tok_c');
        const saved = await drafts.save({
          title: 'Obby Custom Sky', objects: obby.objects, scriptCode: obby.scriptCode,
          environment: { ...STARTER_ENVIRONMENT, customSkyboxUrl: sky.publicUrl, customSkyboxAccessId: keys[0].accessId, customSkyboxFormat: 'exr' }
        }, 'tok_c');
        expect(resolveWorldEnvironment(saved.draft.manifestJson, null).customSkyboxAccessId).toBe(keys[0].accessId);
        expect(parseManifestObjects(saved.draft.manifestJson).find((o) => o.id === 'obby_hazard_lava')?.position.y).toBe(-6);
      });
    });

    it('T3-5 (F2+F5): multi-selected parts batch-receive 5-map PBR and retain channels across Model clone', () => {
      const p1 = makeStudioPart('p1', 'block');
      const p2 = makeStudioPart('p2', 'block', { position: { x: 4, y: 1, z: 0 } });
      const map = new Map([['p1', p1], ['p2', p2]]);
      const pbrPatch = {
        textureAccessId: 'acc_c', textureUrl: 'https://cdn.example.com/c.png',
        normalTextureAccessId: 'acc_n', normalTextureUrl: 'https://cdn.example.com/n.png',
        roughnessTextureAccessId: 'acc_r', roughnessTextureUrl: 'https://cdn.example.com/r.png',
        metalnessTextureAccessId: 'acc_m', metalnessTextureUrl: 'https://cdn.example.com/m.png',
        aoTextureAccessId: 'acc_ao', aoTextureUrl: 'https://cdn.example.com/ao.png'
      } as unknown as Record<string, unknown>;
      applyBatchOrSingleObjectUpdate(['p1', 'p2'], 'p1', pbrPatch, (id, patch) => map.set(id, { ...map.get(id)!, ...patch }));
      let idx = 0;
      const cloned = remapClipboard(collectClipboard([...map.values()], ['p1', 'p2']), (t) => `c_${t}_${++idx}`) as unknown as Array<Record<string, unknown>>;
      expect(cloned).toHaveLength(2);
      expect(cloned[0].metalnessTextureAccessId).toBe('acc_m');
      expect(cloned[1].aoTextureUrl).toBe('https://cdn.example.com/ao.png');
    });
  });

  describe('Tier 4: Realistic End-to-End Scenarios (S1-S5)', () => {
    it('T4-S1: Obby template opens with balanced lighting, selective bloom, visible blue sky, and advancing clouds', () => {
      const obby = getTemplateById('obby')!;
      expect(obby.objects.length).toBeGreaterThanOrEqual(8);
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(50, 1.5, 0.1, 1000);
      camera.position.set(0, 6, -12);
      const env = new SceneEnvironment(scene, STARTER_ENVIRONMENT);
      const profile = computeDayNightLightProfile(env.getState());
      const pipeline = new PostProcessingPipeline(createFakeRenderer(), scene, camera);

      env.update(0.1, camera.position);
      expect(STARTER_ENVIRONMENT.outdoorAmbientColor.toLowerCase()).not.toBe('#ffffff');
      expect(DEFAULT_POST_PROCESSING_CONFIG.bloomThreshold).toBeGreaterThanOrEqual(1.1);
      expect(profile.atmoOverlayOpacity).toBeGreaterThanOrEqual(0.25);
      expect(env.getCelestial().getCloudTime()).toBeGreaterThan(0);
      pipeline.dispose();
      env.dispose();
    });

    it('T4-S2: Studio viewport navigation drives right-drag look-up, middle-drag pan, zoom, and 3D flycam', () => {
      const canvas = createMockCanvas(800, 600);
      const fakeWindow = createFakeEventTarget();
      const camera = new THREE.PerspectiveCamera(50, 1.33, 0.1, 1000);
      const rig = new StudioCameraRig(camera);
      withMockGlobals({ window: fakeWindow, document: { activeElement: { tagName: 'BODY', isContentEditable: false } } }, () => {
        const detach = attachStudioScenePointer({
          canvas: canvas as unknown as HTMLCanvasElement, getScene: () => new THREE.Scene(),
          getCamera: () => camera, getEntries: () => new Map(), getBrush: () => null,
          isGizmoBusy: () => false, onDragEnd: vi.fn(), getCameraRig: () => rig, isFlyMode: () => true,
          onSelectSingle: vi.fn(), onToggleSelect: vi.fn(), onClearSelect: vi.fn(), onTerrainUpdate: vi.fn()
        });
        canvas.emit('pointerdown', { button: 2, pointerId: 1, clientX: 400, clientY: 300 });
        fakeWindow.emit('pointermove', { button: 2, pointerId: 1, clientX: 430, clientY: 50 });
        fakeWindow.emit('pointerup', { button: 2, pointerId: 1, clientX: 430, clientY: 50 });
        expect(rig.getState().phi).toBeGreaterThan(Math.PI / 2);

        const targetBefore = { ...rig.getState().target };
        canvas.emit('pointerdown', { button: 1, pointerId: 2, clientX: 400, clientY: 300 });
        fakeWindow.emit('pointermove', { button: 1, pointerId: 2, clientX: 460, clientY: 280 });
        fakeWindow.emit('pointerup', { button: 1, pointerId: 2, clientX: 460, clientY: 280 });
        expect(rig.getState().target).not.toEqual(targetBefore);

        fakeWindow.emit('keydown', { key: 'w' });
        rig.advance(0.1);
        expect(rig.getState().target.y).toBeGreaterThan(targetBefore.y);
        detach();
      });
    });

    it('T4-S3: Map building inserts parts, stamps kit, transforms multi-select & Model group, and passes readiness', () => {
      const scene = new StudioScene();
      scene.init(createMockCanvas(800, 600) as unknown as HTMLCanvasElement);
      const kit = buildMapKitObjects(getMapKitItem('spawn_gate')!, { x: 0, y: 0.5, z: 0 }, 0, 's3');
      const a = makeStudioPart('s3_a', 'block', { position: { x: 2.3, y: 1, z: 0 } });
      const b = makeStudioPart('s3_b', 'block', { position: { x: 6.3, y: 1, z: 0 } });
      const floor = makeStudioPart('s3_floor', 'platform', { position: { x: 0, y: -0.5, z: 0 }, scale: { x: 30, y: 1, z: 30 } });
      const all = [floor, ...kit, a, b];
      all.forEach((o) => scene.addObject(o));
      scene.selectObjects(['s3_a', 's3_b']);
      const broker = new GizmoTransformBroker({
        getSelectedIds: () => scene.getSelectedIds(), getObject: (id) => all.find((o) => o.id === id),
        getMode: () => 'translate', apply: (id, tr) => scene.updateObject(id, tr)
      });
      broker.setDragging(true);
      broker.change({ position: { x: 4.3, y: 1, z: 2 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 2, y: 2, z: 2 } });
      broker.setDragging(false);
      const snapped = computeSnapSelectionGridUpdates(scene.exportSnapshot('S3').objects, ['s3_a', 's3_b'], 2);
      expect(snapped.find((p) => p.id === 's3_a')?.updates.position?.x).toBe(4);
      expect(evaluateMapReadiness(scene.exportSnapshot('S3').objects).playable).toBe(true);
      scene.destroy();
    });

    it('T4-S4: Obby playtest keeps builder canvas mounted, avoids y=0 runtime_floor, and disposes cleanly', async () => {
      const obby = getTemplateById('obby')!;
      const stub = vi.fn();
      const vpHtml = renderToString(React.createElement(I18nProvider, {
        initialLocale: 'en',
        children: React.createElement(StudioViewport, {
          view: 'builder', canvas: React.createElement('canvas', { 'data-testid': 's4-builder-canvas' }),
          objects: obby.objects, animation: { clips: [], replaceClips: stub } as never,
          script: { code: obby.scriptCode, onCodeChange: stub, logs: [], executionTimeMs: null, hasError: false, errorMessage: null, isTesting: false, clearLogs: stub, runTest: stub },
          publish: { title: 'Obby', slug: 'obby', versionNumber: '1.0.0', description: '', notice: null, error: null, isPublishing: false, progress: null, onTitleChange: stub, onSlugChange: stub, onVersionChange: stub, onDescriptionChange: stub, onSubmit: stub },
          play: { objects: obby.objects, title: 'Obby', onStop: stub, onLog: stub }
        })
      }));
      expect(vpHtml).toContain('s4-builder-canvas');
      expect(vpHtml).toContain('Stop playtest');

      const addedBodies: string[] = [];
      const origAddBody = PhysicsWorld.prototype.addBody;
      vi.spyOn(PhysicsWorld.prototype, 'addBody').mockImplementation(function (this: PhysicsWorld, body) {
        addedBodies.push(body.id);
        return origAddBody.call(this, body);
      });
      vi.stubGlobal('requestAnimationFrame', () => 1);
      vi.stubGlobal('cancelAnimationFrame', stub);

      const runtime = new PlaytestRuntime({ canvas: createMockCanvas(800, 450) as unknown as HTMLCanvasElement, objects: obby.objects, title: 'Obby', environment: STARTER_ENVIRONMENT });
      await runtime.start();
      runtime.dispose();
      expect(addedBodies).not.toContain('runtime_floor');
    });

    it('T4-S5: Creator uploads .exr skybox + 5 PBR maps to R2, sets unlisted, saves draft, and renders in Studio & runtime', async () => {
      const sim = createFakeR2CloudSimulator();
      const client = new ApiClient({ baseUrl: 'https://api.tonnam.online', authToken: 'tok_c' });
      const [uploader, lib, drafts] = [new MultipartUploader(client), new AssetLibraryApi(client), new StudioDraftsApi(client)];

      await withMockFetchAsync(sim.fetch, async () => {
        const sky = await uploader.upload(new Blob([new Uint8Array([1, 2, 3])], { type: '' }), { filename: 'alpine.exr', token: 'tok_c' });
        const names = ['color.png', 'normal.png', 'roughness.png', 'metalness.png', 'ao.png'];
        const pbrUploads = [];
        for (let i = 0; i < names.length; i++) {
          pbrUploads.push(await uploader.upload(new Blob([new Uint8Array([10 + i, 20])], { type: 'image/png' }), { filename: names[i], token: 'tok_c' }));
        }
        const { files } = await lib.listFiles({}, 'tok_c');
        for (const f of files) await lib.updateFile(f.id, { visibility: 'unlisted' }, 'tok_c');
        const { keys } = await lib.listAccessKeys('tok_c');
        const byKey = new Map(keys.map((k) => [k.objectKey, k]));

        const part = makeStudioPart('s5_part', 'block', {
          textureAccessId: byKey.get(pbrUploads[0].assetKey)!.accessId, textureUrl: pbrUploads[0].publicUrl,
          normalTextureAccessId: byKey.get(pbrUploads[1].assetKey)!.accessId, normalTextureUrl: pbrUploads[1].publicUrl,
          roughnessTextureAccessId: byKey.get(pbrUploads[2].assetKey)!.accessId, roughnessTextureUrl: pbrUploads[2].publicUrl,
          metalnessTextureAccessId: byKey.get(pbrUploads[3].assetKey)!.accessId, metalnessTextureUrl: pbrUploads[3].publicUrl,
          aoTextureAccessId: byKey.get(pbrUploads[4].assetKey)!.accessId, aoTextureUrl: pbrUploads[4].publicUrl
        });
        const env: EnvironmentState = { ...STARTER_ENVIRONMENT, customSkyboxUrl: sky.publicUrl, customSkyboxAccessId: byKey.get(sky.assetKey)!.accessId, customSkyboxFormat: 'exr' };
        const saved = await drafts.save({ title: 'R2 PBR World', objects: [part], scriptCode: '', environment: env }, 'tok_c');
        const [reloaded] = parseManifestObjects(saved.draft.manifestJson) as unknown as Array<Record<string, unknown>>;
        expect(reloaded.metalnessTextureAccessId).toBe(byKey.get(pbrUploads[3].assetKey)!.accessId);

        const texSet = createMockTextureSet(pbrUploads[0].publicUrl, true);
        setRuntimeTextureResolver(() => texSet);
        const mat = createRuntimeMaterial(reloaded as unknown as MaterialChoice, { color: 0xffffff }, false) as THREE.MeshStandardMaterial;
        expect(mat.aoMap).toBe(texSet.aoMap);

        const panelHtml = renderToString(React.createElement(StudioMaterialLibraryPanel, {
          uploads: [{ accessId: byKey.get(pbrUploads[0].assetKey)!.accessId, fileId: files[1].id, name: 'color.png', url: pbrUploads[0].publicUrl, status: 'ready' }],
          onApply: vi.fn()
        }));
        expect(panelHtml).toContain('color.png');
      });
    });
  });
});
