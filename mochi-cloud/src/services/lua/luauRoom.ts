// VM adapter for published rooms. Keep the existing event allowlist, server
// services, player data bindings and simulation clock as the only host APIs.
import {
  Lua, LuaFunction, LuaTable as VmTable, LuaUserdata, intoLua, type LuaCallbackArgument
} from '@luau-rs/luau';
import type { LuaInterpreter, LuaInterpreterOptions } from './luaInterpreter';
import { LuaRuntimeError, LuaTable, MultiValue, expandValues, type LuaValue } from './luaValues';

const bindings = `print state network room game time clock Players task RunService HttpService
  TweenService TweenInfo Enum DataStoreService BillingService MarketplaceService
  MessagingService TeleportService Workspace workspace`.split(/\s+/);

class HostTable {
  constructor(readonly target: LuaTable) {}
}

class ScriptTable {
  constructor(readonly target: WeakRef<LuaTable>) {}
}

function installBindings(lua: Lua, interpreter: LuaInterpreter) {
  lua.registerUserdata(HostTable, {});
  lua.registerUserdata(ScriptTable, {});
  const owners = lua.createTable();
  owners.metatable = lua.createTable({ __mode: 'k' });
  const tables = new WeakMap<LuaTable, VmTable>();
  const functions = new WeakMap<object, LuaFunction>();

  function fromVm(value: LuaCallbackArgument, level = 0): LuaValue {
    if (value instanceof LuaFunction) {
      const fn = {
        kind: 'lua' as const, params: [], body: [], env: interpreter.globals,
        invokeVm(args: LuaValue[]) {
          try {
            return new MultiValue(value.call(...args.map(toVm)).map(v => fromVm(v)));
          } catch (error) {
            const text = error instanceof Error ? error.message : String(error);
            throw new LuaRuntimeError(text.replace(/^runtime error: Room:\d+: /, ''));
          }
        }
      };
      functions.set(fn, value);
      return fn;
    }
    if (value instanceof VmTable) {
      const ref = owners.rawGet(value);
      if (ref instanceof LuaUserdata && ref.value instanceof HostTable) return ref.value.target;
      if (level >= 32) throw new LuaRuntimeError('Server table nesting limit exceeded');
      const existing = ref instanceof LuaUserdata && ref.value instanceof ScriptTable
        ? ref.value.target.deref() : undefined;
      const table = existing ?? new LuaTable();
      table.onWrite = undefined;
      table.clear();
      for (const [key, item] of value.entries()) {
        interpreter.tick();
        if (typeof key === 'number' || typeof key === 'string') table.set(key, fromVm(item, level + 1));
      }
      if (!existing) owners.rawSet(value, lua.createUserdata(new ScriptTable(new WeakRef(table))));
      tables.set(table, value);
      table.onWrite = (key, item) => value.rawSet(key, toVm(item));
      return table;
    }
    if (value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number') {
      return value;
    }
    throw new LuaRuntimeError('Unsupported server payload value');
  }

  function toVm(value: LuaValue): LuaCallbackArgument {
    if (value === null || typeof value !== 'object') return value;
    if (value instanceof LuaTable) {
      const known = tables.get(value);
      if (known) return known;
      const table = lua.createTable();
      tables.set(value, table);
      const keys = value.keys();
      // Only service objects need stable self identity. Ordinary data is read
      // back from the VM to reflect changes made by the script.
      if (keys.some(key => {
        const item = value.get(key);
        return item && typeof item === 'object' && 'kind' in item;
      })) {
        owners.rawSet(table, lua.createUserdata(new HostTable(value)));
        value.onWrite = (key, item) => table.rawSet(key, toVm(item));
      }
      for (const key of keys) table.rawSet(key, toVm(value.get(key)));
      return table;
    }
    const existing = functions.get(value);
    if (existing) return existing;
    const fn = lua.createFunction((...args) => {
      interpreter.tick();
      const result = interpreter.invoke(value, args.map(v => fromVm(v)), 'server binding');
      return intoLua.multiple(...expandValues(result).map(toVm));
    });
    functions.set(value, fn);
    return fn;
  }
  for (const name of bindings) lua.globals.set(name, toVm(interpreter.globals.get(name)));
}

// Keep lastError() and the server's plain error text for existing pcall users.
const prelude = `
local protected, last = pcall, nil
function lastError() return last end
function pcall(...)
  local results = table.pack(protected(...))
  if not results[1] and type(results[2]) == "userdata" then results[2] = tostring(results[2]) end
  if not results[1] and type(results[2]) == "string" then
    results[2] = string.gsub(results[2], "^Room:%d+: ", "")
  end
  last = if results[1] then nil else results[2]
  return table.unpack(results, 1, results.n)
end
`;

export async function runRoomLuau(
  code: string, interpreter: LuaInterpreter, options: LuaInterpreterOptions, current: () => boolean
) {
  try {
    const lua = await Lua.create({
      sandbox: true, memory: { limitBytes: 16 * 1024 * 1024 },
      libraries: ['base', 'table', 'string', 'math', 'coroutine', 'utf8', 'bit32', 'buffer', 'vector']
    });
    if (!current()) return { ok: false, error: 'Room script superseded' };
    installBindings(lua, interpreter);
    lua.execute(prelude, { name: '@RoomAPI' });
    const maxDepth = options.maxDepth ?? 48;
    lua.setInterruptHooks({
      execution() {
        interpreter.tick();
        if (lua.inspectStack(maxDepth)) throw new LuaRuntimeError('call depth limit exceeded');
      },
      pattern: () => interpreter.tick()
    });
    lua.execute(code, { name: '@Room' });
    return { ok: true };
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    const line = /Room:(\d+):/.exec(text)?.[1];
    const hint = text.includes('attempt to index') ? ' (non-table)'
      : text.includes('attempt to call') ? ' (not a function)' : '';
    return { ok: false, error: (line ? `line ${line}: ` : '') + text + hint };
  }
}
