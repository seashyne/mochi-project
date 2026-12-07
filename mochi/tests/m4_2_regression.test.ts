// M4-2 R4 regression tests for Client & Player Runtime fixes (Fixes 3, 4, 5, 6, 7).

import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { StudioDraftsApi } from '../src/api/studioDrafts';
import type { ApiClient } from '../src/api/client';
import { gamesApi } from '../src/api/games';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import {
  DEFAULT_EXPERIENCE_SETTINGS,
  normalizeExperienceSettings
} from '../src/engine/studio/experienceSettings';
import { buildSnapshotRecord } from '../src/engine/studio/projectFileStoreHelpers';
import { GameRuntime } from '../src/engine/runtime/gameRuntime';
import { resolveExperienceCapabilities } from '../src/engine/runtime/experienceSettingsRuntime';
import { PhysicsWorld } from '../src/engine/physics';
import { FollowCamera } from '../src/engine/camera/followCamera';
import { buildHumanoidAvatar } from '../src/engine/avatar/avatarBuilder';
import { stepPlayerFrame } from '../src/components/player/playerFrameStep';
import { mountPlayableWorldSession } from '../src/components/player/playWorldLoader';
import * as attachWorldMod from '../src/engine/scene/attachWorld';
import type { MultiplayerManager } from '../src/engine/multiplayerManager';
import type { RuntimeEngine } from '../src/engine/runtimeEngine';
import {
  EMPTY_INPUT, makeFakePlayerHandle, makePlayerRig
} from './experienceSettingsRuntimeHelpers';

