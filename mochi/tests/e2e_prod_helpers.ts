// Shared opaque-box E2E test helpers for Mochi Studio production upgrade suites.
// Strictly <= 300 lines, zero Unicode emojis, zero legacy brand strings.

import * as THREE from 'three';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { vi } from 'vitest';
import { I18nProvider } from '../src/i18n/context';
import { CharacterPhysicsController, PhysicsWorld, RigidBody } from '../src/engine/physics';
import { FollowCamera } from '../src/engine/camera/followCamera';
import { GameRuntime } from '../src/engine/runtime/gameRuntime';
import { AudioBus } from '../src/engine/runtime/audioBus';
import { GameState } from '../src/engine/runtime/gameState';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import type { RuntimeApiDeps } from '../src/engine/runtime/luaNodeApi';
import type { RuntimeLogLevel, RuntimePlayerHandle, RuntimeVec3 } from '../src/engine/runtime/types';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { DEFAULT_EXPERIENCE_SETTINGS } from '../src/engine/studio/experienceSettings';
import type { StudioObject, StudioObjectType } from '../src/engine/studio/types';
import type { StudioStatusBarProps } from '../src/components/studio/shell/StudioStatusBar';
import type { StudioViewportProps } from '../src/pages/studio/StudioViewport';
import {
  createFakeEventTarget, createFakeRenderer, createMockCanvas,
  makeStudioPart, withMockFetchAsync, withMockGlobals
} from './e2e_r1_r4_helpers';
import { part, plain, ribbonActions } from './shellFixtures';

export {
  createFakeEventTarget, createFakeRenderer, createMockCanvas,
  makeStudioPart, part, plain, ribbonActions, withMockFetchAsync, withMockGlobals
};

export function renderPlain(node: React.ReactElement): string {
  return plain(renderToString(React.createElement(I18nProvider, { initialLocale: 'en', children: node })));
}

export function makeProdPart(id: string, type: StudioObjectType = 'block', extra: Partial<StudioObject> = {}): StudioObject {
  return makeStudioPart(id, type, extra);
}

export function makeStubPlayer(pos: RuntimeVec3 = { x: 0, y: 2, z: 0 }): RuntimePlayerHandle {
  let current = { ...pos };
  let health = 100;
  return {
    id: 'prod_test_player',
    name: 'TestCreator',
    getPosition: () => ({ ...current }),
    setPosition: (x: number, y: number, z: number) => { current = { x, y, z }; },
    setVelocity: vi.fn(),
    applyImpulse: vi.fn(),
    respawn: vi.fn(() => { current = { ...pos }; }),
    damage: (amount: number) => { health = Math.max(0, health - amount); },
    heal: (amount: number) => { health = Math.min(100, health + amount); },
    getHealth: () => health,
    setHealth: (value: number) => { health = value; },
    getMaxHealth: () => 100
  };
}

export function makeHeadlessRuntime(objects: StudioObject[] = []) {
  const scene = new THREE.Scene();
  const physics = new PhysicsWorld();
  const player = makeStubPlayer();
  const logs: Array<{ level: RuntimeLogLevel; message: string; source?: string }> = [];
  const runtime = new GameRuntime({
    scene, physics, player, playerBodyId: player.id, environmentState: STARTER_ENVIRONMENT,
    log: (level, message, source) => logs.push({ level, message, source })
  });
  if (objects.length > 0) runtime.seedObjects(objects);
  return { scene, physics, player, runtime, logs };
}

export function makeRuntimeDeps(
  world: RuntimeWorld,
  logs: Array<{ level: RuntimeLogLevel; message: string; source?: string }> = []
): RuntimeApiDeps {
  return {
    world, player: makeStubPlayer(), audio: new AudioBus(), state: new GameState(),
    log: (level, message, source) => logs.push({ level, message, source }),
    setSpawnPoint: vi.fn(), getSpawnPoint: () => ({ x: 0, y: 2, z: 0 }), getTime: () => 1.5
  };
}

