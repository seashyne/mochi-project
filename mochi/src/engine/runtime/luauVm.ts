// Loaded on demand by both Studio and Player. Keep each script's globals, live
// object identities, module cache and coroutines in its own sandbox.
import { Lua, LuaFunction, LuaTable, LuaUserdata, LuaValue, type LuaCallbackArgument } from '@luau-rs/luau';

import { dynamicLuaFields } from './luaProxyUtils';

type RecordValue = Record<string, unknown>;
class HostRef {
  constructor(readonly object: RecordValue) {}
}

export type LuauVm = Awaited<ReturnType<typeof createLuauVm>>;

export async function createLuauVm(code: string, name: string) {
  const lua = await Lua.create({ sandbox: true, memory: { limitBytes: 32 * 1024 * 1024 } });
  let closed = false;
  let depth = 0;
  let deadline = 0;
  let interrupts = 0;
  function checkTime() {
    if (++interrupts % 256 === 0 && performance.now() > deadline) throw new Error('Luau execution timeout');
  }
  lua.setInterruptHooks({ execution: checkTime, pattern: checkTime });
  function run<T>(fn: () => T): T {
    if (!depth) deadline = performance.now() + 500;
    depth++;
    try { return fn(); } finally { depth--; }
  }

  lua.registerUserdata(HostRef, {});
  const owners = lua.createTable();
  owners.metatable = lua.createTable({ __mode: 'k' });
  const values = new WeakMap<object, LuaValue>();
  function owner(table: LuaTable): RecordValue | undefined {
    const ref = owners.rawGet(table);
    if (ref instanceof LuaUserdata && ref.value instanceof HostRef) return ref.value.object;
  }

  // Keep Lua callbacks callable from the frame loop, signals and async remotes.
  // A per-conversion table preserves cycles without rooting the script's data.
  function fromLua(value: LuaCallbackArgument, seen?: LuaTable, objects: unknown[] = [], level = 0): unknown {
    if (value instanceof LuaFunction) {
      const callback = (...args: unknown[]) => {
        if (closed) return;
        return run(() => fromLua(value.call(...args.map(arg => toLua(arg)))[0] ?? null));
      };
      values.set(callback, value);
      return callback;
    }
    if (!(value instanceof LuaTable)) return value;
    const host = owner(value);
    if (host) return host;
    seen ??= lua.createTable();
    const index = seen.rawGet(value);
    if (typeof index === 'number') return objects[index];
    if (level > 48) throw new Error('Table nesting limit exceeded');
    const entries = value.entries();
    const array = entries.length > 0 && entries.every(([key]) =>
      typeof key === 'number' && Number.isInteger(key) && key > 0 && key <= entries.length);
    const result: RecordValue = array ? [] : Object.create(null);
    seen.rawSet(value, objects.push(result) - 1);
    values.set(result, value);
    for (const [key, item] of entries) {
      if (typeof key !== 'number' && typeof key !== 'string') continue;
      result[String(array ? Number(key) - 1 : key)] = fromLua(item, seen, objects, level + 1);
    }
    return result;
  }

  // Only expose the API's own fields. A Lua table proxy allows colon calls to
  // suspend in Lua (notably WaitForChild) without crossing a JS call frame.
  const transforms = new WeakSet<object>();
  const proxyMeta = lua.createTable({
    __metatable: 'locked',
    __index: lua.createFunction((table, key) => {
      if (!(table instanceof LuaTable) || typeof key !== 'string') return null;
      const host = owner(table);
      if (!host) return null;
      if (dynamicLuaFields.has(host)) {
        if (key.startsWith('__') || key in Object.prototype) return null;
        return toLua(host[key], host);
      }
      if (host.__mochi_waitable && key === 'WaitForChild') return lua.globals.get('__mochi_wait_child');
      const field = key === '__mochi_find_direct' ? 'WaitForChild' : key;
      if (!Object.prototype.hasOwnProperty.call(host, field)) return null;
      const item = host[field];
      if (item && typeof item === 'object' && /^(position|rotation|size|scale)$/i.test(field)) {
        transforms.add(item);
      }
      return toLua(item, host);
    }),
    __newindex: lua.createFunction((table, key, value) => {
      if (!(table instanceof LuaTable) || typeof key !== 'string') return;
      const host = owner(table);
      if (!host) return;
      const descriptor = Object.getOwnPropertyDescriptor(host, key);
      if (dynamicLuaFields.has(host) && !key.startsWith('__') && !(key in Object.prototype)) {
        host[key] = fromLua(value);
      } else if (transforms.has(host) && /^[xyz]$/.test(key)) {
        host[key] = Number(value) || 0;
      } else if (descriptor?.set) descriptor.set.call(host, fromLua(value));
      else if (!descriptor || descriptor.writable) table.rawSet(key, value);
    })
  });

  function toLua(value: unknown, receiver?: RecordValue): LuaCallbackArgument {
    if (value == null) return null;
    if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') return value;
    if (value instanceof LuaValue || value instanceof Uint8Array) return value;
    if (typeof value !== 'object' && typeof value !== 'function') return null;
    const known = values.get(value);
    if (known) return known;
    if (typeof value === 'function') {
      const fn = lua.createFunction((...args) => {
        if (closed) return null;
        if (receiver && args[0] instanceof LuaTable && owner(args[0]) === receiver) args.shift();
        return toLua(value.apply(receiver, args.map(arg => fromLua(arg))));
      });
      values.set(value, fn);
      return fn;
    }
    const table = lua.createTable();
    const fields = Object.getOwnPropertyDescriptors(value);
    if (dynamicLuaFields.has(value) || transforms.has(value) ||
        (!Array.isArray(value) && Object.values(fields).some(d => d.get || d.set || typeof d.value === 'function'))) {
      values.set(value, table);
      owners.rawSet(table, lua.createUserdata(new HostRef(value as RecordValue)));
      table.metatable = proxyMeta;
    } else if (Array.isArray(value)) {
      value.forEach((item, i) => table.rawSet(i + 1, toLua(item)));
    } else {
      for (const [key, item] of Object.entries(value)) table.rawSet(key, toLua(item));
    }
    return table;
  }

  // Compile only sources resolved by the place's ModuleScript registry.
  function moduleResolver(resolve: (target: unknown) => RecordValue | undefined) {
    const compiled = new Map<unknown, LuaTable>();
    return lua.createFunction(target => {
      const info = resolve(fromLua(target));
      if (!info) return null;
      const cached = compiled.get(info.id);
      if (cached) return cached;
      const result = lua.createTable({ id: String(info.id), name: String(info.name) });
      try {
        result.rawSet('factory', lua.load(String(info.source), { name: '@' + info.name }));
        result.readonly = true;
        compiled.set(info.id, result);
      } catch (error) {
        result.rawSet('compileError', String(error));
      }
      return result;
    });
  }

  lua.globals.set('__mochi_entry', lua.load(code, { name: '@' + name }));
  return {
    global: {
      set(key: string, value: unknown) {
        lua.globals.set(key, key === '__mochi_resolve_module'
          ? moduleResolver(value as Parameters<typeof moduleResolver>[0]) : toLua(value));
      },
      get(key: string) { return fromLua(lua.globals.get(key)); },
      close() { closed = true; owners.clear(); }
    },
    doString(prelude: string) { run(() => lua.execute(prelude, { name: '@Mochi' })); }
  };
}
