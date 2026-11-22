// M28 verification: Tool/StarterPack/Backpack hotbar + right-arm grip, Seat &
// VehicleSeat driving + Lua signals, FollowCamera Shift-Lock shoulder offset,
// leaderstats Lua folder + Tab Roster SSR, and 3D Spatial Voice gain attenuation.

import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import { PlayerBackpackBar } from '../src/components/player/PlayerBackpackBar';
import { PlayerLeaderboardOverlay } from '../src/components/player/PlayerLeaderboardOverlay';
import { buildObjectPropertyGroups } from '../src/components/studio/shell/StudioObjectProperties';
import { I18nProvider } from '../src/i18n/context';
import { buildHumanoidAvatar } from '../src/engine/avatar/avatarBuilder';
import { TOOL_MOUNT_NAME } from '../src/engine/avatar/avatarToolMount';
import { FollowCamera } from '../src/engine/camera/followCamera';
import { CharacterPhysicsController, PhysicsWorld, RigidBody } from '../src/engine/physics';
import { AudioBus } from '../src/engine/runtime/audioBus';
import { BackpackRuntime } from '../src/engine/runtime/backpackRuntime';
import { GameState } from '../src/engine/runtime/gameState';
import { createPlayerApi, type RuntimeApiDeps } from '../src/engine/runtime/luaNodeApi';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { ScriptContext } from '../src/engine/runtime/scriptContext';
import { SeatRuntime } from '../src/engine/runtime/seatRuntime';
import { handlePlayerTrigger } from '../src/engine/runtime/touchRules';
import type { RuntimePlayerHandle, RuntimeVec3 } from '../src/engine/runtime/types';
import { applySpatialPeerGain, type PeerVoiceLink } from '../src/engine/runtime/voiceAudioGraph';
import { OBJECT_TYPE_DEFAULTS, type StudioObject } from '../src/engine/studio/types';

function makeObj(id: string, type: StudioObject['type'], extra: Partial<StudioObject> = {}): StudioObject {
  const d = OBJECT_TYPE_DEFAULTS[type];
  return {
    id, name: id, type,
    position: { x: 0, y: 1, z: 0 }, rotation: { x: 0, y: 0, z: 0 },
    scale: { ...d.defaultScale }, color: d.defaultColor, anchored: true, canCollide: true,
    ...extra
  };
}

function makeHarness() {
  const scene = new THREE.Scene();
  const physics = new PhysicsWorld();
  const body = new RigidBody({
    id: 'player_1', type: 'dynamic', position: { x: 0, y: 1, z: 0 },
    shape: { type: 'sphere', radius: 0.5 }, material: { friction: 0.3, restitution: 0 }
  });
  physics.addBody(body);
  const controller = new CharacterPhysicsController(body, physics);
  const player: RuntimePlayerHandle = {
    id: 'player_1', name: 'Hero',
    getPosition: () => controller.getPosition(),
    setPosition: (x, y, z) => body.setPosition(x, y, z),
    setVelocity: (x, y, z) => body.setVelocity(x, y, z),
    applyImpulse: () => {},
    respawn: () => {}, damage: () => {}, heal: () => {},
    getHealth: () => 100, setHealth: () => {}, getMaxHealth: () => 100
  };
  const world = new RuntimeWorld(scene, physics);
  const audio = new AudioBus();
  const state = new GameState();
  const backpack = new BackpackRuntime(world);
  const seats = new SeatRuntime(world);
  const logs: string[] = [];
  const deps: RuntimeApiDeps = {
    world, player, audio, state,
    log: (_lvl, msg) => logs.push(msg),
    setSpawnPoint: () => {}, getSpawnPoint: () => ({ x: 0, y: 1, z: 0 }),
    backpack, seats, controller
  };
  deps.playerApi = createPlayerApi(deps);
  return { scene, physics, body, controller, player, world, audio, state, backpack, seats, deps, logs };
}

