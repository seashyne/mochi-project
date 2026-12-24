// M23 verification: ProximityPrompt (range, LoS, instant & hold trigger, Shown/Hidden),
// BillboardGui (3D-to-2D projection, culling, Lua & React child parenting),
// SurfaceGui (6 NormalId faces, CanvasTexture mount & toggle),
// Highlight (fill + inverted-hull outline on Model & Part, DepthMode, Adornee),
// Studio Inspector property groups, and WorldUiOverlay SSR rendering.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import { WorldUiOverlay } from '../src/components/player/WorldUiOverlay';
import { buildObjectPropertyGroups } from '../src/components/studio/shell/StudioObjectProperties';
import { defaultGuiStore, GuiTreeStore } from '../src/engine/gui/guiStore';
import { defaultWorldUiStore, WorldUiStore } from '../src/engine/gui/worldUiStore';
import { PhysicsWorld } from '../src/engine/physics';
import { getFaceTransform } from '../src/engine/rendering/surfaceGuiRenderer';
import { AudioBus } from '../src/engine/runtime/audioBus';
import { GameState } from '../src/engine/runtime/gameState';
import { createPlayerApi, type RuntimeApiDeps } from '../src/engine/runtime/luaNodeApi';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { ScriptContext } from '../src/engine/runtime/scriptContext';
import type { RuntimePlayerHandle, RuntimeVec3 } from '../src/engine/runtime/types';
import { WorldUiRuntime } from '../src/engine/runtime/worldUiRuntime';
import { OBJECT_TYPE_DEFAULTS, type StudioObject } from '../src/engine/studio/types';

