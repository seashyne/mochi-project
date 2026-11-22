// Luau stdlib extensions for the mochi-cloud server Lua sandbox:
// typeof, table.find/clone/clear/freeze/isfrozen/create, math.clamp/round/sign, string.split.

import type { LuaInterpreter } from './luaInterpreter';
import { LuaRuntimeError, LuaTable, display, nativeFn, type LuaValue } from './luaValues';

function expectTable(value: LuaValue | undefined, label: string): LuaTable {
  if (!(value instanceof LuaTable)) throw new LuaRuntimeError(`${label} expects a table`);
  return value;
}

export function installLuauStdlib(
  interpreter: LuaInterpreter,
  mathTable: LuaTable,
  stringTable: LuaTable,
  tableLib: LuaTable
): void {
  interpreter.setGlobal(
    'typeof',
    nativeFn('typeof', (args) => {
      const value = args[0];
      if (value === null || value === undefined) return 'nil';
      if (typeof value === 'string') return 'string';
      if (typeof value === 'number') return 'number';
      if (typeof value === 'boolean') return 'boolean';
      if (value instanceof LuaTable) {
        if (typeof value.get('x') === 'number' && typeof value.get('y') === 'number') {
          return typeof value.get('z') === 'number' ? 'Vector3' : 'Vector2';
        }
        return 'table';
      }
      return 'function';
    })
  );

  mathTable.set('clamp', nativeFn('math.clamp', (a) => {
    const x = Number(a[0] ?? 0);
    const lo = Number(a[1] ?? 0);
    const hi = Number(a[2] ?? 0);
    return Math.min(hi, Math.max(lo, x));
  }));
  mathTable.set('round', nativeFn('math.round', (a) => {
    const x = Number(a[0] ?? 0);
    return x >= 0 ? Math.floor(x + 0.5) : Math.ceil(x - 0.5);
  }));
  mathTable.set('sign', nativeFn('math.sign', (a) => {
    const x = Number(a[0] ?? 0);
    return x > 0 ? 1 : x < 0 ? -1 : 0;
  }));

  stringTable.set('split', nativeFn('string.split', (a) => {
    const text = display(a[0] ?? '');
    const sep = a[1] === undefined || a[1] === null ? ',' : display(a[1]);
    const parts = sep === '' ? [...text] : text.split(sep);
    const out = new LuaTable();
    parts.forEach((part, idx) => out.set(idx + 1, part));
    return out;
  }));

  tableLib.set('find', nativeFn('table.find', (a) => {
    const target = expectTable(a[0], 'table.find');
    const needle = a[1] ?? null;
    const start = Math.max(1, Math.trunc(Number(a[2] ?? 1)));
    const len = target.length();
    for (let i = start; i <= len; i += 1) {
      if (target.get(i) === needle) return i;
    }
    return null;
  }));
  tableLib.set('clone', nativeFn('table.clone', (a) => expectTable(a[0], 'table.clone').clone()));
  tableLib.set('clear', nativeFn('table.clear', (a) => {
    expectTable(a[0], 'table.clear').clear();
    return null;
  }));
  tableLib.set('freeze', nativeFn('table.freeze', (a) => expectTable(a[0], 'table.freeze').freeze()));
  tableLib.set('isfrozen', nativeFn('table.isfrozen', (a) =>
    a[0] instanceof LuaTable ? a[0].isFrozen() : false
  ));
  tableLib.set('create', nativeFn('table.create', (a) => {
    const count = Math.max(0, Math.min(10000, Math.floor(Number(a[0] ?? 0))));
    const fill = a[1] ?? null;
    const out = new LuaTable();
    if (fill !== null) {
      for (let i = 1; i <= count; i += 1) out.set(i, fill);
    }
    return out;
  }));
}
