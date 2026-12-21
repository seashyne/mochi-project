// Helpers extracted from PlaytestRuntime to keep runtime orchestration within the SRP ceiling.

import * as THREE from 'three';
import type { EnvironmentState } from '../environment/environmentTypes';
import type { StudioObject } from '../studio/types';
import { PhysicsWorld, RigidBody } from '../physics';
import type { SceneEnvironment } from '../environment/SceneEnvironment';
import { LiveNode } from './liveNode';
import type { RuntimeApiDeps } from './luaNodeApi';
import type { RuntimeWorld } from './objectRegistry';
import { ScriptContext } from './scriptContext';
import { isBoilerplatePartStub } from '../studio/scriptTargetHelpers';
import type { SessionConsole } from './sessionConsole';

import type { FollowCamera } from '../camera/followCamera';
import type { PlaytestPlayer } from './playtestPlayer';
import type { SeatRuntime } from './seatRuntime';
import type { AdvancedFeatureRuntime } from '../studio/advancedRuntime';
import { FallRespawnTracker, type RuntimeExperienceCapabilities } from './experienceSettingsRuntime';

export {
  applyExperienceSettingsToRuntime,
  FallRespawnTracker,
  resolveExperienceCapabilities,
  type RuntimeExperienceCapabilities
} from './experienceSettingsRuntime';

export function stepPlaytestPlayerAndCamera(params: {
  dt: number;
  player: PlaytestPlayer;
  followCamera: FollowCamera;
  seats: SeatRuntime | null;
  features: AdvancedFeatureRuntime | null;
  fallRespawn: FallRespawnTracker;
  capabilities: RuntimeExperienceCapabilities;
  onRespawn: () => void;
  onCountdown: (sec: number) => void;
  skipPlayerUpdate?: boolean;
}): void {
  const { dt, player, followCamera, seats, features, fallRespawn, capabilities, onRespawn, onCountdown, skipPlayerUpdate } = params;
  const respawning = fallRespawn.step(dt, player.getPosition().y, onRespawn, onCountdown);
  if (respawning) {
    player.setVelocity(0, 0, 0);
    return;
  }
  if (capabilities.cameraMode === 'orbital') {
    const axes = player.getMoveAxes();
    if (Math.abs(axes.x) > 0.25) followCamera.theta -= axes.x * dt * 1.15;
  }
  const swimUp = player.isSwimKeyHeld();
  if (!skipPlayerUpdate) player.update(dt, followCamera.getYaw(), seats);
  features?.applyPlayerSurfacePhysics(
    { getPosition: () => player.getPosition(), getVelocity: () => player.getVelocity(), setVelocity: (v) => player.setVelocity(v.x, v.y, v.z) },
    dt, { swimUp }
  );
}

const FLOOR_ID = 'runtime_floor';
const GROUND_TYPES = new Set(['terrain', 'platform', 'block', 'ramp', 'corner_wedge']);

export function addPlaytestFloorBody(physics: PhysicsWorld, objects?: StudioObject[]): void {
  if (objects && objects.some((o) => (o.serviceId ?? 'workspace') === 'workspace' && GROUND_TYPES.has(o.type))) {
    return;
  }
  physics.addBody(
    new RigidBody({
      id: FLOOR_ID,
      type: 'static',
      position: { x: 0, y: -0.5, z: 0 },
      shape: { type: 'box', halfExtents: { x: 45, y: 0.5, z: 45 } }
    })
  );
}

export async function runAdHocPlaytestCode(params: {
  code: string;
  world: RuntimeWorld;
  deps: RuntimeApiDeps;
  consoleSession: SessionConsole;
  contexts: ScriptContext[];
  environment: SceneEnvironment;
}): Promise<void> {
  const { code, world, deps, consoleSession, contexts, environment } = params;
  const trimmed = code.trim();
  if (!trimmed) return;
  const id = 'live_Command';
  let node = world.get(id);
  if (!node) {
    node = world.adopt({
      id, name: 'Command', type: 'model',
      position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 }, color: '#94a3b8', luaScript: trimmed
    }, null, null);
    node.dynamic = true;
  }
  node.def.luaScript = trimmed;
  consoleSession.registerScript('Command', trimmed);
  contexts.filter((ctx) => ctx.node.id === id).forEach((ctx) => ctx.dispose());
  const state: EnvironmentState = environment.getState();
  const context = new ScriptContext({ node, code: trimmed, deps, state });
  contexts.push(context);
  await context.start();
}

export async function startPlaytestScripts(params: {
  world: RuntimeWorld;
  deps: RuntimeApiDeps;
  consoleSession: SessionConsole;
  contexts: ScriptContext[];
  state: EnvironmentState;
  mainScriptCode?: string;
}): Promise<void> {
  const { world, deps, consoleSession, contexts, state, mainScriptCode } = params;
  const scripted = world.getAll().filter((n) => {
    if (n.type === 'module_script' || !n.def.luaScript?.trim()) return false;
    if ((n.type === 'script' || n.type === 'local_script') && n.def.visible === false) return false;
    if (isBoilerplatePartStub(n.def)) return false;
    const svc = n.def.serviceId ?? 'workspace';
    return svc !== 'serverstorage' && svc !== 'replicatedstorage';
  });
  scripted.forEach((node) => {
    const code = node.def.luaScript!.trim();
    consoleSession.registerScript(node.name, code);
    contexts.push(new ScriptContext({ node, code, deps, state }));
  });

  const mainTrimmed = mainScriptCode?.trim() ?? '';
  if (mainTrimmed && !scripted.some((n) => n.def.luaScript?.trim() === mainTrimmed)) {
    const hostNode = new LiveNode(
      {
        id: 'studio_main_script',
        name: 'WorkspaceScript',
        type: 'model',
        position: { x: 0, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
        color: '#94a3b8',
        luaScript: mainTrimmed
      },
      new THREE.Object3D(),
      null
    );
    consoleSession.registerScript('WorkspaceScript', mainTrimmed);
    contexts.push(new ScriptContext({ node: hostNode, code: mainTrimmed, deps, state }));
  }

  await Promise.all(contexts.map((context) => context.start()));
}
