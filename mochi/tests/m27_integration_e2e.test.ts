// M27 Cross-Milestone Integration E2E: exercises M21, M22, M23, M24, M25, and M26
// together in one cohesive interactive game scenario (Enchanted Vault Shop).

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import { GuiTreeOverlay } from '../src/components/player/GuiTreeOverlay';
import { WorldUiOverlay } from '../src/components/player/WorldUiOverlay';
import { RuntimeCameraController } from '../src/engine/camera/cameraController';
import { FollowCamera } from '../src/engine/camera/followCamera';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { defaultGuiStore } from '../src/engine/gui/guiStore';
import { defaultWorldUiStore } from '../src/engine/gui/worldUiStore';
import { PhysicsWorld } from '../src/engine/physics';
import { AudioBus } from '../src/engine/runtime/audioBus';
import { GameState } from '../src/engine/runtime/gameState';
import { createLightingApi } from '../src/engine/runtime/luaLightingApi';
import { createPlayerApi, type RuntimeApiDeps } from '../src/engine/runtime/luaNodeApi';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { ScriptContext } from '../src/engine/runtime/scriptContext';
import type { RuntimeNetworkAdapter, RuntimePlayerHandle, RuntimeVec3 } from '../src/engine/runtime/types';
import { RuntimeUserInputService } from '../src/engine/runtime/userInputService';
import { WorldUiRuntime } from '../src/engine/runtime/worldUiRuntime';
import { OBJECT_TYPE_DEFAULTS, type StudioObject } from '../src/engine/studio/types';
import { HUD_CONTROLLER_SCRIPT, SHOP_LOGIC_MODULE, VAULT_INTERACTION_SCRIPT } from './m27_e2e_scripts';

