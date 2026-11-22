// Shared Studio-compatible character respawn helper for Player and Studio Playtest.
// Resolves authored SpawnLocation objects, resets rigid-body velocity, restores health,
// teleports follow camera, and triggers audio + HUD notification cleanly.

import type { FollowCamera } from '../camera/followCamera';
import type { CharacterPhysicsController } from '../physics';
import type { AudioBus } from './audioBus';
import type { GameState } from './gameState';
import type { RuntimeWorld } from './objectRegistry';
import type { RuntimePlayerHandle, RuntimeVec3 } from './types';

export interface RespawnCharacterParams {
  world: Pick<RuntimeWorld, 'getSpawnPoints' | 'resolveSpawnPoint'>;
  controller: CharacterPhysicsController;
  followCamera: FollowCamera;
  player: RuntimePlayerHandle;
  audio?: AudioBus | null;
  state?: GameState | null;
  multiplayer?: { notifyRespawn: (pos: RuntimeVec3, rotationY?: number) => void } | null;
  defaultPhi?: number;
  fallbackSpawn?: RuntimeVec3 | null;
  notifyMessage?: string;
  onSyncVisual?: (pos: RuntimeVec3) => void;
  rng?: () => number;
}

export function respawnCharacterAtWorldSpawn(params: RespawnCharacterParams): RuntimeVec3 {
  const {
    world,
    controller,
    followCamera,
    player,
    audio,
    state,
    multiplayer,
    defaultPhi = Math.PI / 4,
    fallbackSpawn,
    notifyMessage,
    onSyncVisual,
    rng
  } = params;

  const studioSpawns = world.getSpawnPoints();
  const spawn =
    studioSpawns.length > 0
      ? world.resolveSpawnPoint(undefined, rng)
      : fallbackSpawn ?? player.getPosition();

  controller.setSpawnPoint(spawn);
  controller.respawn();
  controller.setFacingAngle(0);
  player.setHealth(player.getMaxHealth());

  const landed = controller.getPosition();
  followCamera.theta = 0;
  followCamera.phi = defaultPhi;
  followCamera.setTarget(landed);
  followCamera.teleportToTarget();
  onSyncVisual?.(landed);
  multiplayer?.notifyRespawn(landed, 0);

  audio?.play('checkpoint', { bus: 'ui' });
  if (notifyMessage) {
    state?.notify(notifyMessage, 2.2);
  }
  return spawn;
}
