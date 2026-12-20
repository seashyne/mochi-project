// Studio playtest DataStore emulation tests: named KV stores, scopes, version
// history, UpdateAsync, ordered stores, persistence and client service wiring.

import { describe, expect, it } from 'vitest';
import { createLocalDataStoreService } from '../src/engine/runtime/luaDataStoreApi';
import { createClientPlatformServices } from '../src/engine/runtime/luaPlatformApi';

type Store = Record<string, (...args: unknown[]) => any>;
type Service = Record<string, (...args: unknown[]) => any>;

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    }
  };
}

describe('Studio playtest DataStore emulation', () => {
  it('supports named stores, scopes, UpdateAsync, versions and removal', () => {
    const local = createLocalDataStoreService({ namespace: 'g1', storage: null });
    const service = local.dataStoreService as Service;
    const store = service.GetDataStore('PlayerData') as Store;

    expect(store.GetAsync('coins')).toBeNull();
    expect(store.SetAsync('coins', 10)).toBe(1);
    expect(store.UpdateAsync('coins', (current: number) => current + 5)).toBe(15);
    expect(store.IncrementAsync('coins', 3)).toBe(18);
    expect(store.GetAsync('coins')).toBe(18);
    expect(store.UpdateAsync('coins', () => null)).toBeNull();
    expect(store.GetAsync('coins')).toBe(18);

    store.SetAsync('profile', { name: 'Alice', tags: ['a', 'b'] });
    expect(store.GetAsync('profile')).toEqual({ name: 'Alice', tags: ['a', 'b'] });

    const scoped = service.GetDataStore('PlayerData', 'season2') as Store;
    scoped.SetAsync('coins', 99);
    expect(scoped.GetAsync('coins')).toBe(99);
    expect(store.GetAsync('coins')).toBe(18);

    expect(store.GetVersionAsync('coins', 1)).toBe(10);
    expect((store.ListVersionsAsync('coins') as Array<{ Version: number }>).map((v) => v.Version)).toEqual([3, 2, 1]);
    expect((store.ListKeysAsync('pro') as Array<{ Key: string }>).map((k) => k.Key)).toEqual(['profile']);
    expect(store.RemoveAsync('profile')).toEqual({ name: 'Alice', tags: ['a', 'b'] });
    expect(store.GetAsync('profile')).toBeNull();
    expect(store.GetVersionAsync('profile', 2)).toBeNull();
    expect((store.ListVersionsAsync('profile') as Array<{ IsDeleted: boolean }>)[0].IsDeleted).toBe(true);

    expect(() => store.SetAsync('bad key', 1)).toThrow();
    expect(() => store.SetAsync('nil_key', undefined)).toThrow();
    expect(() => store.SetAsync('huge', 'x'.repeat(300 * 1024))).toThrow();
    store.SetAsync('flags', true);
    expect(() => store.IncrementAsync('flags', 1)).toThrow();
    expect(store.IncrementAsync('fresh_counter', 2)).toBe(2);
  });

  it('emulates ordered stores and persists across sessions', () => {
    const storage = memoryStorage();
    const first = createLocalDataStoreService({ namespace: 'g1', storage });
    const serviceA = first.dataStoreService as Service;
    const lb = serviceA.GetOrderedDataStore('wins') as Store;
    lb.SetAsync('alice', 10);
    lb.IncrementAsync('alice', 5);
    lb.SetAsync('bob', 30);
    expect(lb.GetAsync('alice')).toBe(15);
    expect(lb.GetSortedAsync(false, 10)).toEqual([
      { key: 'bob', value: 30 },
      { key: 'alice', value: 15 }
    ]);
    expect(lb.GetSortedAsync(true, 10, 10, 20)).toEqual([{ key: 'alice', value: 15 }]);
    expect(lb.RemoveAsync('bob')).toBe(30);
    expect(lb.GetAsync('bob')).toBeNull();

    const kv = serviceA.GetDataStore('PlayerData') as Store;
    kv.SetAsync('coins', 42);

    const second = createLocalDataStoreService({ namespace: 'g1', storage });
    const serviceB = second.dataStoreService as Service;
    expect((serviceB.GetDataStore('PlayerData') as Store).GetAsync('coins')).toBe(42);
    expect((serviceB.GetOrderedDataStore('wins') as Store).GetAsync('alice')).toBe(15);

    const otherGame = createLocalDataStoreService({ namespace: 'g2', storage });
    expect((((otherGame.dataStoreService as Service).GetDataStore('PlayerData') as Store).GetAsync('coins'))).toBeNull();

    second.reset();
    expect((serviceB.GetDataStore('PlayerData') as Store).GetAsync('coins')).toBeNull();
  });

  it('wires DataStoreService through createClientPlatformServices', () => {
    const ordered: Array<{ key: string; value: number }> = [];
    const m30 = createClientPlatformServices(() => ({
      getGameId: () => 'g1',
      getToken: () => null,
      getOwnedPassIds: () => new Set(),
      getTeleportData: () => null,
      onPromptPurchase: () => {},
      onTeleportRequest: () => {},
      onOrderedIncrement: (_store, key, delta) => ordered.push({ key, value: delta })
    }));
    const service = m30.dataStoreService as Service;
    const store = service.GetDataStore('PlayerData') as Store;
    store.SetAsync('coins', 5);
    expect(store.GetAsync('coins')).toBe(5);

    const lb = service.GetOrderedDataStore('wins') as Store;
    lb.IncrementAsync('u1', 4);
    expect(lb.GetSortedAsync(false, 5)).toEqual([{ key: 'u1', value: 4 }]);
    expect(ordered).toEqual([{ key: 'u1', value: 4 }]);
  });
});
