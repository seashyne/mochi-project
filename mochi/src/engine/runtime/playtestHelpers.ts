// Helpers extracted from PlaytestRuntime to keep runtime orchestration within the SRP ceiling.

import type { EnvironmentState } from '../environment/environmentTypes';
import { PhysicsWorld, RigidBody } from '../physics';
import type { SceneEnvironment } from '../environment/SceneEnvironment';
import type { RuntimeApiDeps } from './luaNodeApi';
import type { RuntimeWorld } from './objectRegistry';
import { ScriptContext } from './scriptContext';
import type { SessionConsole } from './sessionConsole';

const FLOOR_ID = 'runtime_floor';

export function addPlaytestFloorBody(physics: PhysicsWorld): void {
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