class StubPlayer implements RuntimePlayerHandle {
  readonly id = 'p_e2e';
  readonly name = 'Adventurer';
  position: RuntimeVec3 = { x: 0, y: 1, z: 5 };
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

function makeObj(id: string, type: StudioObject['type'], extra: Partial<StudioObject> = {}): StudioObject {
  const d = OBJECT_TYPE_DEFAULTS[type];
  return {
    id, name: id, type,
    position: { x: 0, y: 1, z: 0 }, rotation: { x: 0, y: 0, z: 0 },
    scale: { ...d.defaultScale }, color: d.defaultColor, anchored: true, canCollide: true,
    ...extra
  };
}

describe('M27: Cross-Milestone Integration E2E (M21-M26)', () => {
  let scene: THREE.Scene;
  let physics: PhysicsWorld;
  let world: RuntimeWorld;
  let player: StubPlayer;
  let audio: AudioBus;
  let state: GameState;
  let cameraCtrl: RuntimeCameraController;
  let inputService: RuntimeUserInputService;
  let worldUi: WorldUiRuntime;
  let deps: RuntimeApiDeps;
  let logs: Array<{ level: string; message: string }>;
  let contexts: ScriptContext[];
  let now: number;

  beforeEach(() => {
    defaultGuiStore.reset();
    defaultWorldUiStore.reset();
    scene = new THREE.Scene();
    physics = new PhysicsWorld();
    world = new RuntimeWorld(scene, physics);
    player = new StubPlayer();
    audio = new AudioBus();
    state = new GameState();
    cameraCtrl = new RuntimeCameraController();
    inputService = new RuntimeUserInputService(defaultGuiStore);
    worldUi = new WorldUiRuntime(world, physics, defaultGuiStore, defaultWorldUiStore);
    logs = [];
    contexts = [];
    now = 0;

    deps = {
      world, player, audio, state,
      log: (level, message) => logs.push({ level, message }),
      setSpawnPoint: () => {},
      getSpawnPoint: () => ({ x: 0, y: 1, z: 5 }),
      getTime: () => now,
      camera: cameraCtrl,
      inputService,
      lightingApi: createLightingApi({ state: { ...STARTER_ENVIRONMENT } })
    };
    deps.playerApi = createPlayerApi(deps);
  });

  afterEach(() => {
    for (const ctx of contexts) ctx.dispose();
    worldUi.dispose();
    inputService.dispose();
    world.clear();
    physics.clear();
    audio.dispose();
    state.dispose();
    defaultGuiStore.reset();
    defaultWorldUiStore.reset();
  });

  it('runs an end-to-end M21-M26 experience combining Parts, Lighting, World UI, React GUI, Luau Modules, Raycast, Remotes, Camera, and Input', async () => {
    const threeCam = new THREE.PerspectiveCamera(60, 800 / 600, 0.1, 200);
    threeCam.position.set(0, 2, 10);
    threeCam.lookAt(0, 1, 0);
    threeCam.updateProjectionMatrix();
    threeCam.updateMatrixWorld();
    const followCamera = new FollowCamera({ target: player.position });
    cameraCtrl.bind({ getCamera: () => threeCam, getSize: () => ({ width: 800, height: 600 }), followCamera });

    let serverGold = 120;
    const serverEvents: string[] = [];
    const network: RuntimeNetworkAdapter = {
      fireServer: (event, data) => serverEvents.push(`${event}:${String(data)}`),
      onClientEvent: () => () => {},
      invokeServer: async (event, data) => {
        if (event !== 'UnlockVault') throw new Error('unknown');
        const cost = Number((data as { cost?: number })?.cost ?? 0);
        if (serverGold < cost) throw new Error('insufficient gold');
        serverGold -= cost;
        return { unlocked: true, remaining: serverGold };
      }
    };
    deps.network = network;

    // M21 hierarchy, transparency, canQuery, attributes, tags, and zone spawn
    const arena = world.spawn(makeObj('Arena', 'folder'));
    const vaultModel = world.spawn(makeObj('VaultDoor', 'model', {
      parentId: arena.id, attributes: { Price: 50 }, tags: ['Interactive']
    }));
    world.spawn(makeObj('VaultBody', 'block', {
      parentId: vaultModel.id, position: { x: 0, y: 1, z: 0 }, scale: { x: 3, y: 3, z: 1 }
    }));
    world.spawn(makeObj('GlassCover', 'block', {
      parentId: arena.id, position: { x: 0, y: 1.5, z: 2.5 }, scale: { x: 5, y: 4, z: 0.4 },
      transparency: 0.6, canQuery: false
    }));
    world.spawn(makeObj('ShopSpawn', 'spawn', { position: { x: 0, y: 1, z: 5 }, spawnZone: 'shop', neutral: false, canQuery: false }));
    world.relinkParents();

    // M25 ModuleScript & M26 Remotes in ReplicatedStorage
    world.spawn(makeObj('mod_shop', 'module_script', { name: 'ShopLogic', serviceId: 'replicatedstorage', luaScript: SHOP_LOGIC_MODULE }));
    world.spawn(makeObj('rf_unlock', 'remote_function', { name: 'UnlockVault', serviceId: 'replicatedstorage' }));
    world.spawn(makeObj('re_audit', 'remote_event', { name: 'VaultOpened', serviceId: 'replicatedstorage' }));
    world.spawn(makeObj('be_status', 'bindable_event', { name: 'HudUpdated', serviceId: 'replicatedstorage' }));

    const hudHost = world.spawn(makeObj('HudController', 'block', { position: { x: 20, y: 1, z: 0 } }));
    const hudCtx = new ScriptContext({ node: hudHost, deps, code: HUD_CONTROLLER_SCRIPT });
    const vaultCtx = new ScriptContext({ node: vaultModel, deps, code: VAULT_INTERACTION_SCRIPT });
    contexts.push(hudCtx, vaultCtx);

    await hudCtx.start();
    await vaultCtx.start();

    expect(world.resolveSpawnPoint('shop')).toEqual({ x: 0, y: 2.1, z: 5 });
    expect(logs.some((l) => l.message === 'TAGGED:1')).toBe(true);

    const stepUi = (dt = 0.016) =>
      worldUi.update({ dt, camera: threeCam, viewportWidth: 800, viewportHeight: 600, playerPosition: player.position, playerApi: deps.playerApi });
    stepUi();

    const prompts = defaultWorldUiStore.getPrompts();
    expect(prompts).toHaveLength(1);
    const hlNode = world.findByType('highlight')[0];
    expect(worldUi.getHighlightController(hlNode.id)?.getOverlayCount()).toBe(1);

    // TextBox focus gates UserInputService gameProcessed
    const hudRoot = defaultGuiStore.roots()[0];
    const noteBox = defaultGuiStore.childOfClass(hudRoot.id, 'TextBox')!;
    inputService.dispatchKeyDown('KeyE');
    defaultGuiStore.setFocused(noteBox.id);
    inputService.dispatchKeyDown('KeyE');
    defaultGuiStore.setFocused(null);

    // Trigger ProximityPrompt hold -> Raycast + Camera Scriptable + RemoteFunction + Lighting + BindableEvent -> React HUD
    defaultWorldUiStore.beginHoldPrompt(prompts[0].id);
    stepUi(0.3);
    await new Promise((r) => setTimeout(r, 20));
    stepUi();

    expect(followCamera.enabled).toBe(false);
    expect(deps.lightingApi!.Brightness).toBe(3.2);
    expect(deps.lightingApi!.BloomIntensity).toBe(0.9);
    expect(worldUi.getHighlightController(hlNode.id)?.getOverlayCount()).toBe(0);
    expect(serverEvents).toEqual(['VaultOpened:40']);

    now = 0.25;
    vaultCtx.advance();
    expect(followCamera.enabled).toBe(true);

    const guiHtml = renderToString(React.createElement(GuiTreeOverlay, { store: defaultGuiStore }));
    const worldHtml = renderToString(React.createElement(WorldUiOverlay, { store: defaultWorldUiStore, guiStore: defaultGuiStore }));
    expect(guiHtml).toContain('Vault OPEN (Gold: 80)');
    expect(guiHtml).toContain('data-gui="CanvasGroup"');
    expect(guiHtml).toContain('data-gui="TextBox"');
    expect(worldHtml).toContain('Unlocked');

    const msgs = logs.map((l) => l.message);
    expect(msgs).toContain('RAY:VaultBody');
    expect(msgs).toContain('KEY_E:false');
    expect(msgs).toContain('KEY_E:true');
    expect(logs.filter((l) => l.level === 'error')).toEqual([]);
  });
});
