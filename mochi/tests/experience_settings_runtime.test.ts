import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { DEFAULT_EXPERIENCE_SETTINGS } from '../src/engine/studio/experienceSettings';
import {
  applyExperienceSettingsToRuntime, FallRespawnTracker,
  parseExperienceSettingsFromManifest, resolveExperienceCapabilities
} from '../src/engine/runtime/experienceSettingsRuntime';
import { PlaytestRuntime } from '../src/engine/runtime/playtestRuntime';
import { PlaytestPlayer } from '../src/engine/runtime/playtestPlayer';
import { stepPlaytestPlayerAndCamera } from '../src/engine/runtime/playtestHelpers';
import { GameRuntime } from '../src/engine/runtime/gameRuntime';
import { PhysicsWorld, RigidBody, initWasmPhysics, isWasmPhysicsReady } from '../src/engine/physics';
import { FollowCamera } from '../src/engine/camera/followCamera';
import { attachWorld } from '../src/engine/scene/attachWorld';
import { buildHumanoidAvatar } from '../src/engine/avatar/avatarBuilder';
import { stepPlayerFrame } from '../src/components/player/playerFrameStep';
import { mountPlayableWorldSession } from '../src/components/player/playWorldLoader';
import { gamesApi } from '../src/api/games';
import type { MultiplayerManager } from '../src/engine/multiplayerManager';
import type { RuntimeEngine } from '../src/engine/runtimeEngine';
import {
  assertPlayerUiGating, EMPTY_INPUT, makeFakePlayerHandle, makePlayerRig
} from './experienceSettingsRuntimeHelpers';

