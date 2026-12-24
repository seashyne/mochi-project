// Tests for M45 Server-Authoritative 3D OBB Physics (anti-noclip, anti-fly),
// dynamic world_op collider sync, Server Lua Workspace:Raycast/GetPartsInRadius,
// and Hybrid Edge DO <-> Regional 60 Hz Rust Dedicated Server transport routing.

import { describe, expect, it } from 'vitest';
import {
  extractCollidersFromManifest,
  RoomWorldPhysics
} from '../src/do/roomWorldPhysics';
import { applyWorldPhysicsCheck, validateMovement } from '../src/do/roomMovement';
import { handleRoomMessage, type RoomMessageContext, type RoomSession } from '../src/do/roomMessages';
import { createRoomGuards } from '../src/do/roomGuards';
import { RoomRateLimiter } from '../src/services/roomRateLimiter';
import { ServerLuaRuntime } from '../src/services/serverLua';
import { createRoomPlatformHost } from '../src/do/roomPlatformBridge';
import { resolveRoomTransport } from '../src/services/roomRouting';
import type { MochiEnv } from '../src/types/env';
import type { PlayerPresence, RoomEvent } from '../src/types/api';

function makeWallManifest(): string {
  return JSON.stringify({
    objects: [
      { id: 'floor', name: 'BaseFloor', type: 'platform', position: { x: 0, y: -0.5, z: 0 }, scale: { x: 40, y: 1, z: 40 }, canCollide: true },
      { id: 'wall_a', name: 'SolidWall', type: 'block', position: { x: 5, y: 2, z: 0 }, scale: { x: 1, y: 5, z: 10 }, canCollide: true },
      { id: 'wall_rot', name: 'DiagonalWall', type: 'block', position: { x: -6, y: 2, z: 0 }, scale: { x: 1, y: 5, z: 10 }, rotation: { x: 0, y: Math.PI / 4, z: 0 }, canCollide: true },
      { id: 'coin_1', name: 'Coin', type: 'coin', position: { x: 2, y: 1, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      { id: 'ghost_wall', name: 'Ghost', type: 'block', position: { x: 3, y: 2, z: 0 }, scale: { x: 1, y: 5, z: 5 }, canCollide: false }
    ]
  });
}

describe('Server-Authoritative 3D OBB Physics & Anti-Cheat', () => {
  it('extracts only solid collidable objects and blocks noclip through axis-aligned & rotated walls', () => {
    const colliders = extractCollidersFromManifest(makeWallManifest());
    expect(colliders.map((c) => c.id)).toEqual(['floor', 'wall_a', 'wall_rot']);

    const world = new RoomWorldPhysics();
    world.load(colliders);

    // Axis-aligned wall at x = 5 (width 1 -> [4.5, 5.5])
    const hitA = world.sweepPlayerMove({ x: 3, y: 1, z: 0 }, { x: 7, y: 1, z: 0 });
    expect(hitA.blocked).toBe(true);
    expect(hitA.hitObjectId).toBe('wall_a');
    expect(hitA.x).toBeLessThan(4.5);

    // Rotated 45-degree OBB wall centered at x = -6
    const hitRot = world.sweepPlayerMove({ x: -3, y: 1, z: 0 }, { x: -9, y: 1, z: 0 });
    expect(hitRot.blocked).toBe(true);
    expect(hitRot.hitObjectId).toBe('wall_rot');
    expect(hitRot.x).toBeGreaterThan(-6.0);

    // Clear walking along open ground is allowed
    const clear = world.sweepPlayerMove({ x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: 4 });
    expect(clear.blocked).toBe(false);
    expect(clear.z).toBeCloseTo(4, 3);
  });

  it('detects sustained fly-hacking above unsupported air while allowing normal ground movement', () => {
    const world = new RoomWorldPhysics();
    world.load(extractCollidersFromManifest(makeWallManifest()));

    const airState = { airborneMs: 0, lastGroundedY: 1 };
    let y = 1;
    let flyDetected = false;
    // Simulate a cheater hovering/climbing high above the floor over 3.2 seconds
    for (let step = 0; step < 16; step++) {
      const nextY = y + 0.8;
      const base = validateMovement({ x: 0, y, z: 0 }, { x: 0, y: nextY, z: 0 }, 250);
      const checked = applyWorldPhysicsCheck(world, { x: 0, y, z: 0 }, base, 250, airState);
      if (!checked.accepted && checked.reason === 'fly') {
        flyDetected = true;
        expect(checked.y).toBeLessThanOrEqual(airState.lastGroundedY + 5.0);
        break;
      }
      y = checked.y;
    }
    expect(flyDetected).toBe(true);
  });

  it('syncs live world_op spawned walls into authoritative collision & records noclip corrections', () => {
    const world = new RoomWorldPhysics();
    const guards = createRoomGuards();
    const players = new Map<string, PlayerPresence>([
      ['p1', { id: 'p1', username: 'Alice', x: 0, y: 1, z: 0, rotation: 0, joinedAt: 1 }]
    ]);
    const sentToClient: RoomEvent[] = [];
    const fakeWs = {} as WebSocket;
    const session: RoomSession = { playerId: 'p1', username: 'Alice', binary: false, ws: fakeWs };
    const ctx: RoomMessageContext = {
      players,
      rateLimiter: new RoomRateLimiter(),
      luaRuntime: new ServerLuaRuntime(),
      ownership: guards.ownership,
      objects: guards.objects,
      spawnBudget: guards.spawnBudget,
      scoreGuard: guards.scoreGuard,
      interest: guards.interest,
      movementAudit: guards.movementAudit,
      worldPhysics: world,
      sendToPlayer: () => {},
      nextTick: () => 1,
      broadcast: () => {},
      broadcastFrom: () => {},
      broadcastPlayerState: () => {},
      sendTo: (_ws, ev) => sentToClient.push(ev),
      close: () => {}
    };

    // Spawn a solid barrier dynamically at x = 3
    handleRoomMessage(ctx, session, {
      type: 'world_op',
      senderId: 'p1',
      timestamp: Date.now(),
      data: {
        kind: 'spawn',
        object: { id: 'dyn_wall', name: 'Barrier', type: 'block', position: { x: 3, y: 1.5, z: 0 }, scale: { x: 1, y: 4, z: 6 } }
      }
    });
    expect(world.size).toBe(1);

    // Attempt to noclip through the newly spawned wall
    session.lastMoveAt = Date.now() - 500;
    handleRoomMessage(ctx, session, {
      type: 'player_state',
      senderId: 'p1',
      timestamp: Date.now(),
      data: { x: 6, y: 1, z: 0 }
    });

    expect(players.get('p1')!.x).toBeLessThan(2.6);
    expect(sentToClient.length).toBe(1);
    expect((sentToClient[0].data as { corrected?: string }).corrected).toBe('noclip');
    expect(guards.movementAudit.summary().totalViolations).toBe(1);

    // Destroy the dynamic wall and confirm the collider is removed
    handleRoomMessage(ctx, session, {
      type: 'world_op',
      senderId: 'p1',
      timestamp: Date.now(),
      data: { kind: 'destroy', id: 'dyn_wall' }
    });
    expect(world.size).toBe(0);
  });

  it('exposes authoritative Workspace:Raycast and Workspace:GetPartsInRadius to Server Lua', async () => {
    const world = new RoomWorldPhysics();
    world.load(extractCollidersFromManifest(makeWallManifest()));

    const replicated = new Map<string, unknown>();
    const runtime = new ServerLuaRuntime({
      onStateReplicate: (k, v) => replicated.set(k, v),
      platform: createRoomPlatformHost(() => null, () => {}, world)
    });

    const res = await runtime.loadScript(`
      local ws = game:GetService("Workspace")
      state.set("colliders", ws:GetColliderCount())
      local hit = ws:Raycast({ x = 0, y = 2, z = 0 }, { x = 1, y = 0, z = 0 }, 50)
      if hit then
        state.set("hitId", hit.Instance.id)
        state.set("hitDist", math.floor(hit.Distance * 100) / 100)
        state.set("hitNormalX", hit.Normal.x)
      end
      local filtered = ws:Raycast({ x = 0, y = 2, z = 0 }, { x = 1, y = 0, z = 0 }, {
        MaxDistance = 50,
        FilterDescendantsInstances = { "wall_a" }
      })
      state.set("filteredHit", filtered ~= nil)
      local nearby = Workspace:GetPartsInRadius({ x = 5, y = 2, z = 0 }, 2)
      state.set("nearbyCount", #nearby)
    `);

    expect(res.success).toBe(true);
    expect(replicated.get('colliders')).toBe(3);
    expect(replicated.get('hitId')).toBe('wall_a');
    expect(replicated.get('hitDist')).toBeCloseTo(4.5, 1);
    expect(replicated.get('hitNormalX')).toBe(-1);
    expect(replicated.get('filteredHit')).toBe(false);
    expect(Number(replicated.get('nearbyCount'))).toBeGreaterThanOrEqual(1);
  });

  it('routes normal rooms to Cloudflare Edge DO and heavy/dedicated rooms to regional 60 Hz Rust servers', () => {
    const baseEnv = {} as MochiEnv;
    const edgePlan = resolveRoomTransport(baseEnv, { roomId: 'obby#0', shard: 0, capacity: 20 });
    expect(edgePlan.transport).toBe('edge-do');
    expect(edgePlan.tickRate).toBe(20);
    expect(edgePlan.authority).toBe('3d-obb-collision');

    const hybridEnv = {
      DEDICATED_SERVER_REGIONS: JSON.stringify({
        sg: 'https://sg-game.tonnam.online',
        jp: 'https://jp-game.tonnam.online'
      })
    } as MochiEnv;

    const heavyPlan = resolveRoomTransport(hybridEnv, {
      roomId: 'arena#0',
      shard: 0,
      capacity: 64,
      regionHint: 'jp'
    });
    expect(heavyPlan.transport).toBe('dedicated-rust');
    expect(heavyPlan.protocol).toBe('webtransport+ws');
    expect(heavyPlan.tickRate).toBe(60);
    expect(heavyPlan.authority).toBe('rust-kernel-60hz');
    expect(heavyPlan.region).toBe('jp');
    expect(heavyPlan.endpoint).toBe('https://jp-game.tonnam.online/rooms/arena%230?shard=0');
  });
});
