// M26 verification: multi-coroutine scheduler (task.spawn/task.delay/task.wait),
// RemoteEvent, yielding RemoteFunction:InvokeServer, cross-VM BindableEvent,
// Workspace.CurrentCamera (Custom/Scriptable gating FollowCamera, CFrame, FOV,
// ScreenPointToRay), and UserInputService (keyboard, mouse, wheel, TouchPinch, gameProcessed).

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import { RuntimeCameraController } from '../src/engine/camera/cameraController';
import { FollowCamera } from '../src/engine/camera/followCamera';
import { defaultGuiStore } from '../src/engine/gui/guiStore';
import { PhysicsWorld } from '../src/engine/physics';
import { AudioBus } from '../src/engine/runtime/audioBus';
import { GameState } from '../src/engine/runtime/gameState';
import { createPlayerApi, type RuntimeApiDeps } from '../src/engine/runtime/luaNodeApi';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { ScriptContext } from '../src/engine/runtime/scriptContext';
import type { RuntimeNetworkAdapter, RuntimePlayerHandle, RuntimeVec3 } from '../src/engine/runtime/types';
import { RuntimeUserInputService } from '../src/engine/runtime/userInputService';
import { OBJECT_TYPE_DEFAULTS, type StudioObject } from '../src/engine/studio/types';

class StubPlayer implements RuntimePlayerHandle {
  readonly id = 'p1';
  readonly name = 'Hero';
  position: RuntimeVec3 = { x: 0, y: 1, z: 0 };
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
    position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 },
    scale: { ...d.defaultScale }, color: d.defaultColor, anchored: true,
    ...extra
  };
}

