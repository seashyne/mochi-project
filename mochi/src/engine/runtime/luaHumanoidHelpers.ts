// Character, HumanoidRootPart, and extended Humanoid signal/state helpers for Lua scripts.
// Extracted from luaPlayerApi.ts so both files stay well below the 300-line ceiling.

import { makeCFrameValue, readCFrameValue } from './cframeBridge';
import type { RuntimeApiDeps } from './luaNodeApi';
import { defineAlias } from './luaProxyUtils';
import { toVec3, type RuntimeVec3 } from './types';

const IDENTITY_MAT = [1, 0, 0, 0, 1, 0, 0, 0, 1];

export function createArgSignal<TArgs extends unknown[]>(
  label: string,
  log: (level: 'info' | 'warn' | 'error', message: string) => void
): { signal: Record<string, unknown>; fire: (...args: TArgs) => void } {
  const handlers = new Set<(...args: TArgs) => void>();
  const signal: Record<string, unknown> = {};

  signal.Connect = (...raw: unknown[]) => {
    const handler = raw.find((v) => typeof v === 'function') as ((...args: TArgs) => void) | undefined;
    if (!handler) return { Disconnect: () => undefined };
    handlers.add(handler);
    return { Disconnect: () => handlers.delete(handler) };
  };

  const fire = (...args: TArgs) => {
    for (const handler of [...handlers]) {
      try {
        handler(...args);
      } catch (err) {
        log('error', `${label} handler failed: ${(err as Error)?.message ?? err}`);
      }
    }
  };

  Object.defineProperty(signal, 'fire', { value: fire, enumerable: false });
  return { signal, fire };
}

function makeCharacterCFrame(pos: RuntimeVec3): unknown {
  return makeCFrameValue(pos, IDENTITY_MAT) ?? {
    x: pos.x,
    y: pos.y,
    z: pos.z,
    Position: { x: pos.x, y: pos.y, z: pos.z }
  };
}

function extractTargetVec3(raw: unknown): RuntimeVec3 | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsedCf = readCFrameValue(raw);
  if (parsedCf) return parsedCf.position;
  const obj = raw as Record<string, unknown>;
  if (obj.Position && typeof obj.Position === 'object') {
    return toVec3(obj.Position);
  }
  if ('x' in obj || 'X' in obj) {
    return toVec3(obj);
  }
  return null;
}

export function createHumanoidRootPartProxy(deps: RuntimeApiDeps): Record<string, unknown> {
  const hrp: Record<string, unknown> = {};
  let lastVel: RuntimeVec3 = { x: 0, y: 0, z: 0 };

  defineAlias(hrp, ['Name', 'name'], () => 'HumanoidRootPart', () => undefined);
  defineAlias(hrp, ['ClassName', 'className'], () => 'Part', () => undefined);
  defineAlias(hrp, ['Position', 'position'], () => deps.player.getPosition(), (val) => {
    const v = toVec3(val);
    deps.player.setPosition(v.x, v.y, v.z);
  });
  defineAlias(
    hrp,
    ['CFrame', 'cframe'],
    () => makeCharacterCFrame(deps.player.getPosition()),
    (val) => {
      const target = extractTargetVec3(val);
      if (target) deps.player.setPosition(target.x, target.y, target.z);
    }
  );
  defineAlias(
    hrp,
    ['Velocity', 'velocity', 'AssemblyLinearVelocity'],
    () => ({ ...lastVel }),
    (val) => {
      const v = toVec3(val);
      lastVel = { x: v.x, y: v.y, z: v.z };
      deps.player.setVelocity(v.x, v.y, v.z);
    }
  );
  defineAlias(hrp, ['Size', 'size'], () => ({ x: 1, y: 2, z: 1 }), () => undefined);
  defineAlias(hrp, ['Anchored', 'anchored'], () => false, () => undefined);
  defineAlias(hrp, ['CanCollide', 'canCollide'], () => true, () => undefined);

  const afterHrp = (args: unknown[]): unknown[] => (args[0] === hrp ? args.slice(1) : args);
  hrp.IsA = (...raw: unknown[]) => {
    const cls = String(afterHrp(raw)[0] ?? '').toLowerCase();
    return cls === 'part' || cls === 'basepart' || cls === 'pvinstance' || cls === 'instance';
  };
  hrp.GetPivot = () => makeCharacterCFrame(deps.player.getPosition());
  hrp.PivotTo = (...raw: unknown[]) => {
    const target = extractTargetVec3(afterHrp(raw)[0]);
    if (target) deps.player.setPosition(target.x, target.y, target.z);
  };
  return hrp;
}

