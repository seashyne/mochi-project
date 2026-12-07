// Animation & agent API builders extracted from luaGlobals.ts to keep luaGlobals.ts <= 300 lines.

import type { RuntimeApiDeps } from './luaNodeApi';

/** `animation.*` drives the scene state graph. No-ops when the world ships none. */
export function createAnimationApi(deps: RuntimeApiDeps): Record<string, unknown> {
  const bridge = () => deps.animation;

  return {
    setParameter: (name: unknown, value: unknown) => {
      const target = bridge();
      if (!target) return;
      if (typeof value === 'number') target.setParameter(String(name), value);
      else target.setParameter(String(name), Boolean(value));
    },
    setBool: (name: unknown, value: unknown) => {
      bridge()?.setParameter(String(name), Boolean(value));
    },
    setNumber: (name: unknown, value: unknown) => {
      const numeric = Number(value);
      if (!Number.isFinite(numeric)) return;
      bridge()?.setParameter(String(name), numeric);
    },
    trigger: (name: unknown) => {
      bridge()?.trigger(String(name));
    },
    // wasmoon cannot return JS null (it probes .then) and a JS undefined yields
    // zero Lua values, which breaks `tostring(x)`. Empty string is the safe miss.
    getState: () => bridge()?.getState() ?? ''
  };
}

/** `agent.*` walks NPC objects. No-ops when the runtime has no agent support. */
export function createAgentApi(deps: RuntimeApiDeps): Record<string, unknown> {
  const bridge = () => deps.agents;
  const key = (value: unknown) => String(value ?? '');

  return {
    moveTo: (id: unknown, x: unknown, z: unknown, speed?: unknown) => {
      const targetX = Number(x);
      const targetZ = Number(z);
      if (!Number.isFinite(targetX) || !Number.isFinite(targetZ)) return false;
      const started = bridge()?.moveTo(key(id), targetX, targetZ, Number(speed)) ?? false;
      deps.log(
        'info',
        `[Nav] agent "${key(id)}" moveTo(${targetX}, ${targetZ}) ${started ? 'started' : 'unreachable'}`,
        'agent'
      );
      return started;
    },
    stop: (id: unknown) => bridge()?.stop(key(id)),
    isMoving: (id: unknown) => bridge()?.isMoving(key(id)) ?? false,
    // wasmoon cannot return null and undefined yields zero Lua values, so the
    // origin is the documented miss value; `agent.isMoving` is the real check.
    position: (id: unknown) => bridge()?.position(key(id)) ?? { x: 0, y: 0, z: 0 }
  };
}
