// Connect/Disconnect signals for authoritative server runtime services.

import { LuaTable, nativeFn, type LuaValue } from './luaValues';

export type LuaInvoker = (fn: LuaValue, args: LuaValue[], label: string) => void;

export interface ServerSignal {
  table: LuaTable;
  /** Number of live (not yet disconnected) handlers. */
  listenerCount: number;
  fire: (args: LuaValue[]) => void;
}

export function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function isCallable(value: LuaValue): boolean {
  return value !== null && typeof value === 'object' && 'kind' in value;
}

export function createServerSignal(
  label: string,
  invoke: LuaInvoker,
  onError: (message: string) => void
): ServerSignal {
  const entries: Array<{ fn: LuaValue; live: boolean }> = [];
  const table = new LuaTable();
  let listeners = 0;

  table.set('Connect', nativeFn(`${label}.Connect`, (raw) => {
    const fn = raw.find(isCallable) ?? null;
    if (fn === null) return new LuaTable();
    const entry = { fn, live: true };
    entries.push(entry);
    listeners += 1;
    const connection = new LuaTable();
    connection.set('Disconnect', nativeFn(`${label}.Disconnect`, () => {
      entry.live = false;
      const index = entries.indexOf(entry);
      if (index >= 0) entries.splice(index, 1);
      listeners = entries.length;
      return null;
    }));
    return connection;
  }));

  return {
    table,
    get listenerCount() {
      return listeners;
    },
    fire(args) {
      // Copy first: a handler is allowed to disconnect itself or a neighbour.
      for (const entry of [...entries]) {
        if (!entry.live) continue;
        try {
          invoke(entry.fn, args, label);
        } catch (err) {
          onError(`${label} handler failed: ${messageOf(err)}`);
        }
      }
    }
  };
}
