// Value capture, interpolation and SmoothDamp for server Lua tables. Tweens
// clone their starting values so two tweens can never share a mutable table.

import { dampScalar } from './luaEasing';
import { LuaTable, type LuaValue } from './luaValues';

export function cloneLuaValue(value: LuaValue): LuaValue {
  if (!(value instanceof LuaTable)) return value;
  const copy = new LuaTable();
  for (const key of value.keys()) copy.set(key, cloneLuaValue(value.get(key)));
  return copy;
}

export function lerpLuaValue(from: LuaValue, to: LuaValue, alpha: number): LuaValue {
  if (typeof from === 'number' && typeof to === 'number') return from + (to - from) * alpha;
  if (from instanceof LuaTable && to instanceof LuaTable) {
    const out = new LuaTable();
    for (const key of from.keys()) {
      const target = to.get(key);
      out.set(key, target === null ? cloneLuaValue(from.get(key)) : lerpLuaValue(from.get(key), target, alpha));
    }
    return out;
  }
  return alpha >= 0.5 ? cloneLuaValue(to) : cloneLuaValue(from);
}

function numberAt(value: LuaValue, key: string | number, fallback = 0): number {
  const raw = value instanceof LuaTable ? value.get(key) : null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Numbers and {x,y,z} / array-style vectors are dampable on the server. */
export function smoothDampLua(
  current: LuaValue,
  target: LuaValue,
  velocity: LuaValue,
  smoothTime: number,
  maxSpeed: number,
  dt: number
): LuaValue[] {
  if (typeof current === 'number') {
    const [value, nextVelocity] = dampScalar(
      current,
      typeof target === 'number' ? target : current,
      Number(velocity) || 0,
      smoothTime,
      maxSpeed,
      dt
    );
    return [value, nextVelocity];
  }
  if (!(current instanceof LuaTable)) return [cloneLuaValue(current), 0];
  const keys: Array<string | number> = ['x', 'y', 'z', 1, 2, 3];
  const value = new LuaTable();
  const nextVelocity = new LuaTable();
  for (const key of keys) {
    if (current.get(key) === null) continue;
    const [part, speed] = dampScalar(
      numberAt(current, key),
      numberAt(target, key, numberAt(current, key)),
      numberAt(velocity, key),
      smoothTime,
      maxSpeed,
      dt
    );
    value.set(key, part);
    nextVelocity.set(key, speed);
  }
  return [value, nextVelocity];
}
