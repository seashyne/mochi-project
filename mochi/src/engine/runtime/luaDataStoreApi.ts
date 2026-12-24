// Local DataStore emulation for Studio playtest and the client runtime.
// Mirrors the server API (named KV stores with scopes, automatic version
// history, ordered stores) and persists to localStorage per game so playtest
// data survives a reload. Falls back to memory when storage is unavailable.

import {
  assertDataStoreKey,
  assertDataStoreName,
  assertDataStoreScope,
  clampDataStorePageSize
} from './luaDataStoreHelpers';
import { createLocalOrderedStore } from './luaOrderedDataStoreApi';

const VALUE_LIMIT_BYTES = 256 * 1024;
const VERSION_LIMIT = 8;
const STORAGE_PREFIX = 'mochi_datastores:';

interface StoredEntry {
  value: unknown;
  version: number;
  updatedAt: string;
}

interface StoredVersion {
  version: number;
  value: unknown;
  deleted: boolean;
  createdAt: string;
}

interface StoreBucket {
  entries: Record<string, StoredEntry>;
  versions: Record<string, StoredVersion[]>;
}

interface PersistedState {
  stores: Record<string, StoreBucket>;
  ordered: Record<string, Record<string, number>>;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface LocalDataStoreOptions {
  namespace?: string | (() => string);
  storage?: StorageLike | null;
  onOrderedSet?: (storeName: string, key: string, value: number) => void;
  onOrderedIncrement?: (storeName: string, key: string, delta: number) => void;
}

export interface LocalDataStoreService {
  dataStoreService: Record<string, unknown>;
  reset: () => void;
}

function resolveStorage(injected?: StorageLike | null): StorageLike | null {
  if (injected !== undefined) return injected;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function emptyState(): PersistedState {
  return { stores: {}, ordered: {} };
}

function loadState(storage: StorageLike | null, key: string): PersistedState {
  if (!storage) return emptyState();
  try {
    const raw = storage.getItem(key);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!parsed || typeof parsed !== 'object') return emptyState();
    return {
      stores: parsed.stores && typeof parsed.stores === 'object' ? parsed.stores : {},
      ordered: parsed.ordered && typeof parsed.ordered === 'object' ? parsed.ordered : {}
    };
  } catch {
    return emptyState();
  }
}

function cloneValue(value: unknown): unknown {
  if (value === undefined || value === null) return null;
  return JSON.parse(JSON.stringify(value));
}

function normalizeValue(value: unknown): unknown {
  if (value === undefined) throw new Error('DataStore:SetAsync cannot store nil; use RemoveAsync');
  let json: string | undefined;
  try {
    json = JSON.stringify(value);
  } catch {
    throw new Error('DataStore value is not JSON-serializable');
  }
  if (json === undefined) throw new Error('DataStore value is not JSON-serializable');
  if (json.length > VALUE_LIMIT_BYTES) {
    throw new Error(`DataStore value exceeds ${Math.floor(VALUE_LIMIT_BYTES / 1024)} KB limit`);
  }
  return JSON.parse(json);
}

export function createLocalDataStoreService(options: LocalDataStoreOptions = {}): LocalDataStoreService {
  const storage = resolveStorage(options.storage);
  let state: PersistedState | null = null;
  let storageKey = '';

  const persist = (): void => {
    if (!storage) return;
    try {
      storage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // Quota or private mode: keep the in-memory copy.
    }
  };

  const ensure = (): PersistedState => {
    if (!state) {
      const rawNamespace = typeof options.namespace === 'function' ? options.namespace() : options.namespace;
      storageKey = `${STORAGE_PREFIX}${rawNamespace || 'local'}`;
      state = loadState(storage, storageKey);
    }
    return state;
  };

  const bucket = (storeName: string, scope: string): StoreBucket => {
    const stores = ensure().stores;
    const id = `${storeName}|${scope}`;
    if (!stores[id]) stores[id] = { entries: {}, versions: {} };
    if (!stores[id].entries) stores[id].entries = {};
    if (!stores[id].versions) stores[id].versions = {};
    return stores[id];
  };

  const pushVersion = (target: StoreBucket, key: string, entry: StoredVersion): void => {
    target.versions[key] = [entry, ...(target.versions[key] ?? [])].slice(0, VERSION_LIMIT);
  };

  const createStore = (storeName: string, scope: string): Record<string, unknown> => {
    const store: Record<string, unknown> = {};
    const args = (raw: unknown[]): unknown[] => (raw[0] === store ? raw.slice(1) : raw);

    store.Name = storeName;
    store.Scope = scope;
    store.GetAsync = (...raw: unknown[]) => {
      const key = assertDataStoreKey(args(raw)[0]);
      const entry = bucket(storeName, scope).entries[key];
      return entry ? cloneValue(entry.value) : null;
    };
    store.SetAsync = (...raw: unknown[]) => {
      const a = args(raw);
      const key = assertDataStoreKey(a[0]);
      const value = normalizeValue(a[1]);
      const target = bucket(storeName, scope);
      const version = (target.entries[key]?.version ?? 0) + 1;
      const now = new Date().toISOString();
      target.entries[key] = { value, version, updatedAt: now };
      pushVersion(target, key, { version, value: cloneValue(value), deleted: false, createdAt: now });
      persist();
      return version;
    };
    store.UpdateAsync = (...raw: unknown[]) => {
      const a = args(raw);
      const key = assertDataStoreKey(a[0]);
      const transform = a[1];
      if (typeof transform !== 'function') throw new Error('DataStore:UpdateAsync expects a transform function');
      const entry = bucket(storeName, scope).entries[key];
      const next = (transform as (current: unknown) => unknown)(entry ? cloneValue(entry.value) : null);
      if (next === null || next === undefined) return null;
      (store.SetAsync as (...values: unknown[]) => unknown)(key, next);
      return (store.GetAsync as (...values: unknown[]) => unknown)(key);
    };
    store.IncrementAsync = (...raw: unknown[]) => {
      const a = args(raw);
      const key = assertDataStoreKey(a[0]);
      const delta = a[1] === undefined || a[1] === null ? 1 : Number(a[1]);
      if (!Number.isFinite(delta)) throw new Error('DataStore:IncrementAsync delta must be a number');
      const entry = bucket(storeName, scope).entries[key];
      if (entry && typeof entry.value !== 'number') {
        throw new Error('DataStore:IncrementAsync requires the key to hold a number');
      }
      const next = (typeof entry?.value === 'number' ? entry.value : 0) + delta;
      (store.SetAsync as (...values: unknown[]) => unknown)(key, next);
      return next;
    };
    store.RemoveAsync = (...raw: unknown[]) => {
      const key = assertDataStoreKey(args(raw)[0]);
      const target = bucket(storeName, scope);
      const entry = target.entries[key];
      if (!entry) return null;
      delete target.entries[key];
      const now = new Date().toISOString();
      pushVersion(target, key, { version: entry.version + 1, value: null, deleted: true, createdAt: now });
      persist();
      return cloneValue(entry.value);
    };
    store.ListKeysAsync = (...raw: unknown[]) => {
      const a = args(raw);
      const prefix = typeof a[0] === 'string' ? a[0] : '';
      const limit = clampDataStorePageSize(a[1]);
      const target = bucket(storeName, scope);
      return Object.keys(target.entries)
        .filter((key) => !prefix || key.startsWith(prefix))
        .sort((left, right) => left.localeCompare(right))
        .slice(0, limit)
        .map((key) => ({ Key: key, Scope: scope, Version: target.entries[key].version }));
    };
    store.GetVersionAsync = (...raw: unknown[]) => {
      const a = args(raw);
      const key = assertDataStoreKey(a[0]);
      const version = Math.trunc(Number(a[1] ?? 0));
      const found = (bucket(storeName, scope).versions[key] ?? []).find((item) => item.version === version);
      if (!found || found.deleted) return null;
      return cloneValue(found.value);
    };
    store.ListVersionsAsync = (...raw: unknown[]) => {
      const a = args(raw);
      const key = assertDataStoreKey(a[0]);
      const limit = clampDataStorePageSize(a[1]);
      return (bucket(storeName, scope).versions[key] ?? [])
        .slice(0, limit)
        .map((item) => ({ Version: item.version, CreatedTime: item.createdAt, IsDeleted: item.deleted }));
    };
    return store;
  };

  const orderedTable = (storeName: string): Record<string, number> => {
    const ordered = ensure().ordered;
    if (!ordered[storeName]) ordered[storeName] = {};
    return ordered[storeName];
  };

  const dataStoreService: Record<string, unknown> = {
    Name: 'DataStoreService',
    ClassName: 'DataStoreService',
    GetDataStore: (...raw: unknown[]) => {
      const a = raw[0] === dataStoreService ? raw.slice(1) : raw;
      return createStore(assertDataStoreName(a[0], 'DataStore name'), assertDataStoreScope(a[1]));
    },
    GetGlobalDataStore: () => createStore('global', ''),
    GetOrderedDataStore: (...raw: unknown[]) => {
      const a = raw[0] === dataStoreService ? raw.slice(1) : raw;
      const storeName = assertDataStoreName(a[0], 'OrderedDataStore name');
      return createLocalOrderedStore(storeName, {
        table: () => orderedTable(storeName),
        persist,
        onOrderedSet: options.onOrderedSet,
        onOrderedIncrement: options.onOrderedIncrement
      });
    }
  };

  const reset = (): void => {
    ensure();
    state = emptyState();
    try {
      storage?.removeItem(storageKey);
    } catch {
      // Ignore storage failures on reset.
    }
  };

  return { dataStoreService, reset };
}