export function attachExtendedCharacterAndHumanoid(
  character: Record<string, unknown>,
  humanoid: Record<string, unknown>,
  hrp: Record<string, unknown>,
  deps: RuntimeApiDeps
): { pollExtendedSignals: (currentHealth: number) => void; notifyMoveStarted: () => void } {
  const healthChanged = createArgSignal<[number]>('HealthChanged', deps.log);
  const moveToFinished = createArgSignal<[boolean]>('MoveToFinished', deps.log);
  const running = createArgSignal<[number]>('Running', deps.log);

  humanoid.HealthChanged = healthChanged.signal;
  humanoid.MoveToFinished = moveToFinished.signal;
  humanoid.Running = running.signal;

  let humanoidState = 'Running';
  let useJumpPower = true;
  let jumpHeight = 7.2;

  defineAlias(humanoid, ['UseJumpPower', 'useJumpPower'], () => useJumpPower, (v) => {
    useJumpPower = Boolean(v);
  });
  defineAlias(humanoid, ['JumpHeight', 'jumpHeight'], () => jumpHeight, (v) => {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) {
      jumpHeight = n;
      deps.player.setJumpVelocity?.(Math.sqrt(2 * 18 * n));
    }
  });
  defineAlias(humanoid, ['ClassName', 'className'], () => 'Humanoid', () => undefined);
  defineAlias(humanoid, ['Name', 'name'], () => 'Humanoid', () => undefined);

  const afterHum = (args: unknown[]): unknown[] => (args[0] === humanoid ? args.slice(1) : args);
  humanoid.GetState = () => humanoidState;
  humanoid.ChangeState = (...raw: unknown[]) => {
    const next = afterHum(raw)[0];
    if (typeof next === 'string' && next.length > 0) humanoidState = next;
  };
  humanoid.IsA = (...raw: unknown[]) => {
    const cls = String(afterHum(raw)[0] ?? '').toLowerCase();
    return cls === 'humanoid' || cls === 'instance';
  };

  defineAlias(character, ['HumanoidRootPart'], () => hrp, () => undefined);
  defineAlias(character, ['PrimaryPart', 'primaryPart'], () => hrp, () => undefined);
  defineAlias(character, ['ClassName', 'className'], () => 'Model', () => undefined);

  const afterChar = (args: unknown[]): unknown[] => (args[0] === character ? args.slice(1) : args);
  const resolveChild = (query: unknown): unknown => {
    const q = String(query ?? '').toLowerCase();
    return q === 'humanoid' ? humanoid : undefined;
  };

  character.FindFirstChild = (...args: unknown[]) => resolveChild(afterChar(args)[0]);
  character.FindFirstChildOfClass = (...args: unknown[]) => resolveChild(afterChar(args)[0]);
  character.WaitForChild = (...args: unknown[]) => resolveChild(afterChar(args)[0]);
  character.GetChildren = () => [humanoid, hrp];
  character.GetDescendants = () => [humanoid, hrp];
  character.IsA = (...raw: unknown[]) => {
    const cls = String(afterChar(raw)[0] ?? '').toLowerCase();
    return cls === 'model' || cls === 'pvinstance' || cls === 'instance';
  };
  character.GetPivot = () => makeCharacterCFrame(deps.player.getPosition());
  character.PivotTo = (...raw: unknown[]) => {
    const target = extractTargetVec3(afterChar(raw)[0]);
    if (target) deps.player.setPosition(target.x, target.y, target.z);
  };
  character.MoveTo = (...raw: unknown[]) => {
    const target = extractTargetVec3(afterChar(raw)[0]);
    if (target) deps.player.setPosition(target.x, target.y, target.z);
  };

  let prevHealth: number | null = null;
  let wasNavigating = false;

  const pollExtendedSignals = (hp: number): void => {
    if (prevHealth === null) {
      prevHealth = hp;
    } else if (hp !== prevHealth) {
      prevHealth = hp;
      healthChanged.fire(hp);
    }
    const navActive = deps.navigation?.isMoving() ?? false;
    if (wasNavigating && !navActive) {
      wasNavigating = false;
      moveToFinished.fire(deps.navigation?.reachedGoal?.() ?? true);
    } else {
      wasNavigating = navActive;
    }
  };

  return {
    pollExtendedSignals,
    notifyMoveStarted: () => {
      wasNavigating = true;
    }
  };
}
