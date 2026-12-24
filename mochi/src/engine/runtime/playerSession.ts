// Wiring for a published-game session: adapts the viewport's character controller and
// room client to the runtime's player/network contracts, so the viewport stays thin.

import * as THREE from 'three';
import { CharacterPhysicsController, PhysicsWorld, RigidBody } from '../physics';
import { FollowCamera } from '../camera/followCamera';
import { MultiplayerManager } from '../multiplayerManager';
import { GameRuntime } from './gameRuntime';
import { EnvironmentState } from '../environment/environmentTypes';
import type { HumanoidAvatarInstance } from '../avatar/avatarBuilder';
import { SessionConsole } from './sessionConsole';
import { RuntimeLogSink, RuntimeNetworkAdapter, RuntimePlayerHandle, WorldOp } from './types';
//...
export interface PlayerSessionOptions {
  scene: THREE.Scene;
  physics: PhysicsWorld;
  multiplayer: MultiplayerManager;
  controller: CharacterPhysicsController;
  body: RigidBody;
  avatar?: HumanoidAvatarInstance;
  playerId: string;
  playerName: string;
  environmentState: EnvironmentState;
  log?: RuntimeLogSink;
  consoleSession?: SessionConsole;
}

export interface PlayerSession {
  runtime: GameRuntime;
  player: RuntimePlayerHandle;
  dispose: () => void;
}