describe('ExperienceSettings Runtime & Player Enforcement', () => {
  it('resolveExperienceCapabilities & parseExperienceSettingsFromManifest handle all 15 settings, lock_first_person, chat matrix, and malformed JSON', () => {
    const custom = {
      gravity: 11.5, walkSpeed: 14, sprintMultiplier: 2.0, jumpPower: 16, maxSlopeAngle: 58,
      fallRespawnY: -95, respawnTimeSec: 5, avatarScale: 1.4, allowPlayerCollisions: false,
      allowShiftLock: true, cameraMode: 'lock_first_person' as const, cameraMinZoom: 3, cameraMaxZoom: 30,
      textChatMode: 'both' as const, voiceChatEnabled: true
    };
    expect(parseExperienceSettingsFromManifest(JSON.stringify({ experienceSettings: custom }))).toMatchObject(custom);
    expect(parseExperienceSettingsFromManifest('{bad-json')).toEqual(DEFAULT_EXPERIENCE_SETTINGS);
    expect(parseExperienceSettingsFromManifest(undefined, { experienceSettings: { gravity: 9.8 } }).gravity).toBe(9.8);

    expect(resolveExperienceCapabilities(custom)).toMatchObject({
      ...custom, allowShiftLock: false, classicChatEnabled: true, bubbleChatEnabled: true
    });
    expect(resolveExperienceCapabilities({ textChatMode: 'classic' })).toMatchObject({ classicChatEnabled: true, bubbleChatEnabled: false });
    expect(resolveExperienceCapabilities({ textChatMode: 'bubble' })).toMatchObject({ classicChatEnabled: false, bubbleChatEnabled: true });
    expect(resolveExperienceCapabilities({ textChatMode: 'disabled' })).toMatchObject({ classicChatEnabled: false, bubbleChatEnabled: false });
  });

  it('applyExperienceSettingsToRuntime enforces gravity, walkSpeed, sprintMultiplier, jumpPower, maxSlopeAngle, avatarScale, zoom, and lock_first_person', () => {
    const { physics, body, controller, followCamera, avatarRoot } = makePlayerRig(0.2 * Math.SQRT2 + 0.5);
    physics.addBody(new RigidBody({
      id: 'slope', type: 'static', position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: Math.PI / 4 }, shape: { type: 'box', halfExtents: { x: 3, y: 0.2, z: 3 } }
    }));

    const baseCfg = {
      gravity: 9.8, walkSpeed: 12, sprintMultiplier: 2.0, jumpPower: 15, maxSlopeAngle: 30,
      avatarScale: 1.6, cameraMinZoom: 4, cameraMaxZoom: 25, allowShiftLock: false, cameraMode: 'classic' as const
    };
    followCamera.shoulderOffset = 1.25;
    followCamera.radius = 50;
    applyExperienceSettingsToRuntime({ settings: baseCfg, physics, controller, followCamera, avatarRoot });
    expect(physics.gravity.y).toBeCloseTo(-9.8, 4);
    expect(controller.getJumpVelocity()).toBeCloseTo(15, 4);
    expect(avatarRoot.scale.x).toBeCloseTo(0.75 * 1.6, 4);
    expect(followCamera.minRadius).toBe(4);
    expect(followCamera.maxRadius).toBe(25);
    expect(followCamera.radius).toBe(25);
    expect(followCamera.shoulderOffset).toBe(0);

    // 45-deg slope (normal.y ~ 0.707): maxSlopeAngle=30 rejects grounding, maxSlopeAngle=60 allows grounding
    controller.update({ x: 0, y: 0 }, false, false, 0.016, 0);
    expect(controller.getGrounded()).toBe(false);

    applyExperienceSettingsToRuntime({ settings: { ...baseCfg, maxSlopeAngle: 60, walkSpeed: 6 }, physics, controller, followCamera, avatarRoot });
    controller.update({ x: 0, y: 0 }, false, false, 0.016, 0);
    expect(controller.getGrounded()).toBe(true);
    controller.update({ x: 0, y: 1 }, false, false, 0.2, 0);
    const slowWalkZ = Math.abs(body.velocity.z);

    applyExperienceSettingsToRuntime({ settings: { ...baseCfg, maxSlopeAngle: 60, walkSpeed: 12 }, physics, controller, followCamera, avatarRoot });
    body.setVelocity(0, 0, 0);
    controller.update({ x: 0, y: 0 }, false, false, 0.016, 0);
    controller.update({ x: 0, y: 1 }, true, false, 0.2, 0);
    const walkZ = Math.abs(body.velocity.z);
    expect(walkZ).toBeGreaterThan(slowWalkZ * 1.5);
    expect(body.velocity.y).toBeCloseTo(15, 4);

    body.setVelocity(0, 0, 0);
    controller.update({ x: 0, y: 0 }, false, false, 0.016, 0);
    controller.update({ x: 0, y: 1 }, false, true, 0.2, 0);
    expect(Math.abs(body.velocity.z)).toBeGreaterThan(walkZ * 1.5);

    applyExperienceSettingsToRuntime({ settings: { cameraMode: 'lock_first_person', allowShiftLock: true }, physics, controller, followCamera, avatarRoot });
    expect(followCamera.minRadius).toBe(0.5);
    expect(followCamera.maxRadius).toBe(0.8);
    expect(followCamera.radius).toBe(0.6);
    expect(followCamera.shoulderOffset).toBe(0);
  });

  it('FallRespawnTracker, stepPlayerFrame, and stepPlaytestPlayerAndCamera enforce fall respawn, countdown, reset, velocity zeroing, and orbital follow', () => {
    const immediate = new FallRespawnTracker({ fallRespawnY: -30, respawnTimeSec: 0 });
    const onRespawn = vi.fn();
    expect(immediate.step(0.016, -29, onRespawn)).toBe(false);
    expect(onRespawn).not.toHaveBeenCalled();
    expect(immediate.step(0.016, -31, onRespawn)).toBe(true);
    expect(onRespawn).toHaveBeenCalledTimes(1);

    const delayed = new FallRespawnTracker({ fallRespawnY: -20, respawnTimeSec: 2 });
    const onDelayed = vi.fn();
    const onStart = vi.fn();
    expect(delayed.step(0.1, -25, onDelayed, onStart)).toBe(true);
    expect(onStart).toHaveBeenCalledWith(2);
    expect(delayed.isRespawning()).toBe(true);
    delayed.reset();
    expect(delayed.isRespawning()).toBe(false);
    delayed.step(0.1, -25, onDelayed);
    delayed.step(1.2, -25, onDelayed);
    delayed.step(0.9, -25, onDelayed);
    expect(onDelayed).toHaveBeenCalledTimes(1);

    const rig = makePlayerRig(-50);
    rig.body.setVelocity(4, -12, 3);
    const ctrlUpdateSpy = vi.spyOn(rig.controller, 'update');
    const onFrameFallRespawn = vi.fn();
    stepPlayerFrame({
      state: EMPTY_INPUT, dt: 0.05, worldReady: true, worldUpdate: () => true,
      playerBody: rig.body, controller: rig.controller, followCamera: rig.followCamera,
      avatar: buildHumanoidAvatar(), localPos: new THREE.Vector3(),
      multiplayer: { updateLocalPlayer: vi.fn() } as unknown as MultiplayerManager,
      runtime: null, pausedVelocity: null,
      fallRespawn: new FallRespawnTracker({ fallRespawnY: -20, respawnTimeSec: 3 }), onFallRespawn: onFrameFallRespawn
    });
    expect(rig.body.velocity).toEqual({ x: 0, y: 0, z: 0 });
    expect(ctrlUpdateSpy).not.toHaveBeenCalled();

    const rigImmediate = makePlayerRig(-50);
    const onImmediateFrameRespawn = vi.fn();
    stepPlayerFrame({
      state: EMPTY_INPUT, dt: 0.016, worldReady: true, worldUpdate: () => true,
      playerBody: rigImmediate.body, controller: rigImmediate.controller, followCamera: rigImmediate.followCamera,
      avatar: buildHumanoidAvatar(), localPos: new THREE.Vector3(),
      multiplayer: { updateLocalPlayer: vi.fn() } as unknown as MultiplayerManager,
      runtime: null, pausedVelocity: null,
      fallRespawn: new FallRespawnTracker({ fallRespawnY: -20, respawnTimeSec: 0 }), onFallRespawn: onImmediateFrameRespawn
    });
    expect(onImmediateFrameRespawn).toHaveBeenCalledTimes(1);

    const ptPlayer = new PlaytestPlayer(new PhysicsWorld(), new THREE.Scene(), { x: 0, y: -50, z: 0 });
    ptPlayer.setVelocity(3, -9, 2);
    const ptUpdateSpy = vi.spyOn(ptPlayer, 'update');
    const ptCountdown = vi.fn();
    stepPlaytestPlayerAndCamera({
      dt: 0.05, player: ptPlayer, followCamera: new FollowCamera(), seats: null, features: null,
      fallRespawn: new FallRespawnTracker({ fallRespawnY: -20, respawnTimeSec: 2 }),
      capabilities: resolveExperienceCapabilities({ fallRespawnY: -20, respawnTimeSec: 2 }),
      onRespawn: vi.fn(), onCountdown: ptCountdown
    });
    expect(ptPlayer.getVelocity()).toEqual({ x: 0, y: 0, z: 0 });
    expect(ptUpdateSpy).not.toHaveBeenCalled();
    expect(ptCountdown).toHaveBeenCalledWith(2);

    ptPlayer.setPosition(0, 5, 0);
    const ptCam = new FollowCamera();
    const ptThetaBefore = ptCam.theta;
    vi.spyOn(ptPlayer, 'getMoveAxes').mockReturnValue({ x: 1, y: 0 });
    stepPlaytestPlayerAndCamera({
      dt: 0.1, player: ptPlayer, followCamera: ptCam, seats: null, features: null,
      fallRespawn: new FallRespawnTracker({ fallRespawnY: -20, respawnTimeSec: 2 }),
      capabilities: resolveExperienceCapabilities({ cameraMode: 'orbital', fallRespawnY: -20 }),
      onRespawn: vi.fn(), onCountdown: vi.fn()
    });
    expect(ptCam.theta).toBeLessThan(ptThetaBefore);
    ptPlayer.dispose();
  });

  it('PhysicsWorld.allowPlayerCollisions toggles player-player collisions (TS & WASM broadphase) and attachWorld propagates manifest settings', async () => {
    expect(await initWasmPhysics()).toBe(true);
    expect(isWasmPhysicsReady()).toBe(true);
    for (const useWasm of [false, true]) {
      for (const allow of [true, false]) {
        const w = new PhysicsWorld({ x: 0, y: 0, z: 0 });
        w.useWasmBroadphase = useWasm;
        w.allowPlayerCollisions = allow;
        const a = w.addBody(new RigidBody({ id: 'pa', type: 'dynamic', position: { x: 0, y: 1, z: 0 }, shape: { type: 'sphere', radius: 0.6 }, userData: { isPlayer: true } }));
        const b = w.addBody(new RigidBody({ id: 'pb', type: 'dynamic', position: { x: 0.5, y: 1, z: 0 }, shape: { type: 'sphere', radius: 0.6 }, userData: { isPlayer: true } }));
        w.step(1 / 60);
        const dist = Math.abs(b.position.x - a.position.x);
        if (allow) expect(dist).toBeGreaterThan(0.5);
        else expect(dist).toBeCloseTo(0.5, 5);
      }
    }

    const worldPhysics = new PhysicsWorld();
    const attached = attachWorld(
      new THREE.Scene(),
      JSON.stringify({ objects: [], experienceSettings: { gravity: 6.5, allowPlayerCollisions: false } }),
      worldPhysics
    );
    expect(worldPhysics.gravity.y).toBeCloseTo(-6.5, 4);
    expect(worldPhysics.allowPlayerCollisions).toBe(false);
    expect(attached.experienceSettings.allowPlayerCollisions).toBe(false);
    attached.dispose();
  });

  it('stepPlayerFrame enforces orbital auto-follow and allowShiftLock=false shoulderOffset override', () => {
    const rig = makePlayerRig(2);
    const avatar = buildHumanoidAvatar();
    const initialTheta = rig.followCamera.theta;
    stepPlayerFrame({
      state: EMPTY_INPUT, dt: 0.1, worldReady: true, worldUpdate: () => true,
      playerBody: rig.body, controller: rig.controller, followCamera: rig.followCamera, avatar,
      localPos: new THREE.Vector3(), multiplayer: { updateLocalPlayer: vi.fn() } as unknown as MultiplayerManager,
      runtime: null, pausedVelocity: null, cameraLockMode: 'shift_lock',
      experienceCapabilities: resolveExperienceCapabilities({ cameraMode: 'orbital', allowShiftLock: false })
    });
    expect(rig.followCamera.shoulderOffset).toBe(0);

    stepPlayerFrame({
      state: EMPTY_INPUT, dt: 0.1, worldReady: true, worldUpdate: () => true,
      playerBody: rig.body, controller: rig.controller, followCamera: rig.followCamera, avatar,
      localPos: new THREE.Vector3(), multiplayer: { updateLocalPlayer: vi.fn() } as unknown as MultiplayerManager,
      runtime: null, pausedVelocity: null, cameraLockMode: 'free',
      experienceCapabilities: resolveExperienceCapabilities({ cameraMode: 'orbital', allowShiftLock: true })
    });
    expect(rig.followCamera.theta).toBeLessThan(initialTheta);
  });

  it('mountPlayableWorldSession fires onExperienceSettings before runWorldScript and preserves ready -> onApplySettings -> onReady order', async () => {
    const order: string[] = [];
    const manifestJson = JSON.stringify({
      objects: [{ id: 'b1', name: 'Floor', type: 'block', position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 4, y: 1, z: 4 }, color: '#64748b' }],
      scriptCode: 'print("hello")',
      experienceSettings: { gravity: 9.8, allowShiftLock: false }
    });
    const getSpy = vi.spyOn(gamesApi, 'get').mockResolvedValueOnce({
      game: { id: 'g1', slug: 'g1', title: 'G1', creatorId: 'c1', creatorName: 'C', description: '', thumbnailUrl: null, playCount: 0, currentVersionId: 'v1', createdAt: '', updatedAt: '' },
      versions: [{ id: 'v1', gameId: 'g1', versionNumber: '1.0.0', releaseNotes: '', manifestJson, status: 'published', createdAt: '' }]
    });
    const scene = new THREE.Scene();
    const physics = new PhysicsWorld();
    const runtime = new GameRuntime({ scene, physics, player: makeFakePlayerHandle(), playerBodyId: 'p1', log: () => {} });
    const origRun = runtime.runWorldScript.bind(runtime);
    vi.spyOn(runtime, 'runWorldScript').mockImplementation((code) => { order.push('runWorldScript'); origRun(code); });

    const handle = mountPlayableWorldSession({
      activeGame: { id: 'g1', slug: 'g1', title: 'G1', creatorId: 'c1', creatorName: 'C', description: '', thumbnailUrl: null, playCount: 0, currentVersionId: 'v1', createdAt: '', updatedAt: '' },
      scene,
      engine: { getRenderer: () => null, getPostProcessingPipeline: () => null, getCamera: () => new THREE.PerspectiveCamera() } as unknown as RuntimeEngine,
      runtime, canvas: { clientWidth: 800, clientHeight: 500 } as HTMLCanvasElement,
      followCamera: new FollowCamera(), physics,
      onGameResolved: () => order.push('onGameResolved'),
      onExperienceSettings: () => order.push('onExperienceSettings'),
      onSpawn: () => order.push('onSpawn'),
      onApplySettings: () => order.push('onApplySettings'),
      onReady: () => order.push('onReady')
    });

    await vi.waitFor(() => expect(order).toContain('onReady'));
    expect(order.indexOf('onExperienceSettings')).toBeLessThan(order.indexOf('runWorldScript'));
    expect(order.indexOf('onApplySettings')).toBeLessThan(order.indexOf('onReady'));
    expect(order.filter((x) => x === 'onExperienceSettings').length).toBeGreaterThanOrEqual(2);
    handle.dispose();
    runtime.dispose();
    getSpy.mockRestore();
  });

  it('GameRuntime and PlaytestRuntime expose getExperienceCapabilities and setExperienceCapabilities', () => {
    const gr = new GameRuntime({
      scene: new THREE.Scene(), physics: new PhysicsWorld(), player: makeFakePlayerHandle(),
      playerBodyId: 'p1', experienceSettings: { ...DEFAULT_EXPERIENCE_SETTINGS, gravity: 7.5, textChatMode: 'bubble' }
    });
    expect(gr.getExperienceCapabilities()).toMatchObject({ gravity: 7.5, classicChatEnabled: false, bubbleChatEnabled: true });
    gr.setExperienceCapabilities({ gravity: 22, voiceChatEnabled: true });
    expect(gr.getExperienceCapabilities()).toMatchObject({ gravity: 22, voiceChatEnabled: true });
    gr.dispose();

    const pt = new PlaytestRuntime({
      canvas: {} as HTMLCanvasElement, objects: [],
      experienceSettings: { ...DEFAULT_EXPERIENCE_SETTINGS, allowShiftLock: false, fallRespawnY: -75 }
    });
    expect(pt.getExperienceCapabilities()).toMatchObject({ allowShiftLock: false, fallRespawnY: -75 });
    pt.setExperienceCapabilities({ allowShiftLock: true, cameraMode: 'lock_first_person' });
    expect(pt.getExperienceCapabilities().allowShiftLock).toBe(false);
    pt.dispose();
  });

  it('Player UI components gate Shift-Lock, Classic Chat, and Voice controls cleanly', () => {
    assertPlayerUiGating();
  });
});