class StubPlayer implements RuntimePlayerHandle {
  readonly id = 'player_1';
  readonly name = 'Hero';
  position: RuntimeVec3 = { x: 0, y: 1, z: 6 };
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

function makeCamera(): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(60, 800 / 600, 0.1, 200);
  cam.position.set(0, 2, 10);
  cam.lookAt(0, 1, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  return cam;
}

describe('M23: 3D World UI, Interaction & Visual Effects', () => {
  let scene: THREE.Scene;
  let physics: PhysicsWorld;
  let world: RuntimeWorld;
  let player: StubPlayer;
  let audio: AudioBus;
  let state: GameState;
  let deps: RuntimeApiDeps;
  let worldUi: WorldUiRuntime;
  let logs: string[];

  const step = (cam: THREE.Camera, dt = 0.016) =>
    worldUi.update({ dt, camera: cam, viewportWidth: 800, viewportHeight: 600, playerPosition: player.position, playerApi: deps.playerApi });

  beforeEach(() => {
    defaultGuiStore.reset();
    defaultWorldUiStore.reset();
    scene = new THREE.Scene();
    physics = new PhysicsWorld();
    world = new RuntimeWorld(scene, physics);
    player = new StubPlayer();
    audio = new AudioBus();
    state = new GameState();
    logs = [];
    deps = {
      world, player, audio, state,
      log: (_l, msg) => logs.push(msg),
      setSpawnPoint: () => {},
      getSpawnPoint: () => ({ x: 0, y: 1, z: 0 }),
      getTime: () => 0
    };
    deps.playerApi = createPlayerApi(deps);
    worldUi = new WorldUiRuntime(world, physics, defaultGuiStore, defaultWorldUiStore);
  });

  afterEach(() => {
    worldUi.dispose();
    world.clear();
    physics.clear();
    audio.dispose();
    state.dispose();
    defaultGuiStore.reset();
    defaultWorldUiStore.reset();
  });

  it('evaluates ProximityPrompt range, LoS occlusion, Shown/Hidden, and hold triggers from Lua', async () => {
    const door = world.spawn(makeObj('door', 'block', { position: { x: 0, y: 1, z: 0 } }));
    const wall = world.spawn(makeObj('wall', 'block', { position: { x: 0, y: 1.5, z: 3 }, scale: { x: 6, y: 4, z: 1 }, canQuery: true }));
    const ctx = new ScriptContext({
      node: door, deps,
      code: `
        local p = Instance.new("ProximityPrompt", script.Parent)
        p.ActionText = "Open"
        p.ObjectText = "Vault Door"
        p.MaxActivationDistance = 10
        p.HoldDuration = 0.5
        p.KeyboardKeyCode = Enum.KeyCode.F
        p.RequiresLineOfSight = true
        p.PromptShown:Connect(function() print("SHOWN") end)
        p.PromptHidden:Connect(function() print("HIDDEN") end)
        p.Triggered:Connect(function(plr) print("TRIGGERED:" .. plr.Name) end)
      `
    });
    await ctx.start();
    const cam = makeCamera();

    step(cam);
    expect(defaultWorldUiStore.getPrompts()).toHaveLength(0);

    wall.body!.canQuery = false;
    step(cam);
    const prompts = defaultWorldUiStore.getPrompts();
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toMatchObject({ actionText: 'Open', objectText: 'Vault Door', keyLabel: 'F' });
    expect(logs).toContain('SHOWN');

    defaultWorldUiStore.beginHoldPrompt(prompts[0].id);
    step(cam, 0.25);
    expect(defaultWorldUiStore.getPrompts()[0].holdProgress).toBeCloseTo(0.5, 2);
    expect(logs.some((l) => l.startsWith('TRIGGERED:'))).toBe(false);

    defaultWorldUiStore.endHoldPrompt(prompts[0].id);
    step(cam);
    expect(defaultWorldUiStore.getPrompts()[0].holdProgress).toBe(0);

    defaultWorldUiStore.beginHoldPrompt(prompts[0].id);
    step(cam, 0.55);
    expect(logs).toContain('TRIGGERED:Hero');

    player.setPosition(0, 1, 25);
    step(cam);
    expect(defaultWorldUiStore.getPrompts()).toHaveLength(0);
    expect(logs).toContain('HIDDEN');
    ctx.dispose();
  });

  it('projects BillboardGui and parents Lua & React GUI children without leaking into 2D ScreenGui roots', async () => {
    const npc = world.spawn(makeObj('npc', 'block', { position: { x: 0, y: 1, z: 0 } }));
    const ctx = new ScriptContext({
      node: npc, deps,
      code: `
        local bb = Instance.new("BillboardGui", script.Parent)
        bb.Size = UDim2.fromOffset(180, 48)
        bb.StudsOffset = Vector3.new(0, 2, 0)
        bb.MaxDistance = 30
        local lbl = Instance.new("TextLabel", bb)
        lbl.Name = "Title"
        lbl.Text = "Shopkeeper"
        React.mount(React.createElement("TextLabel", { Name = "Sub", Text = "Open 24/7" }), bb)
        print("FOUND:" .. bb:FindFirstChild("Title").Text)
      `
    });
    await ctx.start();
    expect(logs).toContain('FOUND:Shopkeeper');
    expect(defaultGuiStore.roots()).toHaveLength(0);

    const cam = makeCamera();
    step(cam);
    const billboards = defaultWorldUiStore.getBillboards();
    expect(billboards).toHaveLength(1);
    expect(billboards[0]).toMatchObject({ width: 180, height: 48 });
    expect(defaultGuiStore.childrenOf(billboards[0].guiRootId!).map((n) => n.text)).toContain('Open 24/7');

    cam.position.set(0, 2, -10);
    cam.lookAt(0, 2, -20);
    cam.updateMatrixWorld();
    step(cam);
    expect(defaultWorldUiStore.getBillboards()).toHaveLength(0);
    ctx.dispose();
  });

  it('mounts SurfaceGui on all 6 NormalId faces and updates via Lua', async () => {
    const faces = ['Front', 'Back', 'Left', 'Right', 'Top', 'Bottom'] as const;
    expect(new Set(faces.map((f) => getFaceTransform(f).position.join(','))).size).toBe(6);

    const board = world.spawn(makeObj('board', 'block', { scale: { x: 6, y: 3, z: 0.5 } }));
    const ctx = new ScriptContext({
      node: board, deps,
      code: `
        local sg = Instance.new("SurfaceGui", script.Parent)
        sg.Face = Enum.NormalId.Front
        sg.CanvasSize = Vector2.new(400, 200)
        sg.Text = "Scoreboard"
        local child = Instance.new("TextLabel", sg)
        child.Text = "Wave 1"
      `
    });
    await ctx.start();
    const cam = makeCamera();
    step(cam);

    const sgNode = world.findByType('surface_gui')[0];
    const ctrl = worldUi.getSurfaceController(sgNode.id)!;
    expect(ctrl.getMesh()!.parent).toBe(board.mesh);
    expect(ctrl.getMesh()!.position.z).toBeGreaterThan(0.5);

    sgNode.luaProxy!.Face = 'Back';
    step(cam);
    expect(ctrl.getMesh()!.position.z).toBeLessThan(-0.5);

    sgNode.luaProxy!.Enabled = false;
    step(cam);
    expect(ctrl.getMesh()!.visible).toBe(false);
    ctx.dispose();
  });

  it('applies Highlight fill + inverted-hull outline across Model hierarchies, DepthMode, and Adornee', async () => {
    const model = world.spawn(makeObj('crate_model', 'model'));
    const partA = world.spawn(makeObj('part_a', 'block', { parentId: model.id, position: { x: -1, y: 1, z: 0 } }));
    const partB = world.spawn(makeObj('part_b', 'block', { parentId: model.id, position: { x: 1, y: 1, z: 0 } }));
    const other = world.spawn(makeObj('other_part', 'block', { position: { x: 4, y: 1, z: 0 } }));
    world.relinkParents();

    const ctx = new ScriptContext({
      node: model, deps,
      code: `
        local h = Instance.new("Highlight", script.Parent)
        h.FillColor = Color3.fromRGB(0, 255, 128)
        h.OutlineColor = Color3.fromRGB(255, 255, 255)
        h.DepthMode = Enum.HighlightDepthMode.AlwaysOnTop
      `
    });
    await ctx.start();
    const cam = makeCamera();
    step(cam);

    const hlNode = world.findByType('highlight')[0];
    const ctrl = worldUi.getHighlightController(hlNode.id)!;
    expect(ctrl.getOverlayCount()).toBe(2);
    const outline = partA.mesh.children.find((c) => c.userData?.__mochi_highlight_overlay === 'outline') as THREE.Mesh;
    expect((outline.material as THREE.MeshBasicMaterial).side).toBe(THREE.BackSide);
    expect((outline.material as THREE.MeshBasicMaterial).depthTest).toBe(false);

    hlNode.luaProxy!.DepthMode = 'Occluded';
    step(cam);
    expect((outline.material as THREE.MeshBasicMaterial).depthTest).toBe(true);

    const swapCtx = new ScriptContext({
      node: other, deps,
      code: `world.findPart("crate_model"):FindFirstChildOfClass("Highlight").Adornee = script.Parent`
    });
    await swapCtx.start();
    step(cam);
    expect(ctrl.getOverlayCount()).toBe(1);
    expect(partB.mesh.children.filter((c) => c.userData?.__mochi_highlight_overlay)).toHaveLength(0);
    expect(other.mesh.children.filter((c) => c.userData?.__mochi_highlight_overlay)).toHaveLength(2);

    hlNode.luaProxy!.Enabled = false;
    step(cam);
    expect(ctrl.getOverlayCount()).toBe(0);
    swapCtx.dispose();
    ctx.dispose();
  });

  it('renders projected BillboardGui children, ProximityPrompt cards, and Studio property groups', () => {
    const uiStore = new WorldUiStore();
    const guiStore = new GuiTreeStore();
    const root = guiStore.create('Frame', 'BBRoot');
    const lbl = guiStore.create('TextLabel', 'Badge');
    guiStore.update(lbl.id, { text: 'Boss Arena', visible: true });
    guiStore.setParent(lbl.id, root.id);

    uiStore.setItems([
      { kind: 'billboard_gui', id: 'bb_1', screenX: 400, screenY: 180, width: 200, height: 48, distance: 8, opacity: 1, alwaysOnTop: true, guiRootId: root.id, visible: true },
      { kind: 'proximity_prompt', id: 'pp_1', objectText: 'Treasure Chest', actionText: 'Loot', keyboardKeyCode: 'KeyE', keyLabel: 'E', screenX: 420, screenY: 310, distance: 3, maxDistance: 10, holdDuration: 1, holdProgress: 0.6, visible: true }
    ]);

    const html = renderToString(React.createElement(WorldUiOverlay, { store: uiStore, guiStore }));
    expect(html).toContain('Boss Arena');
    expect(html).toContain('Treasure Chest');
    expect(html).toContain('Loot');
    // Scaled fill, not width-animated: a HUD frame never re-runs layout.
    expect(html).toContain('transform:scaleX(0.6)');
    const ppGroups = buildObjectPropertyGroups(makeObj('pp', 'proximity_prompt'), () => {}).map((g) => g.title);
    const hlGroups = buildObjectPropertyGroups(makeObj('hl', 'highlight'), () => {}).map((g) => g.title);
    expect(ppGroups).toContain('ProximityPrompt');
    expect(hlGroups).toContain('Highlight');
  });
});