describe('M26: Remote Communication, Camera & Input', () => {
  let world: RuntimeWorld;
  let state: GameState;
  let audio: AudioBus;
  let cameraCtrl: RuntimeCameraController;
  let inputService: RuntimeUserInputService;
  let deps: RuntimeApiDeps;
  let logs: Array<{ level: string; message: string }>;
  let contexts: ScriptContext[];
  let now: number;

  async function runLua(code: string) {
    const node = world.spawn(makeObj(`host_${contexts.length}`, 'block'));
    const ctx = new ScriptContext({ node, code, deps });
    contexts.push(ctx);
    await ctx.start();
    return ctx;
  }

  beforeEach(() => {
    defaultGuiStore.reset();
    world = new RuntimeWorld(new THREE.Scene(), new PhysicsWorld());
    state = new GameState();
    audio = new AudioBus();
    cameraCtrl = new RuntimeCameraController();
    inputService = new RuntimeUserInputService(defaultGuiStore);
    logs = [];
    contexts = [];
    now = 0;
    deps = {
      world, player: new StubPlayer(), audio, state,
      log: (level, message) => logs.push({ level, message }),
      setSpawnPoint: () => {},
      getSpawnPoint: () => ({ x: 0, y: 1, z: 0 }),
      getTime: () => now,
      camera: cameraCtrl,
      inputService
    };
    deps.playerApi = createPlayerApi(deps);
  });

  afterEach(() => {
    for (const ctx of contexts) ctx.dispose();
    inputService.dispose();
    world.clear();
    audio.dispose();
    state.dispose();
    defaultGuiStore.reset();
  });

  it('schedules concurrent task.spawn, task.delay, and task.wait coroutines', async () => {
    const ctx = await runLua(`
      task.spawn(function()
        print("A1")
        task.wait(0.3)
        print("A2")
      end)
      task.delay(0.2, function()
        print("D1")
        task.wait(0.2)
        print("D2")
      end)
      print("M1")
      task.wait(0.1)
      print("M2")
    `);

    expect(logs.map((l) => l.message)).toEqual(['A1', 'M1']);
    expect(ctx.isWaiting).toBe(true);

    now = 0.12; ctx.advance();
    expect(logs.map((l) => l.message)).toEqual(['A1', 'M1', 'M2']);

    now = 0.22; ctx.advance();
    expect(logs.map((l) => l.message)).toEqual(['A1', 'M1', 'M2', 'D1']);

    now = 0.32; ctx.advance();
    expect(logs.map((l) => l.message)).toEqual(['A1', 'M1', 'M2', 'D1', 'A2']);

    now = 0.45; ctx.advance();
    expect(logs.map((l) => l.message)).toEqual(['A1', 'M1', 'M2', 'D1', 'A2', 'D2']);
    expect(ctx.isWaiting).toBe(false);
  });

  it('bridges RemoteEvent, yielding RemoteFunction:InvokeServer, and cross-VM BindableEvent', async () => {
    const sentToServer: Array<{ event: string; data: unknown }> = [];
    const clientListeners = new Map<string, Set<(data: unknown) => void>>();
    let pendingResolve: ((v: unknown) => void) | null = null;

    const network: RuntimeNetworkAdapter = {
      fireServer: (event, data) => sentToServer.push({ event, data }),
      onClientEvent: (event, handler) => {
        const set = clientListeners.get(event) ?? new Set();
        set.add(handler);
        clientListeners.set(event, set);
        return () => { set.delete(handler); };
      },
      invokeServer: (event, data) => {
        if (event === 'FailFn') return Promise.reject(new Error('denied'));
        sentToServer.push({ event, data });
        return new Promise((resolve) => { pendingResolve = resolve; });
      }
    };
    deps.network = network;

    world.spawn(makeObj('re_chat', 'remote_event', { name: 'ChatMsg', serviceId: 'replicatedstorage' }));
    world.spawn(makeObj('rf_buy', 'remote_function', { name: 'BuyItem', serviceId: 'replicatedstorage' }));
    world.spawn(makeObj('rf_fail', 'remote_function', { name: 'FailFn', serviceId: 'replicatedstorage' }));
    world.spawn(makeObj('be_score', 'bindable_event', { name: 'ScoreChanged', serviceId: 'replicatedstorage' }));

    await runLua(`
      local RS = game:GetService("ReplicatedStorage")
      RS:WaitForChild("ScoreChanged").Event:Connect(function(delta)
        print("BINDABLE:" .. tostring(delta))
      end)
    `);

    await runLua(`
      local RS = game:GetService("ReplicatedStorage")
      local re = RS:WaitForChild("ChatMsg")
      re.OnClientEvent:Connect(function(msg) print("CLIENT:" .. tostring(msg)) end)
      re:FireServer("hello-server")
      RS:WaitForChild("ScoreChanged"):Fire(42)

      local okFail, errFail = pcall(function() return RS:WaitForChild("FailFn"):InvokeServer() end)
      print("FAIL:" .. tostring(okFail) .. ":" .. tostring(errFail))

      local reply = RS:WaitForChild("BuyItem"):InvokeServer({ item = "sword", qty = 2 })
      print("BUY:" .. tostring(reply.ok) .. ":" .. tostring(reply.gold))
    `);

    // Allow microtask for FailFn rejection and resolve BuyItem asynchronously
    await new Promise((r) => setTimeout(r, 15));
    expect(pendingResolve).not.toBeNull();
    pendingResolve!({ ok: true, gold: 150 });
    await new Promise((r) => setTimeout(r, 15));

    // Deliver server -> client RemoteEvent
    clientListeners.get('ChatMsg')?.forEach((fn) => fn('welcome'));

    expect(sentToServer).toEqual([
      { event: 'ChatMsg', data: 'hello-server' },
      { event: 'BuyItem', data: { item: 'sword', qty: 2 } }
    ]);
    const msgs = logs.map((l) => l.message);
    expect(msgs).toContain('BINDABLE:42');
    expect(msgs).toContain('CLIENT:welcome');
    expect(msgs.some((m) => m.startsWith('FAIL:false:') && m.includes('denied'))).toBe(true);
    expect(msgs).toContain('BUY:true:150');
  });

  it('controls Workspace.CurrentCamera, gates FollowCamera when Scriptable, and computes ScreenPointToRay', async () => {
    const threeCam = new THREE.PerspectiveCamera(60, 800 / 600, 0.1, 500);
    const follow = new FollowCamera({ target: { x: 0, y: 1, z: 0 } });
    cameraCtrl.bind({
      getCamera: () => threeCam,
      getSize: () => ({ width: 800, height: 600 }),
      followCamera: follow
    });

    await runLua(`
      local cam = workspace.CurrentCamera
      cam.CameraType = Enum.CameraType.Scriptable
      cam.FieldOfView = 75
      cam.CFrame = CFrame.new(10, 5, 20)
      local vp = cam.ViewportSize
      local ray = cam:ScreenPointToRay(vp.x / 2, vp.y / 2)
      print(string.format("CAM:%.0f,%.0f|%.0f|%.1f,%.1f,%.1f|%.2f",
        vp.x, vp.y, cam.FieldOfView, cam.CFrame.x, cam.CFrame.y, cam.CFrame.z, ray.Direction.z))
    `);

    expect(follow.enabled).toBe(false);
    expect(threeCam.fov).toBe(75);
    expect(threeCam.position.x).toBeCloseTo(10, 2);

    // FollowCamera.update must NOT overwrite scriptable camera position
    follow.update(threeCam, 0.016);
    expect(threeCam.position.x).toBeCloseTo(10, 2);
    expect(logs.map((l) => l.message)).toContain('CAM:800,600|75|10.0,5.0,20.0|-1.00');

    // Switching back to Custom re-enables FollowCamera
    cameraCtrl.setCameraType('Custom');
    expect(follow.enabled).toBe(true);
  });

  it('dispatches UserInputService keyboard, mouse, wheel, TouchPinch, and TextBox gameProcessed gating', async () => {
    await runLua(`
      local UIS = game:GetService("UserInputService")
      UIS.InputBegan:Connect(function(inp, gp)
        print("BEGAN:" .. inp.UserInputType .. ":" .. inp.KeyCode .. ":" .. tostring(gp) .. ":" .. tostring(UIS:IsKeyDown(Enum.KeyCode.E)))
      end)
      UIS.InputChanged:Connect(function(inp, gp)
        if inp.UserInputType == Enum.UserInputType.MouseWheel then
          print("WHEEL:" .. tostring(inp.Position.z) .. ":" .. tostring(gp))
        end
      end)
      UIS.InputEnded:Connect(function(inp)
        print("ENDED:" .. inp.KeyCode .. ":" .. tostring(UIS:IsKeyDown(Enum.KeyCode.E)))
      end)
      UIS.TouchPinch:Connect(function(_pts, scale, _vel, state)
        print("PINCH:" .. tostring(scale) .. ":" .. state)
      end)
    `);

    inputService.dispatchKeyDown('KeyE');
    inputService.dispatchMouseMove(120, 240, 5, -3);
    expect(inputService.getMouseLocation()).toEqual({ x: 120, y: 240 });
    inputService.dispatchMouseWheel(-120, 120, 240);
    inputService.dispatchKeyUp('KeyE');
    inputService.dispatchTouchPinch([{ x: 10, y: 10 }, { x: 50, y: 10 }], 1.5, 0.4, 'Change');

    // Focus a TextBox -> gameProcessed must become true
    const tb = defaultGuiStore.create('TextBox', 'Chat');
    defaultGuiStore.setFocused(tb.id);
    inputService.dispatchKeyDown('KeyE');
    defaultGuiStore.setFocused(null);

    const msgs = logs.map((l) => l.message);
    expect(msgs).toContain('BEGAN:Keyboard:KeyE:false:true');
    expect(msgs).toContain('WHEEL:1:false');
    expect(msgs).toContain('ENDED:KeyE:false');
    expect(msgs).toContain('PINCH:1.5:Change');
    expect(msgs).toContain('BEGAN:Keyboard:KeyE:true:true');
  });
});