describe('M28 Gameplay Systems', () => {
  it('grants StarterPack tools, mounts Handle onto rightArm, fires Lua Tool events, and drops/picks up', async () => {
    const { world, deps, backpack, avatar: _a, physics, player, state, audio, seats, controller, logs } = {
      ...makeHarness(), avatar: null
    };
    const avatar = buildHumanoidAvatar({
      headColor: '#fff', torsoColor: '#0284c7', leftArmColor: '#fff',
      rightArmColor: '#fff', leftLegColor: '#111', rightLegColor: '#111'
    });
    backpack.attachAvatar(avatar);

    const sword = world.spawn(makeObj('sword', 'tool', {
      name: 'LaserSword', serviceId: 'starterpack', toolTip: 'Slice',
      luaScript: `
        local tool = script.Parent
        tool.Equipped:Connect(function() print("EQ:" .. tool.ToolTip) end)
        tool.Activated:Connect(function() print("ACT:" .. tool.Name) end)
        tool.Unequipped:Connect(function() print("UNEQ") end)
      `
    }));
    world.spawn(makeObj('handle', 'block', { name: 'Handle', parentId: 'sword', serviceId: 'starterpack' }));
    world.relinkParents();
    backpack.syncFromWorld();

    expect(backpack.getSnapshot()).toHaveLength(1);
    expect(sword.visible).toBe(false);

    const ctx = new ScriptContext({ node: sword, code: sword.def.luaScript!, deps });
    await ctx.start();

    backpack.equipSlot(0);
    expect(avatar.parts.rightArm.getObjectByName(TOOL_MOUNT_NAME)).toBeTruthy();
    expect(backpack.activateEquipped()).toBe(true);
    backpack.dropEquipped({ x: 0, y: 1, z: 0 }, 0);
    expect(avatar.parts.rightArm.getObjectByName(TOOL_MOUNT_NAME)).toBeUndefined();
    expect(sword.def.serviceId).toBe('workspace');
    expect(sword.visible).toBe(true);
    expect(logs).toEqual(['EQ:Slice', 'ACT:LaserSword', 'UNEQ']);

    // Test pickup of another dropped tool via Handle touch trigger
    const blaster = world.spawn(makeObj('blaster', 'tool', { name: 'Blaster', serviceId: 'workspace' }));
    const bHandle = world.spawn(makeObj('b_handle', 'block', { name: 'Handle', parentId: 'blaster', serviceId: 'workspace' }));
    world.relinkParents();
    handlePlayerTrigger(
      { type: 'enter', visitorBodyId: 'player_1', triggerBodyId: bHandle.body!.id },
      'player_1',
      { world, physics, player, playerApi: deps.playerApi, state, audio, backpack, seats, controller }
    );
    expect(backpack.owns('blaster')).toBe(true);
    expect(blaster.visible).toBe(false);
    const barHtml = renderToString(React.createElement(I18nProvider, null, React.createElement(PlayerBackpackBar, { backpack })));
    expect(barHtml).toContain('Blaster');
    ctx.dispose();
    backpack.dispose();
  });

  it('sits on Seat, jumps out with cooldown, and drives a Model containing VehicleSeat', async () => {
    const { world, deps, seats, controller, logs } = makeHarness();
    const avatar = buildHumanoidAvatar({
      headColor: '#fff', torsoColor: '#0284c7', leftArmColor: '#fff',
      rightArmColor: '#fff', leftLegColor: '#111', rightLegColor: '#111'
    });
    const car = world.spawn(makeObj('car', 'model', { serviceId: 'workspace' }));
    const seat = world.spawn(makeObj('driver', 'vehicle_seat', {
      parentId: 'car', serviceId: 'workspace', position: { x: 0, y: 1, z: 0 },
      maxSpeed: 30, torque: 40, turnSpeed: 2,
      luaScript: `
        local s = script.Parent
        s:GetPropertyChangedSignal("Occupant"):Connect(function()
          print(s.Occupant and "SAT" or "LEFT")
        end)
      `
    }));
    const bumper = world.spawn(makeObj('bumper', 'block', {
      parentId: 'car', serviceId: 'workspace', position: { x: 0, y: 1, z: 2 }
    }));
    world.relinkParents();

    const ctx = new ScriptContext({ node: seat, code: seat.def.luaScript!, deps });
    await ctx.start();

    expect(seats.sit(seat, controller)).toBe(true);
    expect(seats.stepSeatedFrame(0.1, { x: -1, y: 1 }, false, controller, avatar)).toBe(true);
    expect(seat.position.z).toBeGreaterThan(0.05);
    expect(bumper.position.z).toBeGreaterThan(2.0);
    expect(seats.getThrottleFloat(seat.id)).toBe(1);
    expect(seats.stepSeatedFrame(0.05, { x: 0, y: 0 }, true, controller, avatar)).toBe(false);
    expect(logs).toEqual(['SAT', 'LEFT']);
    ctx.dispose();
    seats.dispose();
  });

  it('offsets FollowCamera on Shift-Lock, updates Lua leaderstats + Tab Roster, and attenuates spatial voice', async () => {
    const cam = new FollowCamera({ target: { x: 0, y: 1, z: 0 }, radius: 6 });
    cam.shoulderOffset = 1.25;
    cam.teleportToTarget();
    expect(cam.currentPosition.x).toBeCloseTo(-1.25, 4);

    const h = makeHarness();
    const runner = h.world.spawn(makeObj('stat_node', 'block', {
      luaScript: `player.leaderstats.Coins = 75`
    }));
    const ctx = new ScriptContext({ node: runner, code: runner.def.luaScript!, deps: h.deps });
    await ctx.start();
    expect(h.state.getScore('Coins')).toBe(75);
    ctx.dispose();

    const html = renderToString(
      React.createElement(
        I18nProvider,
        null,
        React.createElement(PlayerLeaderboardOverlay, {
          isOpen: true,
          peers: [
            { id: 'player_1', username: 'Hero', joinedAt: 1 },
            { id: 'player_2', username: 'Rival', joinedAt: 2, stats: { Coins: 120 }, voiceActive: true }
          ],
          selfId: 'player_1',
          hudState: h.state,
          mutedPeerIds: new Set<string>(),
          speakingPeerIds: new Set(['player_2']),
          onClose: () => {},
          onToggleMutePeer: () => {},
          onReportPeer: () => {}
        })
      )
    );
    expect(html).toContain('Coins');
    expect(html).toContain('120');
    expect(html).toContain('75');

    const nearGain = { value: 1 };
    const nearPan = { value: 0 };
    const farGain = { value: 1 };
    const mutedGain = { value: 1 };
    const voiceMap = new Map<string, PeerVoiceLink>([
      ['near', { pc: {} as never, remoteStream: null, gainNode: { gain: nearGain } as never, pannerNode: { pan: nearPan } as never, audioEl: null }],
      ['far', { pc: {} as never, remoteStream: null, gainNode: { gain: farGain } as never, pannerNode: { pan: { value: 0 } } as never, audioEl: null }],
      ['muted', { pc: {} as never, remoteStream: null, gainNode: { gain: mutedGain } as never, pannerNode: { pan: { value: 0 } } as never, audioEl: null }]
    ]);
    applySpatialPeerGain(
      voiceMap,
      new Set(['muted']),
      true,
      { x: 0, y: 0, z: 0 },
      0,
      new Map<string, RuntimeVec3>([
        ['near', { x: 6, y: 0, z: 0 }],
        ['far', { x: 80, y: 0, z: 0 }],
        ['muted', { x: 2, y: 0, z: 0 }]
      ])
    );
    expect(nearGain.value).toBeGreaterThan(0.1);
    expect(nearGain.value).toBeLessThan(1);
    expect(nearPan.value).toBeCloseTo(1, 3);
    expect(farGain.value).toBe(0);
    expect(mutedGain.value).toBe(0);

    // Inspector schemas expose Tool and VehicleSeat fields
    const groups = buildObjectPropertyGroups(makeObj('v', 'vehicle_seat'), () => {});
    expect(groups.some((g) => g.title === 'VehicleSeat')).toBe(true);
    const toolGroups = buildObjectPropertyGroups(makeObj('t', 'tool'), () => {});
    expect(toolGroups.some((g) => g.title === 'Tool')).toBe(true);
  });
});
