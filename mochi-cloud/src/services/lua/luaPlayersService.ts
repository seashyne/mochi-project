// Players service for authoritative server scripts: player lookup, listing,
// and join/leave signals fired from ServerLuaRuntime lifecycle hooks. Player
// tables are built by the runtime, so `player.data` stays bound to that player.

import type { LuaInterpreter } from './luaInterpreter';
import { LuaTable, nativeFn } from './luaValues';
import { createServerSignal, type LuaInvoker } from './luaSignal';

export interface ServerPlayerSignals {
  table: LuaTable;
  fireAdded: (player: LuaTable) => void;
  fireRemoving: (player: LuaTable) => void;
}

export function installServerPlayersService(
  interpreter: LuaInterpreter,
  getPlayers: () => LuaTable[],
  invoke: LuaInvoker,
  onError: (message: string) => void
): ServerPlayerSignals {
  const players = new LuaTable();
  const added = createServerSignal('Players.PlayerAdded', invoke, onError);
  const removing = createServerSignal('Players.PlayerRemoving', invoke, onError);
  players.set('Name', 'Players');
  players.set('ClassName', 'Players');
  players.set('PlayerAdded', added.table);
  players.set('PlayerRemoving', removing.table);

  players.set('GetPlayers', nativeFn('Players.GetPlayers', () => {
    const out = new LuaTable();
    getPlayers().forEach((player, index) => out.set(index + 1, player));
    return out;
  }));
  players.set('GetPlayerByUserId', nativeFn('Players.GetPlayerByUserId', (raw) => {
    const args = raw[0] === players ? raw.slice(1) : raw;
    const id = String(args[0] ?? '');
    return getPlayers().find((player) => String(player.get('id') ?? '') === id) ?? null;
  }));
  players.set('GetPlayerByName', nativeFn('Players.GetPlayerByName', (raw) => {
    const args = raw[0] === players ? raw.slice(1) : raw;
    const name = String(args[0] ?? '').toLowerCase();
    return getPlayers().find((player) => String(player.get('username') ?? '').toLowerCase() === name) ?? null;
  }));

  interpreter.setGlobal('Players', players);
  return {
    table: players,
    fireAdded: (player) => added.fire([player]),
    fireRemoving: (player) => removing.fire([player])
  };
}
