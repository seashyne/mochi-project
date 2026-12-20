// Player table handed to Lua. `player.data` is bound to this player, so a
// script cannot read or write another player's data by accident.

import { LuaTable, nativeFn, toJS } from './luaValues';
import type { ServerLuaCallbacks, ServerPlayer } from '../serverLua';

export function buildPlayerTable(player: ServerPlayer, callbacks: ServerLuaCallbacks): LuaTable {
  const table = LuaTable.fromJS(player) as LuaTable;
  const data = new LuaTable();

  data.set('get', nativeFn('player.data.get', (args) => {
    const key = String(args[0] ?? '');
    return LuaTable.fromJS(callbacks.onPlayerDataGet(player.id, key));
  }));
  data.set('set', nativeFn('player.data.set', (args) => {
    const key = String(args[0] ?? '');
    callbacks.onPlayerDataSet(player.id, key, toJS(args[1] ?? null));
    return null;
  }));
  data.set('increment', nativeFn('player.data.increment', (args) => {
    const key = String(args[0] ?? '');
    const delta = Number(args[1] ?? 1);
    const current = Number(callbacks.onPlayerDataGet(player.id, key) ?? 0) || 0;
    const next = current + (Number.isFinite(delta) ? delta : 0);
    callbacks.onPlayerDataSet(player.id, key, next);
    return next;
  }));

  table.set('data', data);
  return table;
}
