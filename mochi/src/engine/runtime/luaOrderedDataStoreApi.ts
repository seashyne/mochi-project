// Local OrderedDataStore emulation for Studio playtest: numeric scores sorted
// for leaderboards, persisted alongside the local KV stores.

import { assertDataStoreKey, assertDataStoreName, clampDataStorePageSize } from './luaDataStoreHelpers';

export interface LocalOrderedStoreOptions {
  table: () => Record<string, number>;
  persist: () => void;
  onOrderedSet?: (storeName: string, key: string, value: number) => void;
  onOrderedIncrement?: (storeName: string, key: string, delta: number) => void;
}

export function createLocalOrderedStore(
  storeNameArg: unknown,
  options: LocalOrderedStoreOptions
): Record<string, unknown> {
  const storeName = assertDataStoreName(storeNameArg, 'OrderedDataStore name');
  const store: Record<string, unknown> = {};
  const args = (raw: unknown[]): unknown[] => (raw[0] === store ? raw.slice(1) : raw);
  store.Name = storeName;

  store.SetAsync = (...raw: unknown[]) => {
    const a = args(raw);
    const key = assertDataStoreKey(a[0]);
    const value = Number(a[1] ?? 0);
    if (!Number.isFinite(value)) throw new Error('OrderedDataStore:SetAsync value must be a number');
    const score = Math.trunc(value);
    options.table()[key] = score;
    options.persist();
    options.onOrderedSet?.(storeName, key, score);
    return score;
  };

  store.IncrementAsync = (...raw: unknown[]) => {
    const a = args(raw);
    const key = assertDataStoreKey(a[0]);
    const delta = Number(a[1] ?? 1);
    if (!Number.isFinite(delta)) throw new Error('OrderedDataStore:IncrementAsync delta must be a number');
    const step = Math.trunc(delta);
    const next = (options.table()[key] ?? 0) + step;
    options.table()[key] = next;
    options.persist();
    options.onOrderedIncrement?.(storeName, key, step);
    return next;
  };

  store.GetAsync = (...raw: unknown[]) => {
    const key = assertDataStoreKey(args(raw)[0]);
    const value = options.table()[key];
    return typeof value === 'number' ? value : null;
  };

  store.RemoveAsync = (...raw: unknown[]) => {
    const key = assertDataStoreKey(args(raw)[0]);
    const previous = options.table()[key];
    if (typeof previous !== 'number') return null;
    delete options.table()[key];
    options.persist();
    return previous;
  };

  store.GetSortedAsync = (...raw: unknown[]) => {
    const a = args(raw);
    const ascending = Boolean(a[0]);
    const pageSize = clampDataStorePageSize(a[1]);
    const min = typeof a[2] === 'number' && Number.isFinite(a[2]) ? a[2] : undefined;
    const max = typeof a[3] === 'number' && Number.isFinite(a[3]) ? a[3] : undefined;
    return Object.entries(options.table())
      .map(([key, value]) => ({ key, value }))
      .filter((entry) => (min === undefined ? true : entry.value >= min))
      .filter((entry) => (max === undefined ? true : entry.value <= max))
      .sort((left, right) =>
        (ascending ? left.value - right.value : right.value - left.value) || left.key.localeCompare(right.key)
      )
      .slice(0, pageSize);
  };

  return store;
}