describe('M4-2 R4 Client & Runtime Regression Suite', () => {
  it('Fix 3: buildSnapshotRecord handles non-string publish metadata and whitespace gameVersion safely', () => {
    const { fullArchive } = buildSnapshotRecord(
      null,
      'Snap',
      {
        title: 'Legacy World',
        objects: [],
        scriptCode: '',
        environment: STARTER_ENVIRONMENT,
        versionNumber: '0.8.0',
        gameVersion: '   ',
        publishVersion: 123 as unknown as string,
        publishedVersionId: { obj: 1 } as unknown as string,
        gameId: 456 as unknown as string
      },
      1
    );
    expect(fullArchive.gameVersion).toBe('0.8.0');
    expect(fullArchive.versionNumber).toBe('0.8.0');
    expect(fullArchive.publishVersion).toBeNull();
    expect(fullArchive.publishedVersionId).toBeNull();
    expect(fullArchive.gameId).toBeNull();
  });

  it('Fix 4: normalizeExperienceSettings falls back to defaults on null, booleans, empty strings, and objects', () => {
    const out = normalizeExperienceSettings({
      gravity: null as unknown as number,
      maxPlayers: undefined,
      walkSpeed: '' as unknown as number,
      jumpPower: '   ' as unknown as number,
      fallRespawnY: false as unknown as number,
      respawnTimeSec: [] as unknown as number,
      paidAccessPrice: {} as unknown as number
    });
    expect(out.gravity).toBe(DEFAULT_EXPERIENCE_SETTINGS.gravity);
    expect(out.maxPlayers).toBe(DEFAULT_EXPERIENCE_SETTINGS.maxPlayers);
    expect(out.walkSpeed).toBe(DEFAULT_EXPERIENCE_SETTINGS.walkSpeed);
    expect(out.jumpPower).toBe(DEFAULT_EXPERIENCE_SETTINGS.jumpPower);
    expect(out.fallRespawnY).toBe(DEFAULT_EXPERIENCE_SETTINGS.fallRespawnY);
    expect(out.respawnTimeSec).toBe(DEFAULT_EXPERIENCE_SETTINGS.respawnTimeSec);
    expect(out.paidAccessPrice).toBe(DEFAULT_EXPERIENCE_SETTINGS.paidAccessPrice);
    expect(normalizeExperienceSettings({ respawnTimeSec: 0 }).respawnTimeSec).toBe(0);
  });

  it('Fix 5: StudioDraftsApi.save aligns omitted manifest version and gameVersion to 1.0.0 without forcing top-level fields', async () => {
    let sentBody: Record<string, unknown> = {};
    const api = new StudioDraftsApi({
      post: vi.fn(async (_u: string, body: Record<string, unknown>) => {
        sentBody = body;
        return { draft: { id: 'd1', ...body } };
      })
    } as unknown as ApiClient);

    await api.save({ title: 'Untitled', objects: [], scriptCode: '' });
    const manifest = JSON.parse(String(sentBody.manifestJson));
    expect(manifest.version).toBe('1.0.0');
    expect(manifest.gameVersion).toBe('1.0.0');
    expect(sentBody.versionNumber).toBeUndefined();
    expect(sentBody.gameVersion).toBeUndefined();
  });

  it('Fix 6: stepPlayerFrame preserves orbital auto-follow and user follow mode when allowShiftLock is false', () => {
    const rigOrbital = makePlayerRig(2);
    const avatar = buildHumanoidAvatar();
    const theta0 = rigOrbital.followCamera.theta;
    stepPlayerFrame({
      state: EMPTY_INPUT, dt: 0.2, worldReady: true, worldUpdate: () => true,
      playerBody: rigOrbital.body, controller: rigOrbital.controller, followCamera: rigOrbital.followCamera, avatar,
      localPos: new THREE.Vector3(), multiplayer: { updateLocalPlayer: vi.fn() } as unknown as MultiplayerManager,
      runtime: null, pausedVelocity: null, cameraLockMode: 'shift_lock',
      experienceCapabilities: resolveExperienceCapabilities({ cameraMode: 'orbital', allowShiftLock: false })
    });
    expect(rigOrbital.followCamera.shoulderOffset).toBe(0);
    expect(rigOrbital.followCamera.theta).toBeLessThan(theta0);

    const rigFollow = makePlayerRig(2);
    const theta1 = rigFollow.followCamera.theta;
    stepPlayerFrame({
      state: EMPTY_INPUT, dt: 0.2, worldReady: true, worldUpdate: () => true,
      playerBody: rigFollow.body, controller: rigFollow.controller, followCamera: rigFollow.followCamera, avatar,
      localPos: new THREE.Vector3(), multiplayer: { updateLocalPlayer: vi.fn() } as unknown as MultiplayerManager,
      runtime: null, pausedVelocity: null, cameraLockMode: 'follow',
      experienceCapabilities: resolveExperienceCapabilities({ cameraMode: 'classic', allowShiftLock: false })
    });
    expect(rigFollow.followCamera.shoulderOffset).toBe(0);
    expect(rigFollow.followCamera.theta).toBeLessThan(theta1);

    const rigClassic = makePlayerRig(2);
    const theta2 = rigClassic.followCamera.theta;
    stepPlayerFrame({
      state: EMPTY_INPUT, dt: 0.2, worldReady: true, worldUpdate: () => true,
      playerBody: rigClassic.body, controller: rigClassic.controller, followCamera: rigClassic.followCamera, avatar,
      localPos: new THREE.Vector3(), multiplayer: { updateLocalPlayer: vi.fn() } as unknown as MultiplayerManager,
      runtime: null, pausedVelocity: null, cameraLockMode: 'shift_lock',
      experienceCapabilities: resolveExperienceCapabilities({ cameraMode: 'classic', allowShiftLock: false })
    });
    expect(rigClassic.followCamera.shoulderOffset).toBe(0);
    expect(rigClassic.followCamera.theta).toBe(theta2);

    const rigNoCaps = makePlayerRig(2);
    stepPlayerFrame({
      state: EMPTY_INPUT, dt: 0.2, worldReady: true, worldUpdate: () => true,
      playerBody: rigNoCaps.body, controller: rigNoCaps.controller, followCamera: rigNoCaps.followCamera, avatar,
      localPos: new THREE.Vector3(), multiplayer: { updateLocalPlayer: vi.fn() } as unknown as MultiplayerManager,
      runtime: null, pausedVelocity: null, cameraLockMode: 'shift_lock'
    });
    expect(rigNoCaps.followCamera.shoulderOffset).toBe(1.25);
  });

  it('Fix 7: mountPlayableWorldSession configures capabilities before runtime.sync and recovers from rejected ready', async () => {
    const order: string[] = [];
    let sawShiftLockDuringSync: boolean | null = null;
    const manifestJson = JSON.stringify({
      objects: [{
        id: 'p1', name: 'ScriptPart', type: 'block',
        position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 2, y: 1, z: 2 },
        color: '#64748b', luaScript: 'local x = 1'
      }],
      experienceSettings: { allowShiftLock: false, gravity: 9.8 }
    });
    const getSpy = vi.spyOn(gamesApi, 'get').mockResolvedValue({
      game: { id: 'g1', slug: 'g1', title: 'G1', creatorId: 'c1', creatorName: 'C', description: '', thumbnailUrl: null, playCount: 0, currentVersionId: 'v1', createdAt: '', updatedAt: '' },
      versions: [{ id: 'v1', gameId: 'g1', versionNumber: '1.0.0', releaseNotes: '', manifestJson, status: 'published', createdAt: '' }]
    });
    const attachSpy = vi.spyOn(attachWorldMod, 'attachWorld').mockImplementationOnce((_s, _m, _p) => ({
      environmentState: STARTER_ENVIRONMENT,
      experienceSettings: normalizeExperienceSettings({ allowShiftLock: false, gravity: 9.8 }),
      environment: null,
      getObjects: () => [{ id: 'p1', name: 'ScriptPart', type: 'block', position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 2, y: 1, z: 2 }, color: '#64748b' }],
      getBindings: () => new Map(),
      ready: Promise.reject(new Error('optional model collider failed')),
      update: () => true,
      animationBridge: { setParameter: () => {}, trigger: () => {}, getState: () => null },
      dispose: () => {}
    }));

    const scene = new THREE.Scene();
    const physics = new PhysicsWorld();
    const runtime = new GameRuntime({ scene, physics, player: makeFakePlayerHandle(), playerBodyId: 'p1', log: () => {} });
    const origSync = runtime.sync.bind(runtime);
    vi.spyOn(runtime, 'sync').mockImplementation((objs, bindings) => {
      order.push('runtime.sync');
      sawShiftLockDuringSync = runtime.getExperienceCapabilities().allowShiftLock;
      origSync(objs, bindings);
    });

    const handle = mountPlayableWorldSession({
      activeGame: { id: 'g1', slug: 'g1', title: 'G1', creatorId: 'c1', creatorName: 'C', description: '', thumbnailUrl: null, playCount: 0, currentVersionId: 'v1', createdAt: '', updatedAt: '' },
      scene,
      engine: { getRenderer: () => null, getPostProcessingPipeline: () => null, getCamera: () => new THREE.PerspectiveCamera() } as unknown as RuntimeEngine,
      runtime, canvas: { clientWidth: 800, clientHeight: 500 } as HTMLCanvasElement,
      followCamera: new FollowCamera(), physics,
      onGameResolved: () => order.push('onGameResolved'),
      onExperienceSettings: (exp) => {
        order.push('onExperienceSettings');
        runtime.setExperienceCapabilities(exp);
      },
      onSpawn: () => order.push('onSpawn'),
      onApplySettings: () => order.push('onApplySettings'),
      onReady: () => order.push('onReady')
    });

    await vi.waitFor(() => expect(order).toContain('onReady'));
    expect(order.indexOf('onExperienceSettings')).toBeLessThan(order.indexOf('runtime.sync'));
    expect(sawShiftLockDuringSync).toBe(false);
    expect(order.indexOf('onApplySettings')).toBeLessThan(order.indexOf('onReady'));
    expect(handle.isReady()).toBe(true);

    // Confirm playerBody unfreezes from kinematic to dynamic once handle.isReady() is true
    const rig = makePlayerRig(2);
    rig.body.type = 'kinematic';
    stepPlayerFrame({
      state: EMPTY_INPUT, dt: 0.016, worldReady: handle.isReady(), worldUpdate: handle.update,
      playerBody: rig.body, controller: rig.controller, followCamera: rig.followCamera,
      avatar: buildHumanoidAvatar(), localPos: new THREE.Vector3(),
      multiplayer: { updateLocalPlayer: vi.fn() } as unknown as MultiplayerManager,
      runtime: null, pausedVelocity: null
    });
    expect(rig.body.type).toBe('dynamic');

    handle.dispose();
    runtime.dispose();
    attachSpy.mockRestore();
    getSpy.mockRestore();
  });
});
