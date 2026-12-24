// OrderedDataStore Lua binding: numeric scores sorted for leaderboards, backed
// by the room's preloaded ordered cache so every shard sees the same board.

import { LuaRuntimeError, LuaTable, nativeFn, type LuaValue } from './luaValues';
import type { ServerPlatformHost } from './luaPlatformServices';
import { assertKey, assertStoreName, buildPage, clampPageSize, stripSelf } from './luaDataStoreHelpers';

export function createOrderedStore(host: ServerPlatformHost, storeNameArg: LuaValue | undefined): LuaTable {
  const storeName = assertStoreName(storeNameArg, 'OrderedDataStore name');
  const store = new LuaTable();
  const args = (raw: LuaValue[]) => stripSelf(store, raw);
  store.set('Name', storeName);

  store.set('SetAsync', nativeFn('OrderedDataStore.SetAsync', (raw) => {
    const a = args(raw);
    const key = assertKey(a[0]);
    const value = Number(a[1] ?? 0);
    if (!Number.isFinite(value)) throw new LuaRuntimeError('OrderedDataStore:SetAsync value must be a number');
    const score = Math.trunc(value);
    host.orderedSet?.(storeName, key, score);
    return score;
  }));

  store.set('IncrementAsync', nativeFn('OrderedDataStore.IncrementAsync', (raw) => {
    const a = args(raw);
    const key = assertKey(a[0]);
    const delta = Number(a[1] ?? 1);
    if (!Number.isFinite(delta)) throw new LuaRuntimeError('OrderedDataStore:IncrementAsync delta must be a number');
    return host.orderedIncrement?.(storeName, key, Math.trunc(delta)) ?? Math.trunc(delta);
  }));

  store.set('GetAsync', nativeFn('OrderedDataStore.GetAsync', (raw) => {
    const key = assertKey(args(raw)[0]);
    return host.orderedGet?.(storeName, key) ?? null;
  }));

  store.set('RemoveAsync', nativeFn('OrderedDataStore.RemoveAsync', (raw) => {
    const key = assertKey(args(raw)[0]);
    return host.orderedRemove?.(storeName, key) ?? null;
  }));

  store.set('GetSortedAsync', nativeFn('OrderedDataStore.GetSortedAsync', (raw) => {
    const a = args(raw);
    const ascending = Boolean(a[0]);
    const pageSize = clampPageSize(a[1]);
    const min = typeof a[2] === 'number' && Number.isFinite(a[2]) ? a[2] : undefined;
    const max = typeof a[3] === 'number' && Number.isFinite(a[3]) ? a[3] : undefined;
    const entries = host.orderedGetSorted?.(storeName, ascending, pageSize, min, max) ?? [];
    return buildPage(entries, 'OrderedDataStorePages');
  }));

  return store;
}
