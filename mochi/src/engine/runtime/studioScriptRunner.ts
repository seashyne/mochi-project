// Headless runtime session for the Studio Script tab. Seeds the objects currently in
// the editor, executes the editor code through the real Lua API, and exposes the
// shared Output terminal (logs, sources, code and the command bar).

import * as THREE from 'three';
import { CharacterPhysicsController, PhysicsWorld } from '../physics';
import { StudioObject } from '../studio/types';
import { GameRuntime } from './gameRuntime';
import { STARTER_ENVIRONMENT } from '../environment/environmentTypes';
import { SessionConsole } from './sessionConsole';
import { createPlayerRigidBody } from './playerBody';
import { createPlayerHandle } from './playerSession';

export interface ScriptRunSummary {
  executionTimeMs: number;
  hasError: boolean;
  errorMessage: string | null;
}

export class StudioScriptRunner {
  readonly consoleSession = new SessionConsole();
  private runtime: GameRuntime | null = null;

  /** Rebuilds the headless session so each run starts from the current scene. */
  async run(code: string, objects: StudioObject[], targetObjectId?: string | null): Promise<ScriptRunSummary> {
    const started = performance.now();
    this.reset();
    const physics = new PhysicsWorld();
    const body = physics.addBody(createPlayerRigidBody('studio_player', { x: 0, y: 2, z: 0 }));
    const controller = new CharacterPhysicsController(body, physics);
    const runtime = new GameRuntime({
      scene: new THREE.Scene(),
      physics,
      controller,
      player: createPlayerHandle(controller, body, body.id, 'Creator'),
      playerBodyId: body.id,
      environmentState: STARTER_ENVIRONMENT,
      consoleSession: this.consoleSession
    });
    this.runtime = runtime;
    runtime.seedObjects(objects);
    const targetObj = targetObjectId ? objects.find((o) => o.id === targetObjectId) : null;
    await runtime.executeCode(code, targetObj?.name ?? 'Script Tab', targetObjectId ?? null);
    await runtime.whenIdle();
    // The Script tab has no frame loop. Preview up to five simulated seconds,
    // with a wall-clock bound for scripts that wait forever or repeat work.
    const deadline = performance.now() + 100;
    for (let i = 0; i < 301 && runtime.hasWaitingScripts && performance.now() < deadline; i++) {
      runtime.update(1 / 60);
    }

    const failure = this.consoleSession.getSnapshot().entries.find((entry) => entry.level === 'error');
    return {
      executionTimeMs: performance.now() - started,
      hasError: Boolean(failure),
      errorMessage: failure?.message ?? null
    };
  }

  dispose(): void {
    this.reset();
    this.consoleSession.dispose();
  }

  private reset(): void {
    this.runtime?.dispose();
    this.runtime = null;
    this.consoleSession.clear();
  }
}
