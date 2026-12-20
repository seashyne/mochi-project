// End-to-end cross-system verification for:
// 1. Single-sided 6-face resize pointer drag (studioScenePointer -> FaceResizeHandlesController)
// 2. Consistent Part color/emissive updates + Visible parity (Studio <-> Runtime)
// 3. Pro Properties (15 materials, 24 PBR textures, Quick Status Bar, 1-Side Size tools, BrickColor palette)
// 4. Dedicated Publish & Version Manager (Save Versions vs Game Semantic Version vs Published Releases)
// 5. Pro Script Workspace & child Script -> parent Part live Lua control

import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';

import { FaceResizeHandlesController } from '../src/engine/studio/faceResizeHandles';
import { attachStudioScenePointer } from '../src/engine/studio/studioScenePointer';
import { StudioCameraRig } from '../src/engine/studio/studioCameraRig';
import { applyMeshAppearance, buildObjectMesh as buildStudioMesh } from '../src/engine/studio/studioMeshBuilder';
import { buildObjectMesh as buildRuntimeMesh } from '../src/engine/scene/objectMeshes';
import { createStudioObjectInstance } from '../src/components/studio/studioObjectFactory';
import { StudioPropertiesPanel } from '../src/components/studio/shell/StudioPropertiesPanel';
import { StudioBrickColorPopover, BRICK_COLOR_PALETTE } from '../src/components/studio/shell/StudioColorAndTextureFields';
import { StudioPublishPage } from '../src/components/studio/StudioPublishPage';
import { bumpSemanticVersion } from '../src/components/studio/StudioVersionHistoryPanels';
import { I18nProvider } from '../src/i18n/context';
import { StudioScriptTab } from '../src/components/studio/StudioScriptTab';
import { recordPublishedRelease, saveProjectSnapshot } from '../src/engine/studio/projectFileStore';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { PhysicsWorld } from '../src/engine/physics';
import { AudioBus } from '../src/engine/runtime/audioBus';
import { GameState } from '../src/engine/runtime/gameState';
import { createPlayerApi, type RuntimeApiDeps } from '../src/engine/runtime/luaNodeApi';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { ScriptContext } from '../src/engine/runtime/scriptContext';
import type { StudioObject } from '../src/engine/studio/types';

