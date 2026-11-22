// Parity & correctness tests for Rust WASM Kernel R6 (transform-delta quantization
// & filtering, authoritative movement reconciliation), full Character/Humanoid
// Lua parity, and M21-M26 Studio Explorer Service/Context insert menus.

import { beforeAll, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import { PhysicsWorld, getWasmKernel, initWasmPhysics } from '../src/engine/physics';
import { ReplicationChannel, type TransformSample } from '../src/engine/multiplayer/replication';
import {
  reconcileMovementBatch,
  reconcileMovementBatchTypeScript,
  type ReconcileStepInput
} from '../src/engine/multiplayer/wasmReplication';
import { AudioBus } from '../src/engine/runtime/audioBus';
import { GameState } from '../src/engine/runtime/gameState';
import { createPlayerApi, type RuntimeApiDeps } from '../src/engine/runtime/luaNodeApi';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { ScriptContext } from '../src/engine/runtime/scriptContext';
import type { RuntimePlayerHandle, RuntimeVec3 } from '../src/engine/runtime/types';
import { OBJECT_TYPE_DEFAULTS } from '../src/engine/studio/types';
import { StudioExplorerServiceMenu } from '../src/components/studio/shell/StudioExplorerServiceMenu';
import { StudioExplorerContextMenu } from '../src/components/studio/shell/StudioExplorerContextMenu';

class TestPlayer implements RuntimePlayerHandle {
  readonly id = 'p_r6';
  readonly name = 'Hero';
  position: RuntimeVec3 = { x: 2, y: 1, z: -4 };
  velocity: RuntimeVec3 = { x: 0, y: 0, z: 0 };
  health = 100;
  maxHealth = 100;
  jumpVel = 9;
  getPosition(): RuntimeVec3 { return { ...this.position }; }
  setPosition(x: number, y: number, z: number): void { this.position = { x, y, z }; }
  setVelocity(x: number, y: number, z: number): void { this.velocity = { x, y, z }; }
  applyImpulse(): void {}
  respawn(): void { this.health = 100; this.position = { x: 0, y: 2, z: 0 }; }
  damage(amount: number): void { this.health = Math.max(0, this.health - amount); }
  heal(amount: number): void { this.health = Math.min(this.maxHealth, this.health + amount); }
  getHealth(): number { return this.health; }
  setHealth(v: number): void { this.health = Math.max(0, Math.min(this.maxHealth, v)); }
  getMaxHealth(): number { return this.maxHealth; }
  getJumpVelocity(): number { return this.jumpVel; }
  setJumpVelocity(v: number): void { this.jumpVel = v; }
}

describe('Rust WASM Kernel R6, Character/Humanoid Parity & Explorer Menus', () => {
  beforeAll(async () => {
    expect(await initWasmPhysics()).toBe(true);
    expect(getWasmKernel()).not.toBeNull();
  });

  it('R6a: Rust transform-delta quantization & change filter matches TypeScript across 120 samples', () => {
    const chWasm = new ReplicationChannel({ useKernel: true });
    const chTs = new ReplicationChannel({ useKernel: false });

    const initial: TransformSample[] = Array.from({ length: 120 }, (_, i) => ({
      id: `obj_${i}`,
      x: (i % 12) * 1.2345,
      y: 1.004,
      z: Math.floor(i / 12) * -2.6789,
      ry: (i * 0.17) % 6.28
    }));

    const p1Wasm = chWasm.publish(1, initial, 'peer_1')!;
    const p1Ts = chTs.publish(1, initial, 'peer_1')!;
    expect(p1Wasm.entries).toHaveLength(120);
    expect(p1Ts.entries).toHaveLength(120);
    for (let i = 0; i < 120; i++) {
      expect(p1Wasm.entries[i].id).toBe(p1Ts.entries[i].id);
      expect(p1Wasm.entries[i].x).toBeCloseTo(p1Ts.entries[i].x, 4);
      expect(p1Wasm.entries[i].y).toBeCloseTo(p1Ts.entries[i].y, 4);
      expect(p1Wasm.entries[i].z).toBeCloseTo(p1Ts.entries[i].z, 4);
      expect(p1Wasm.entries[i].ry).toBeCloseTo(p1Ts.entries[i].ry, 4);
    }

    // Tick 2: only every 9th object moves above positionEpsilon or rotationEpsilon
    const tick2 = initial.map((s, i) =>
      i % 9 === 0
        ? { ...s, x: s.x + 0.25, ry: s.ry + 0.15 }
        : { ...s, x: s.x + 0.001 } // sub-centimetre noise stays filtered out
    );
    const p2Wasm = chWasm.publish(2, tick2, 'peer_1')!;
    const p2Ts = chTs.publish(2, tick2, 'peer_1')!;
    expect(p2Wasm.entries.map((e) => e.id)).toEqual(p2Ts.entries.map((e) => e.id));
    for (let i = 0; i < p2Wasm.entries.length; i++) {
      expect(p2Wasm.entries[i].x).toBeCloseTo(p2Ts.entries[i].x, 4);
      expect(p2Wasm.entries[i].ry).toBeCloseTo(p2Ts.entries[i].ry, 4);
    }

    // Tick 3: no changes -> returns null
    expect(chWasm.publish(3, tick2, 'peer_1')).toBeNull();
    expect(chTs.publish(3, tick2, 'peer_1')).toBeNull();
  });

  it('R6b: Rust authoritative movement reconciliation batch matches TypeScript across all rejection modes', () => {
    const steps: ReconcileStepInput[] = [
      // 0: valid walk step
      { previous: { x: 0, y: 1, z: 0 }, reported: { x: 0.6, y: 1, z: 0.4 }, elapsedMs: 100 },
      // 1: non-finite cheat
      { previous: { x: 3, y: 1, z: 2 }, reported: { x: Number.NaN, y: 1, z: 2 }, elapsedMs: 100 },
      // 2: blatant teleport (> 25m)
      { previous: { x: 0, y: 1, z: 0 }, reported: { x: 40, y: 1, z: 0 }, elapsedMs: 100 },
      // 3: vertical teleport (> 40m)
      { previous: { x: 0, y: 1, z: 0 }, reported: { x: 0, y: 55, z: 0 }, elapsedMs: 100 },
      // 4: speed hack (10m in 100ms = 100m/s > 18m/s -> clamped along direction)
      { previous: { x: 0, y: 1, z: 0 }, reported: { x: 6, y: 1, z: 8 }, elapsedMs: 100 },
      // 5: out of bounds (clamped to bounds)
      { previous: { x: 99.5, y: 1, z: 0 }, reported: { x: 100.2, y: 1, z: 0 }, elapsedMs: 100 }
    ];
    const limits = {
      maxSpeed: 18,
      maxVerticalStep: 40,
      maxTeleport: 25,
      bounds: { minX: -100, maxX: 100, minY: -20, maxY: 80, minZ: -100, maxZ: 100 }
    };

    const wasmOut = reconcileMovementBatch(steps, limits, true);
    const tsOut = reconcileMovementBatchTypeScript(steps, limits);

    expect(wasmOut).toHaveLength(tsOut.length);
    for (let i = 0; i < steps.length; i++) {
      expect(wasmOut[i].accepted).toBe(tsOut[i].accepted);
      expect(wasmOut[i].reason).toBe(tsOut[i].reason);
      expect(wasmOut[i].x).toBeCloseTo(tsOut[i].x, 4);
      expect(wasmOut[i].y).toBeCloseTo(tsOut[i].y, 4);
      expect(wasmOut[i].z).toBeCloseTo(tsOut[i].z, 4);
    }
  });

  it('Character & Humanoid parity: HumanoidRootPart, PrimaryPart, GetPivot/PivotTo, HealthChanged, MoveToFinished, and State', async () => {
    const scene = new THREE.Scene();
    const physics = new PhysicsWorld();
    const world = new RuntimeWorld(scene, physics);
    const player = new TestPlayer();
    const audio = new AudioBus();
    const state = new GameState();
    const logs: string[] = [];
    let navMoving = false;

    const deps: RuntimeApiDeps = {
      world, player, audio, state,
      log: (_lvl, msg) => logs.push(msg),
      setSpawnPoint: () => {},
      getSpawnPoint: () => ({ x: 0, y: 1, z: 0 }),
      getTime: () => 0,
      navigation: {
        moveTo: () => { navMoving = true; return true; },
        stop: () => { navMoving = false; },
        isMoving: () => navMoving
      }
    };
    deps.playerApi = createPlayerApi(deps);

    const host = world.spawn({
      id: 'h1', name: 'Host', type: 'block',
      position: { x: 0, y: 1, z: 0 }, rotation: { x: 0, y: 0, z: 0 },
      scale: { ...OBJECT_TYPE_DEFAULTS.block.defaultScale }, color: '#ffffff'
    });

    const ctx = new ScriptContext({
      node: host,
      deps,
      code: `
        local char = player.Character
        local hum = char:WaitForChild("Humanoid")
        local hrp = char.HumanoidRootPart
        print("HRP_ISA:" .. tostring(hrp:IsA("BasePart")) .. ":" .. tostring(char.PrimaryPart == hrp))
        print("INIT_CF:" .. tostring(hrp.CFrame.Position.x) .. "," .. tostring(hrp.CFrame.Position.z))

        local hpEvents = {}
        hum.HealthChanged:Connect(function(hp)
          table.insert(hpEvents, tostring(hp))
        end)

        hum.MoveToFinished:Connect(function(ok)
          print("MOVE_FINISHED:" .. tostring(ok))
        end)

        hum:TakeDamage(30)
        hum:Heal(10)
        print("HP_EVENTS:" .. table.concat(hpEvents, ","))

        char:PivotTo(CFrame.new(12, 4, -8))
        print("AFTER_PIVOT:" .. tostring(hrp.Position.x) .. "," .. tostring(char:GetPivot().Position.z))

        hum.JumpHeight = 8
        hum:ChangeState("Jumping")
        print("STATE:" .. hum:GetState() .. ":" .. tostring(hum.JumpHeight))

        hum:MoveTo(Vector3.new(10, 0, 10))
      `
    });

    await ctx.start();
    navMoving = false;
    (deps.playerApi as { pollSignals?: () => void }).pollSignals?.();

    expect(logs).toContain('HRP_ISA:true:true');
    expect(logs).toContain('INIT_CF:2,-4');
    expect(logs).toContain('HP_EVENTS:70,80');
    expect(logs).toContain('AFTER_PIVOT:12,-8');
    expect(logs).toContain('STATE:Jumping:8');
    expect(logs).toContain('MOVE_FINISHED:true');

    ctx.dispose();
    world.clear();
    physics.clear();
    audio.dispose();
    state.dispose();
  });

  it('Studio Explorer Service & Object Context Menus expose M21-M26 insert actions', () => {
    const inserted: Array<[string, string]> = [];
    const rsHtml = renderToString(
      React.createElement(StudioExplorerServiceMenu, {
        serviceId: 'replicatedstorage',
        x: 100, y: 100, isCollapsed: false, childCount: 0,
        onClose: () => {},
        onToggleCollapse: () => {},
        onInsertObject: (t, s) => inserted.push([t, s]),
        onAddRemoteEvent: vi.fn()
      })
    );
    expect(rsHtml).toContain('Insert RemoteEvent');
    expect(rsHtml).toContain('Insert RemoteFunction');
    expect(rsHtml).toContain('Insert BindableEvent');
    expect(rsHtml).toContain('Insert ModuleScript');

    const objHtml = renderToString(
      React.createElement(StudioExplorerContextMenu, {
        object: {
          id: 'b1', name: 'Part', type: 'block',
          position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 1, y: 1, z: 1 }, color: '#ffffff'
        },
        x: 50, y: 50,
        onClose: () => {},
        onRename: () => {},
        onDuplicate: () => {},
        onDelete: () => {},
        onFocus: () => {},
        onInsertChild: () => {}
      })
    );
    expect(objHtml).toContain('Insert ProximityPrompt');
    expect(objHtml).toContain('Insert Highlight');
    expect(objHtml).toContain('Insert BillboardGui');
    expect(objHtml).toContain('Insert SurfaceGui');
  });
});
