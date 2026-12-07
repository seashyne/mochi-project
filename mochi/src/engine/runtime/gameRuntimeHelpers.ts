// Helper factory for synthetic script-host nodes used by GameRuntime's ad-hoc
// command execution and world-level manifest scripts.

import type * as THREE from 'three';
import { RuntimeCameraController } from '../camera/cameraController';
import type { FollowCamera } from '../camera/followCamera';
import type { LiveNode } from './liveNode';
import type { RuntimeWorld } from './objectRegistry';
import type { TouchContext } from './touchRules';
import type { RuntimeApiDeps } from './luaNodeApi';
import type { PhysicsWorld } from '../physics';
import type { GameState } from './gameState';
import type { AudioBus } from './audioBus';
import type { RuntimePlayerHandle } from './types';
import type { BackpackRuntime } from './backpackRuntime';
import type { SeatRuntime } from './seatRuntime';
import { parseLuaErrorLine } from './sessionConsole';
import type { RuntimeVec3 } from './types';
import { RuntimeUserInputService } from './userInputService';
import type { WorldUiRuntime } from './worldUiRuntime';
import { ReplicationChannel } from '../multiplayer/replication';
import { createReplicationBridge, type ReplicationBridge } from '../multiplayer/replicationBridge';
import type { StudioObject } from '../studio/types';
import { isBoilerplatePartStub } from '../studio/scriptTargetHelpers';
import type { RuntimeNetworkAdapter } from './types';

/** Shared Playtest & Player Runtime rule: skip ModuleScripts, disabled scripts, boilerplate part stubs, and Storage services. */
export function shouldAutoRunNode(def: StudioObject): boolean {
  if (def.type === 'module_script' || !def.luaScript?.trim()) return false;
  if ((def.type === 'script' || def.type === 'local_script') && def.visible === false) return false;
  if (isBoilerplatePartStub(def)) return false;
  const svc = def.serviceId ?? 'workspace';
  return svc !== 'serverstorage' && svc !== 'replicatedstorage';
}

export function createOptionalReplication(
  network: RuntimeNetworkAdapter | undefined,
  ownerId: string,
  world: RuntimeWorld
): ReplicationBridge | null {
  if (!network?.sendTransformDelta || !network.onTransformDelta) return null;
  return createReplicationBridge({
    channel: new ReplicationChannel(),
    owner: ownerId,
    bodies: () => world.getAll(),
    shouldReplicate: (node) => node.type === 'agent' || (node.dynamic && !node.remote),
    send: (payload) => network.sendTransformDelta?.(payload)
  });
}

/** Maps a raw Lua error line from a node callback back to the creator's 1-based source line. */
export function mapNodeErrorLine(node: LiveNode, message: string): number | undefined {
  const reported = parseLuaErrorLine(message);
  return reported === undefined ? undefined : Math.max(1, reported - node.scriptLineOffset);
}

export interface ViewportProjectionSource {
  getCamera: () => THREE.PerspectiveCamera | null;
  getSize: () => { width: number; height: number };
  followCamera?: FollowCamera | null;
}

export function createSessionIo(): { camera: RuntimeCameraController; inputService: RuntimeUserInputService } {
  const inputService = new RuntimeUserInputService();
  if (typeof window !== 'undefined') inputService.attach(window);
  return { camera: new RuntimeCameraController(), inputService };
}

export function tickGameWorldUi(
  worldUi: WorldUiRuntime,
  source: ViewportProjectionSource | null,
  dt: number,
  playerPosition: RuntimeVec3,
  playerApi?: Record<string, unknown>,
  playerBodyId?: string
): void {
  const size = source?.getSize() ?? { width: 0, height: 0 };
  worldUi.update({
    dt,
    camera: source?.getCamera() ?? null,
    viewportWidth: size.width,
    viewportHeight: size.height,
    playerPosition,
    playerApi,
    playerBodyId
  });
}

export function adoptSyntheticScriptNode(
  world: RuntimeWorld,
  id: string,
  name: string,
  luaScript: string
): LiveNode {
  const existing = world.get(id);
  if (existing) {
    existing.def.luaScript = luaScript;
    return existing;
  }
  const node = world.adopt(
    {
      id,
      name,
      type: 'model',
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
      color: '#94a3b8',
      luaScript
    },
    null,
    null
  );
  node.dynamic = true;
  return node;
}

export function buildTouchContext(params: {
  world: RuntimeWorld;
  physics: PhysicsWorld;
  player: RuntimePlayerHandle;
  playerApi?: Record<string, unknown>;
  state: GameState;
  audio: AudioBus;
  backpack: BackpackRuntime;
  seats: SeatRuntime;
  deps: RuntimeApiDeps;
}): TouchContext {
  return {
    world: params.world,
    physics: params.physics,
    player: params.player,
    playerApi: params.playerApi,
    state: params.state,
    audio: params.audio,
    backpack: params.backpack,
    seats: params.seats,
    controller: params.deps.controller
  };
}