function defaultLog(level: 'info' | 'warn' | 'error', message: string, source?: string): void {
  const line = source ? `[${source}] ${message}` : message;
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

/** Adapts a physics character controller to the handle scripts are allowed to drive. */
export function createPlayerHandle(
  controller: CharacterPhysicsController,
  body: RigidBody,
  id: string,
  name: string,
  multiplayer?: Pick<MultiplayerManager, 'notifyRespawn'> | null
): RuntimePlayerHandle {
  const health = { value: 100 };
  return {
    id,
    name,
    getPosition: () => controller.getPosition(),
    setPosition: (x, y, z) => {
      body.setPosition(x, y, z);
      body.updateAABB();
    },
    moveSwept: (dx, dy, dz) => controller.moveSwept(dx, dy, dz),
    setVelocity: (x, y, z) => body.setVelocity(x, y, z),
    applyImpulse: (x, y, z) => body.applyImpulse({ x, y, z }),
    respawn: () => {
      controller.respawn();
      multiplayer?.notifyRespawn(controller.getPosition(), controller.getFacingAngle());
      health.value = 100;
    },
    damage: (amount) => {
      health.value = Math.max(0, health.value - amount);
      if (health.value <= 0) {
        controller.respawn();
        multiplayer?.notifyRespawn(controller.getPosition(), controller.getFacingAngle());
      }
    },
    heal: (amount) => {
      health.value = Math.min(100, health.value + amount);
    },
    getHealth: () => health.value,
    setHealth: (value) => {
      health.value = value;
    },
    getMaxHealth: () => 100
  };
}

/** Bridges scripts onto the room client: RPC, replicated state and world ops. */
export function createMultiplayerNetwork(multiplayer: MultiplayerManager): RuntimeNetworkAdapter & { dispose: () => void } {
  const replicated = new Map<string, unknown>();
  const listeners = new Map<string, Set<(data: unknown) => void>>();
  const pendingInvokes = new Map<
    string,
    { resolve: (value: unknown) => void; reject: (err: Error) => void; timer: ReturnType<typeof setTimeout> }
  >();
  let invokeSeq = 0;

  const emit = (event: string, data: unknown) => {
    if (event === '__mochi_invoke_reply' && data && typeof data === 'object') {
      const reply = data as { id?: string; ok?: boolean; value?: unknown; error?: string };
      const pending = reply.id ? pendingInvokes.get(reply.id) : undefined;
      if (pending && reply.id) {
        clearTimeout(pending.timer);
        pendingInvokes.delete(reply.id);
        if (reply.ok) pending.resolve(reply.value);
        else pending.reject(new Error(reply.error || 'RemoteFunction invocation failed'));
      }
      return;
    }
    listeners.get(event)?.forEach((handler) => handler(data));
  };

  const unsubscribeRpc = multiplayer.onScriptRpc((event, data) => emit(event, data));
  const unsubscribeState = multiplayer.onStateReplicate((key, value) => {
    replicated.set(key, value);
    emit(`StateChanged_${key}`, value);
  });

  return {
    fireServer: (event, data) => multiplayer.sendScriptRpc(event, data),
    invokeServer: (event, data) =>
      new Promise((resolve, reject) => {
        invokeSeq += 1;
        const id = `rpc_${Date.now().toString(36)}_${invokeSeq}`;
        const timer = setTimeout(() => {
          pendingInvokes.delete(id);
          reject(new Error(`RemoteFunction "${event}" timed out`));
        }, 10_000);
        pendingInvokes.set(id, { resolve, reject, timer });
        multiplayer.sendScriptRpc(event, { __mochi_invoke_id: id, payload: data });
      }),
    onClientEvent: (event, handler) => {
      const set = listeners.get(event) ?? new Set<(data: unknown) => void>();
      listeners.set(event, set);
      set.add(handler);
      return () => {
        set.delete(handler);
      };
    },
    getState: (key) => replicated.get(key),
    sendWorldOp: (op) => multiplayer.sendWorldOp(op),
    onWorldOp: (handler) => multiplayer.onWorldOp((op) => handler(op as WorldOp)),
    sendTransformDelta: (payload) => multiplayer.sendTransformDelta(payload),
    onTransformDelta: (handler) => multiplayer.onTransformDelta(handler),
    dispose: () => {
      unsubscribeRpc();
      unsubscribeState();
      for (const pending of pendingInvokes.values()) {
        clearTimeout(pending.timer);
        pending.reject(new Error('Session disposed'));
      }
      pendingInvokes.clear();
      listeners.clear();
      replicated.clear();
    }
  };
}

export function createPlayerSession(options: PlayerSessionOptions): PlayerSession {
  const player = createPlayerHandle(
    options.controller,
    options.body,
    options.playerId,
    options.playerName,
    options.multiplayer
  );
  const network = createMultiplayerNetwork(options.multiplayer);

  // When the room overrules a position, snap the local body to its verdict.
  options.multiplayer.setLocalPlayerId(options.playerId);
  const detachCorrection = options.multiplayer.onCorrection((position) => {
    options.body.setPosition(position.x, position.y, position.z);
    options.body.setVelocity(0, 0, 0);
  });
  const runtime = new GameRuntime({
    scene: options.scene,
    physics: options.physics,
    player,
    playerBodyId: options.playerId,
    controller: options.controller,
    avatar: options.avatar,
    environmentState: options.environmentState,
    log: options.log ?? defaultLog,
    consoleSession: options.consoleSession,
    network
  });
  let lastScoresJson = '';
  const detachScores = runtime.state.subscribe(() => {
    const scores = runtime.state.getSnapshot().scores;
    const keys = Object.keys(scores);
    if (keys.length === 0) return;
    const nextJson = JSON.stringify(scores);
    if (nextJson === lastScoresJson) return;
    lastScoresJson = nextJson;
    options.multiplayer.sendLeaderstats(scores);
  });
  return {
    runtime,
    player,
    dispose: () => {
      detachScores();
      detachCorrection();
      runtime.dispose();
      network.dispose();
    }
  };
}

/** Moves the player and the follow camera to a world spawn point. */
export function applySpawnPoint(
  controller: CharacterPhysicsController,
  followCamera: FollowCamera,
  point: { x: number; y: number; z: number } | null,
  multiplayer?: Pick<MultiplayerManager, 'notifyRespawn'> | null
): void {
  if (!point) return;
  controller.setSpawnPoint(point);
  controller.respawn();
  controller.setFacingAngle(0);
  const landed = controller.getPosition();
  followCamera.theta = 0;
  followCamera.phi = 1.12;
  followCamera.setTarget(landed);
  followCamera.teleportToTarget();
  multiplayer?.notifyRespawn(landed, 0);
}

/** Picks the script a world should run: chunked manifest first, then inline fields. */
export function resolveWorldScript(rawManifest: string | undefined, chunkedScript?: string): string | undefined {
  if (chunkedScript) return chunkedScript;
  if (!rawManifest) return undefined;
  try {
    const parsed = JSON.parse(rawManifest) as {
      scripts?: Record<string, { code?: string }>;
      scriptCode?: string;
    };
    return parsed.scripts?.['scripts/main.client.lua']?.code || parsed.scriptCode;
  } catch {
    return undefined;
  }
}
