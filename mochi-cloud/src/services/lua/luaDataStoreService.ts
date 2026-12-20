// DataStoreService for server Lua: named KV stores with scopes, atomic
// UpdateAsync, key listing and automatic version history, plus the `game`
// global so scripts can use Roblox-style `game:GetService("DataStoreService")`.

import type { LuaInterpreter } from './luaInterpreter';
import { LuaRuntimeError, LuaTable, nativeFn, firstValue, toJS, type LuaValue } from './luaValues';
import type { ServerPlatformHost } from './luaPlatformServices';
import {
  assertKey,
  assertScope,
  assertStoreName,
  buildPage,
  clampPageSize,
  stripSelf
} from './luaDataStoreHelpers';
import { createOrderedStore } from './luaOrderedDataStore';

function createStoreTable(
  interpreter: LuaInterpreter,
  host: ServerPlatformHost,
  storeName: string,
  scope: string
): LuaTable {
  const store = new LuaTable();
  const args = (raw: LuaValue[]) => stripSelf(store, raw);
  store.set('Name', storeName);
  store.set('Scope', scope);

  store.set('GetAsync', nativeFn('DataStore.GetAsync', (raw) => {
    const key = assertKey(args(raw)[0]);
    return LuaTable.fromJS(host.dataStoreGet?.(storeName, scope, key) ?? null);
  }));

  store.set('SetAsync', nativeFn('DataStore.SetAsync', (raw) => {
    const a = args(raw);
    const key = assertKey(a[0]);
    const value = a[1] ?? null;
    if (value === null) throw new LuaRuntimeError('DataStore:SetAsync cannot store nil; use RemoveAsync');
    const js = toJS(value);
    if (js === null) {
      throw new LuaRuntimeError('DataStore:SetAsync value must be a string, number, boolean or table');
    }
    return host.dataStoreSet?.(storeName, scope, key, js) ?? 1;
  }));

  store.set('UpdateAsync', nativeFn('DataStore.UpdateAsync', (raw) => {
    const a = args(raw);
    const key = assertKey(a[0]);
    const transform = a[1];
    if (!transform || typeof transform !== 'object' || !('kind' in transform)) {
      throw new LuaRuntimeError('DataStore:UpdateAsync expects a transform function');
    }
    const current = host.dataStoreGet?.(storeName, scope, key) ?? null;
    const result = firstValue(interpreter.invoke(transform, [LuaTable.fromJS(current)], 'UpdateAsync transform'));
    if (result === null) return null;
    const js = toJS(result);
    if (js === null) {
      throw new LuaRuntimeError('DataStore:UpdateAsync transform must return a value or nil');
    }
    host.dataStoreSet?.(storeName, scope, key, js);
    return LuaTable.fromJS(js);
  }));

  store.set('IncrementAsync', nativeFn('DataStore.IncrementAsync', (raw) => {
    const a = args(raw);
    const key = assertKey(a[0]);
    const delta = a[1] === undefined || a[1] === null ? 1 : Number(a[1]);
    if (!Number.isFinite(delta)) throw new LuaRuntimeError('DataStore:IncrementAsync delta must be a number');
    return host.dataStoreIncrement?.(storeName, scope, key, delta) ?? delta;
  }));

  store.set('RemoveAsync', nativeFn('DataStore.RemoveAsync', (raw) => {
    const key = assertKey(args(raw)[0]);
    return LuaTable.fromJS(host.dataStoreRemove?.(storeName, scope, key) ?? null);
  }));

  store.set('ListKeysAsync', nativeFn('DataStore.ListKeysAsync', (raw) => {
    const a = args(raw);
    const prefix = typeof a[0] === 'string' ? a[0] : '';
    const pageSize = clampPageSize(a[1]);
    const entries = host.dataStoreListKeys?.(storeName, scope, prefix, pageSize) ?? [];
    return buildPage(
      entries.map((entry) => ({ Key: entry.key, Scope: scope, Version: entry.version })),
      'DataStoreKeyPages'
    );
  }));

  store.set('GetVersionAsync', nativeFn('DataStore.GetVersionAsync', (raw) => {
    const a = args(raw);
    const key = assertKey(a[0]);
    const version = Math.trunc(Number(a[1] ?? 0));
    if (!Number.isFinite(version) || version < 1) {
      throw new LuaRuntimeError('DataStore:GetVersionAsync expects a positive version number');
    }
    return LuaTable.fromJS(host.dataStoreGetVersion?.(storeName, scope, key, version) ?? null);
  }));

  store.set('ListVersionsAsync', nativeFn('DataStore.ListVersionsAsync', (raw) => {
    const a = args(raw);
    const key = assertKey(a[0]);
    const limit = clampPageSize(a[1]);
    const versions = host.dataStoreListVersions?.(storeName, scope, key, limit) ?? [];
    return buildPage(
      versions.map((entry) => ({ Version: entry.version, CreatedTime: entry.createdAt, IsDeleted: entry.deleted })),
      'DataStoreVersionPages'
    );
  }));

  return store;
}

export function installDataStoreService(interpreter: LuaInterpreter, host: ServerPlatformHost): LuaTable {
  const service = new LuaTable();
  service.set('Name', 'DataStoreService');
  service.set('ClassName', 'DataStoreService');

  service.set('GetDataStore', nativeFn('DataStoreService.GetDataStore', (raw) => {
    const a = stripSelf(service, raw);
    const storeName = assertStoreName(a[0], 'DataStore name');
    return createStoreTable(interpreter, host, storeName, assertScope(a[1]));
  }));
  service.set('GetGlobalDataStore', nativeFn('DataStoreService.GetGlobalDataStore', (raw) => {
    stripSelf(service, raw);
    return createStoreTable(interpreter, host, 'global', '');
  }));
  service.set('GetOrderedDataStore', nativeFn('DataStoreService.GetOrderedDataStore', (raw) => {
    const a = stripSelf(service, raw);
    return createOrderedStore(host, a[0]);
  }));

  interpreter.setGlobal('DataStoreService', service);
  return service;
}

export function installGameServiceGlobal(
  interpreter: LuaInterpreter,
  services: Record<string, LuaTable>
): void {
  const game = new LuaTable();
  game.set('Name', 'game');
  game.set('ClassName', 'DataModel');
  const byLowerName = new Map(Object.entries(services).map(([name, service]) => [name.toLowerCase(), service]));
  game.set('GetService', nativeFn('game.GetService', (raw) => {
    const name = String(stripSelf(game, raw)[0] ?? '');
    const service = services[name] ?? byLowerName.get(name.toLowerCase());
    if (!service) throw new LuaRuntimeError(`'${name}' is not a valid Service name`);
    return service;
  }));
  interpreter.setGlobal('game', game);
}
