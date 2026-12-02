import * as THREE from 'three';
import { PhysicsWorld } from '../physics';
import { RuntimePlayerHandle, RuntimeLogSink, RuntimeVec3 } from './types';
import { EnvironmentState } from '../environment/environmentTypes';
import { SessionConsole } from './sessionConsole';
import { RuntimeNetworkAdapter } from './types';
import type { CharacterPhysicsController } from '../physics';
import type { HumanoidAvatarInstance } from '../avatar/avatarBuilder';
import type { ExperienceSettings } from '../studio/experienceSettings';

export interface GameRuntimeOptions {
  scene: THREE.Scene;
  physics: PhysicsWorld;
  player: RuntimePlayerHandle;
  /** Physics body id of the local player, used to filter trigger events. */
  playerBodyId: string;
  controller?: CharacterPhysicsController;
  avatar?: HumanoidAvatarInstance;
  environmentState?: EnvironmentState;
  experienceSettings?: ExperienceSettings;
  log?: RuntimeLogSink;
  /** Shared terminal store; when supplied the host owns its lifecycle. */
  consoleSession?: SessionConsole;
  spawnPoint?: RuntimeVec3;
  network?: RuntimeNetworkAdapter;
}