function makeBlock(overrides: Partial<StudioObject> = {}): StudioObject {
  return {
    id: 'block_1',
    name: 'Block_1',
    type: 'block',
    position: { x: 0, y: 1, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    scale: { x: 4, y: 2, z: 4 },
    color: '#6366f1',
    material: 'plastic',
    anchored: true,
    canCollide: true,
    ...overrides
  };
}

describe('Pro Studio End-to-End Cross-System Parity', () => {
  it('drags a single +X face handle via studioScenePointer without moving the -X face', () => {
    const winListeners = new Map<string, Set<(ev: unknown) => void>>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      addEventListener: (type: string, fn: (ev: unknown) => void) => {
        if (!winListeners.has(type)) winListeners.set(type, new Set());
        winListeners.get(type)!.add(fn);
      },
      removeEventListener: (type: string, fn: (ev: unknown) => void) => {
        winListeners.get(type)?.delete(fn);
      }
    };

    try {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(50, 800 / 600, 0.25, 1800);
      camera.position.set(0, 4, 14);
      camera.lookAt(0, 1, 0);
      camera.updateMatrixWorld(true);
      camera.updateProjectionMatrix();

      const handles = new FaceResizeHandlesController();
      handles.mount(scene);
      const block = makeBlock();
      handles.sync(block, true, camera);

      const plusXAnchor = scene.getObjectByName('__mochi_face_resize_handles')!.children[0];
      plusXAnchor.updateMatrixWorld(true);
      const worldPos = new THREE.Vector3().setFromMatrixPosition(plusXAnchor.matrixWorld);
      const ndc = worldPos.clone().project(camera);
      const startX = (ndc.x + 1) * 0.5 * 800;
      const startY = (-ndc.y + 1) * 0.5 * 600;

      const canvasListeners = new Map<string, Set<(ev: unknown) => void>>();
      const fakeCanvas = {
        style: { cursor: '' },
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }),
        addEventListener: (type: string, fn: (ev: unknown) => void) => {
          if (!canvasListeners.has(type)) canvasListeners.set(type, new Set());
          canvasListeners.get(type)!.add(fn);
        },
        removeEventListener: (type: string, fn: (ev: unknown) => void) => {
          canvasListeners.get(type)?.delete(fn);
        }
      } as unknown as HTMLCanvasElement;

      const resizedEvents: Array<{ position: StudioObject['position']; scale: StudioObject['scale'] }> = [];
      const detach = attachStudioScenePointer({
        canvas: fakeCanvas,
        getScene: () => scene,
        getCamera: () => camera,
        getEntries: () => new Map(),
        getBrush: () => null,
        getGizmoMode: () => 'scale',
        getFaceHandles: () => handles,
        onFaceResize: (_id, transform) => resizedEvents.push(transform),
        isGizmoBusy: () => false,
        onDragEnd: () => {},
        getCameraRig: () => new StudioCameraRig(camera),
        isFlyMode: () => false,
        onSelectSingle: () => {},
        onToggleSelect: () => {},
        onClearSelect: () => {},
        onTerrainUpdate: () => {}
      });

      for (const fn of canvasListeners.get('pointerdown') ?? []) {
        fn({ button: 0, clientX: startX, clientY: startY, altKey: false, preventDefault: () => {} });
      }
      expect(handles.isDragging()).toBe(true);

      for (const fn of winListeners.get('pointermove') ?? []) {
        fn({ clientX: startX + 90, clientY: startY, ctrlKey: false, metaKey: false });
      }
      for (const fn of winListeners.get('pointerup') ?? []) {
        fn({});
      }
      detach();

      expect(resizedEvents.length).toBeGreaterThan(0);
      const last = resizedEvents[resizedEvents.length - 1];
      expect(last.scale.x).toBeGreaterThan(4.2);
      expect(last.scale.y).toBe(2);
      expect(last.scale.z).toBe(4);
      const leftFaceX = last.position.x - last.scale.x * 0.5;
      expect(leftFaceX).toBeCloseTo(-2, 2);
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });

  it('updates Neon emissive colour live and honours Visible=false across Studio and Runtime', () => {
    const neonObj = makeBlock({ material: 'neon', color: '#38bdf8' });
    const mesh = buildStudioMesh(neonObj) as THREE.Mesh;
    applyMeshAppearance(mesh, { ...neonObj, color: '#f97316' });
    const mat = mesh.material as THREE.MeshStandardMaterial;
    const targetOrange = new THREE.Color('#f97316');
    expect(mat.emissive.r).toBeCloseTo(targetOrange.r, 2);
    expect(mat.emissive.g).toBeCloseTo(targetOrange.g, 2);
    expect(mat.emissive.b).toBeCloseTo(targetOrange.b, 2);

    applyMeshAppearance(mesh, { ...neonObj, visible: false });
    expect(mesh.visible).toBe(false);
    expect(buildRuntimeMesh({ ...neonObj, visible: false }).visible).toBe(false);

    expect(buildRuntimeMesh(createStudioObjectInstance('script', 'scr_1', 1))).toBeInstanceOf(THREE.Group);
    expect(buildRuntimeMesh(createStudioObjectInstance('local_script', 'lscr_1', 1))).toBeInstanceOf(THREE.Group);
  });

  it('renders Pro Properties with 15 materials, 24 PBR textures, Quick Bar, 1-Side Size tools, and 36 BrickColors', () => {
    const html = renderToString(
      <StudioPropertiesPanel
        selectedObject={makeBlock()}
        selectedService={null}
        selectedCount={1}
        objects={[makeBlock()]}
        environment={STARTER_ENVIRONMENT}
        onEnvironmentChange={vi.fn()}
        onUpdateObject={vi.fn()}
        onOpenToolboxTab={vi.fn()}
      />
    );
    expect(html).toContain('Smooth Plastic');
    expect(html).toContain('Diamond Plate');
    expect(html).toContain('ForceField');
    expect(html).toContain('Red Brick');
    expect(html).toContain('White Marble');
    expect(html).toContain('Collide: On');
    expect(html).toContain('Visible');
    expect(html).toContain('1-Side:');

    const paletteHtml = renderToString(<StudioBrickColorPopover value="#6366f1" onChange={vi.fn()} />);
    expect(BRICK_COLOR_PALETTE.length).toBe(36);
    expect(paletteHtml).toContain('Indigo');
  });

  it('separates Studio Save Versions from Published Game Releases and bumps semantic versions', async () => {
    expect(bumpSemanticVersion('1.0.0', 'patch')).toBe('1.0.1');
    expect(bumpSemanticVersion('1.0.4', 'minor')).toBe('1.1.0');
    expect(bumpSemanticVersion('1.2.3', 'major')).toBe('2.0.0');

    const baseArchive = {
      title: 'Sky Obby',
      slug: 'sky-obby',
      versionNumber: '1.0.0',
      description: 'Initial draft',
      objects: [makeBlock()],
      scriptCode: '',
      environment: STARTER_ENVIRONMENT,
      serverScripts: [],
      remoteEvents: [],
      animations: [],
      animationStateMachine: null
    };
    const afterSnap = await saveProjectSnapshot('proj_ver_test', 'Draft Stage 1', baseArchive);
    expect(afterSnap.snapshots?.length).toBe(1);
    expect(afterSnap.publishedReleases?.length ?? 0).toBe(0);

    const afterPub = await recordPublishedRelease('proj_ver_test', '1.1.0', 'Live update 1', baseArchive);
    expect(afterPub.snapshots?.length).toBe(1);
    expect(afterPub.publishedReleases?.length).toBe(1);
    expect(afterPub.publishedReleases?.[0].versionNumber).toBe('1.1.0');

    const modalHtml = renderToString(
      <I18nProvider initialLocale="en">
        <StudioPublishPage
          projectId="proj_ver_test" title="Sky Obby" slug="sky-obby"
          versionNumber="1.1.0" description="Live update" objects={[makeBlock()]}
          notice={null} error={null} isPublishing={false} progress={null}
          onTitleChange={vi.fn()} onSlugChange={vi.fn()}
          onVersionChange={vi.fn()} onDescriptionChange={vi.fn()} onSubmit={vi.fn()}
        />
      </I18nProvider>
    );
    expect(modalHtml).toContain('Publish &amp; Version Manager');
    expect(modalHtml).toContain('Save Versions');
    expect(modalHtml).toContain('Published Versions');
  });

  it('keeps plain Blocks out of Script tabs while binding child Script script.Parent to its Part in Runtime', async () => {
    const plainBlock = createStudioObjectInstance('block', 'b_plain', 1);
    expect(plainBlock.luaScript).toBeUndefined();

    const childScript = createStudioObjectInstance('script', 'scr_door', 1, {
      parentId: 'b_plain',
      luaScript: 'script.Parent.CanCollide = false\nscript.Parent.Transparency = 0.75'
    });

    const tabHtml = renderToString(
      <StudioScriptTab
        code=""
        onCodeChange={vi.fn()}
        objects={[plainBlock, childScript]}
        activeScriptTargetId="scr_door"
        onSelectScriptTarget={vi.fn()}
        onRunTest={vi.fn()}
        isTesting={false}
        logs={[]}
        executionTimeMs={null}
        hasError={false}
        errorMessage={null}
        onClear={vi.fn()}
      />
    );
    expect(tabHtml).toContain('Script_1');
    expect(tabHtml).not.toContain('title="Block_1 (Part)"');
    expect(tabHtml).toContain('script.Parent:');

    const world = new RuntimeWorld(new THREE.Scene(), new PhysicsWorld());
    const doorNode = world.spawn(plainBlock);
    const scriptNode = world.spawn(childScript);
    world.relinkParents();

    const state = new GameState();
    const deps: RuntimeApiDeps = {
      world,
      player: {
        id: 'p1', name: 'Tester',
        getPosition: () => ({ x: 0, y: 2, z: 0 }), setPosition: () => {},
        setVelocity: () => {}, applyImpulse: () => {}, respawn: () => {},
        damage: () => {}, heal: () => {}, getHealth: () => 100, setHealth: () => {}, getMaxHealth: () => 100
      },
      audio: { play: () => {}, setListener: () => {}, setMuted: () => {}, isMuted: () => false } as unknown as AudioBus,
      state,
      log: () => {},
      setSpawnPoint: () => {},
      getSpawnPoint: () => ({ x: 0, y: 2, z: 0 }),
      getTime: () => 0
    };
    deps.playerApi = createPlayerApi(deps);

    const ctx = new ScriptContext({ node: scriptNode, code: childScript.luaScript!, deps });
    await ctx.start();
    expect(doorNode.def.canCollide).toBe(false);
    expect(doorNode.def.transparency).toBeCloseTo(0.75, 2);
    ctx.dispose();
    state.dispose();
  });
});