export function makeCamera(pos: [number, number, number] = [0, 5, 12], look: [number, number, number] = [0, 1, 0]): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(50, 4 / 3, 0.25, 1800);
  cam.position.set(pos[0], pos[1], pos[2]);
  cam.lookAt(look[0], look[1], look[2]);
  cam.updateMatrixWorld(true);
  return cam;
}

export function makePlaytestRig() {
  const physics = new PhysicsWorld();
  const body = physics.addBody(new RigidBody({
    id: 'plr', type: 'dynamic', position: { x: 0, y: 2, z: 0 }, shape: { type: 'sphere', radius: 0.5 }
  }));
  return { physics, body, controller: new CharacterPhysicsController(body, physics), followCamera: new FollowCamera() };
}

export function makeArchive(overrides: Record<string, unknown> = {}) {
  return {
    title: 'R4 World', slug: 'r4-world', versionNumber: '1.0.0', description: 'Experience test',
    objects: [makeProdPart('p1')], scriptCode: 'print("ok")',
    environment: STARTER_ENVIRONMENT, experienceSettings: DEFAULT_EXPERIENCE_SETTINGS, ...overrides
  };
}

export function makeViewportProps(overrides: Partial<StudioViewportProps> = {}): StudioViewportProps {
  return {
    view: 'builder',
    canvas: React.createElement('canvas', { 'data-testid': 'prod-builder-canvas', className: 'builder-canvas' }),
    objects: [makeProdPart('p1')],
    animation: {
      clips: [], graph: null, setGraph: vi.fn(), selectedClipId: null, selectedClip: null,
      playhead: 0, isPlaying: false, selectClip: vi.fn(), createClip: vi.fn(),
      deleteClip: vi.fn(), updateClip: vi.fn(), replaceClips: vi.fn(), addTrack: vi.fn(),
      removeTrack: vi.fn(), captureKeyframe: vi.fn(), deleteKeyframe: vi.fn(),
      setKeyframeEasing: vi.fn(), seek: vi.fn(), play: vi.fn(), pause: vi.fn(), stop: vi.fn()
    },
    script: {
      code: 'print("hello")', onCodeChange: vi.fn(), logs: [], executionTimeMs: null,
      hasError: false, errorMessage: null, isTesting: false, clearLogs: vi.fn(),
      runTest: vi.fn(async () => {})
    },
    publish: {
      projectId: 'proj_1', title: 'Test World', slug: 'test-world', versionNumber: '1.0.0',
      description: 'Test description', notice: null, error: null, isPublishing: false,
      progress: null, onTitleChange: vi.fn(), onSlugChange: vi.fn(),
      onVersionChange: vi.fn(), onDescriptionChange: vi.fn(), onSubmit: vi.fn()
    },
    ...overrides
  };
}

export function mockJsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

export function makeRayEntries() {
  const locked = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
  locked.position.set(0, 0, 2);
  locked.userData = { id: 'locked_id' };
  locked.updateMatrixWorld(true);
  const open = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
  open.userData = { id: 'open_id' };
  open.updateMatrixWorld(true);
  return new Map([
    ['locked_id', { data: makeProdPart('locked_id', 'block', { locked: true, canQuery: false }), mesh: locked }],
    ['open_id', { data: makeProdPart('open_id', 'block'), mesh: open }]
  ]);
}

export function makeStatusBarProps(overrides: Partial<StudioStatusBarProps> = {}): StudioStatusBarProps {
  return {
    partCount: 1,
    selectionLabel: 'None',
    clockLabel: '12:00',
    skyLabel: 'Clear',
    isDirty: false,
    onCommand: vi.fn(),
    ...overrides
  };
}

export function makeBoxEntry(id: string) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
  mesh.position.set(0, 1, 0);
  mesh.userData = { id };
  mesh.updateMatrixWorld(true);
  return new Map([[id, { data: makeProdPart(id), mesh }]]);
}
