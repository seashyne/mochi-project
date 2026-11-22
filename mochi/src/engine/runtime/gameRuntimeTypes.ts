import * as THREE from 'three';
import { PhysicsWorld } from '../physics';
import { RuntimePlayerHandle, RuntimeLogSink, RuntimeVec3 } from './types';
import { EnvironmentState } from '../environment/environmentTypes';
import { SessionConsole } from './sessionConsole';
import { RuntimeNetworkAdapter } from './types';

export interface GameRuntimeOptions {
  scene: THREE.Scene;
  physics: PhysicsWorld;
  player: RuntimePlayerHandle;
  /** Physics body id of the local player, used to filter trigger events. */
  playerBodyId: string;
  environmentState?: EnvironmentState;
  log?: RuntimeLogSink;
  /** Shared terminal store; when supplied the host owns its lifecycle. */
  consoleSession?: SessionConsole;
  spawnPoint?: RuntimeVec3;
  network?: RuntimeNetworkAdapter;
}
