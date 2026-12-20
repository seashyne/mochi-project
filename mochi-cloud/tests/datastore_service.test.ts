// Named DataStore tests: D1 persistence + automatic version history, room
// preload, server Lua DataStoreService via game:GetService, cross-shard reads
// and ordered stores.

import { describe, expect, it } from 'vitest';
import { ServerLuaRuntime } from '../src/services/serverLua';
import { RoomPlatformBridge, createRoomPlatformHost } from '../src/do/roomPlatformBridge';
import {
  DATASTORE_VERSION_LIMIT,
  deleteDataStoreEntry,
  loadDataStoreSnapshot,
  upsertDataStoreEntry
} from '../src/services/dataStoreDb';
import {
  getDataStoreEntry,
  listDataStoreEntries,
  listDataStoreStores,
  listDataStoreVersions
} from '../src/services/dataStoreAdminDb';
import { createMigratedSqliteD1 } from './sqliteD1Harness';

describe('Named DataStores', () => {
  it('persists entries with automatic version history, pruning and scopes', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      await upsertDataStoreEntry(db, 'g1', 'PlayerData', '', 'coins_u1', 10);
      expect(await getDataStoreEntry(db, 'g1', 'PlayerData', '', 'coins_u1')).toMatchObject({
        key: 'coins_u1',
        value: 10,
        version: 1
      });

      await upsertDataStoreEntry(db, 'g1', 'PlayerData', '', 'coins_u1', 25);
      expect(await getDataStoreEntry(db, 'g1', 'PlayerData', '', 'coins_u1')).toMatchObject({ value: 25, version: 2 });

      for (let i = 0; i < 12; i += 1) {
        await upsertDataStoreEntry(db, 'g1', 'PlayerData', '', 'coins_u1', 100 + i);
      }
      const versions = await listDataStoreVersions(db, 'g1', 'PlayerData', '', 'coins_u1', 50);
      expect(versions).toHaveLength(DATASTORE_VERSION_LIMIT);
      expect(versions[0].version).toBe(14);
      expect(versions[0].value).toBe(111);

      await upsertDataStoreEntry(db, 'g1', 'PlayerData', 'season2', 'coins_u1', 999);
      expect(await getDataStoreEntry(db, 'g1', 'PlayerData', 'season2', 'coins_u1')).toMatchObject({ value: 999 });
      expect(await getDataStoreEntry(db, 'g1', 'PlayerData', '', 'coins_u1')).toMatchObject({ value: 111 });

      const stores = await listDataStoreStores(db, 'g1');
      expect(stores.map((store) => `${store.storeName}/${store.scope}`)).toEqual(['PlayerData/', 'PlayerData/season2']);

      const prefixed = await listDataStoreEntries(db, 'g1', 'PlayerData', '', 'coins_', 10);
      expect(prefixed.map((entry) => entry.key)).toEqual(['coins_u1']);

      expect(await deleteDataStoreEntry(db, 'g1', 'PlayerData', '', 'coins_u1')).toBe(true);
      expect(await getDataStoreEntry(db, 'g1', 'PlayerData', '', 'coins_u1')).toBeNull();
      const afterDelete = await listDataStoreVersions(db, 'g1', 'PlayerData', '', 'coins_u1', 50);
      expect(afterDelete[0]).toMatchObject({ deleted: true, value: null });

      const snapshot = await loadDataStoreSnapshot(db, 'g1');
      expect(snapshot.entries.some((entry) => entry.scope === 'season2' && entry.value === 999)).toBe(true);
    } finally {
      close();
    }
  });

  it('exposes Roblox-style DataStoreService in server Lua with preload and cross-shard reads', async () => {
    const { db, close } = createMigratedSqliteD1();
    try {
      const pending: Promise<void>[] = [];
      const schedule = (task: Promise<void>) => {
        pending.push(task);
      };

      const bridgeA = new RoomPlatformBridge(db, 'g1', schedule, 'shard:0');
      await bridgeA.loadDataStores();
      const runtimeA = new ServerLuaRuntime({ platform: createRoomPlatformHost(() => bridgeA, () => {}) });
      const first = await runtimeA.loadScript(`
        local DSS = game:GetService("DataStoreService")
        local store = DSS:GetDataStore("PlayerData")
        local scoped = DSS:GetDataStore("PlayerData", "season2")
        state.set("serviceOk", DataStoreService == DSS)
        state.set("initial", store:GetAsync("coins_u1"))

        state.set("setVersion", store:SetAsync("coins_u1", 10))
        state.set("updated", store:UpdateAsync("coins_u1", function(old) return old + 5 end))
        state.set("incremented", store:IncrementAsync("coins_u1", 3))
        state.set("profileBefore", store:GetAsync("profile_u1"))
        store:SetAsync("profile_u1", { name = "Alice", level = 2 })
        local okInc = pcall(function() store:IncrementAsync("profile_u1", 1) end)
        state.set("incOk", okInc)
        scoped:SetAsync("coins_u1", 99)
        state.set("scoped", scoped:GetAsync("coins_u1"))
        state.set("base", store:GetAsync("coins_u1"))

        local keys = store:ListKeysAsync("coins_")
        local keyPage = keys:GetCurrentPage()
        state.set("keyCount", #keyPage)
        state.set("firstKey", keyPage[1].Key)

        state.set("version1", store:GetVersionAsync("coins_u1", 1))
        local versions = store:ListVersionsAsync("coins_u1"):GetCurrentPage()
        state.set("versionCount", #versions)
        state.set("latestVersion", versions[1].Version)

        local removed = store:RemoveAsync("profile_u1")
        state.set("removedName", removed.name)
        state.set("afterRemove", store:GetAsync("profile_u1"))

        local ok, err = pcall(function() store:SetAsync("bad key!", 1) end)
        state.set("badKeyOk", ok)
        state.set("badKeyErr", err)
        local okNil = pcall(function() store:SetAsync("nil_key", nil) end)
        state.set("nilOk", okNil)

        local lb = DataStoreService:GetOrderedDataStore("wins")
        lb:SetAsync("u1", 42)
        lb:IncrementAsync("u2", 7)
      `);
      expect(first.success).toBe(true);
      expect(runtimeA.getState('serviceOk')).toBe(true);
      expect(runtimeA.getState('initial')).toBeNull();
      expect(runtimeA.getState('setVersion')).toBe(1);
      expect(runtimeA.getState('updated')).toBe(15);
      expect(runtimeA.getState('incremented')).toBe(18);
      expect(runtimeA.getState('profileBefore')).toBeNull();
      expect(runtimeA.getState('scoped')).toBe(99);
      expect(runtimeA.getState('base')).toBe(18);
      expect(runtimeA.getState('keyCount')).toBe(1);
      expect(runtimeA.getState('firstKey')).toBe('coins_u1');
      expect(runtimeA.getState('version1')).toBe(10);
      expect(runtimeA.getState('versionCount')).toBe(3);
      expect(runtimeA.getState('latestVersion')).toBe(3);
      expect(runtimeA.getState('removedName')).toBe('Alice');
      expect(runtimeA.getState('afterRemove')).toBeNull();
      expect(runtimeA.getState('badKeyOk')).toBe(false);
      expect(String(runtimeA.getState('badKeyErr'))).toContain('Invalid DataStore key');
      expect(runtimeA.getState('nilOk')).toBe(false);
      expect(runtimeA.getState('incOk')).toBe(false);

      await bridgeA.flushDataStores();
      await Promise.all(pending);

      // A second room (another shard) preloads the same data from D1.
      const bridgeB = new RoomPlatformBridge(db, 'g1', schedule, 'shard:1');
      await bridgeB.loadDataStores();
      const runtimeB = new ServerLuaRuntime({ platform: createRoomPlatformHost(() => bridgeB, () => {}) });
      const second = await runtimeB.loadScript(`
        local DSS = game:GetService("DataStoreService")
        local store = DSS:GetDataStore("PlayerData")
        state.set("coins", store:GetAsync("coins_u1"))
        state.set("v1", store:GetVersionAsync("coins_u1", 1))
        state.set("scoped", DSS:GetDataStore("PlayerData", "season2"):GetAsync("coins_u1"))

        local lb = DSS:GetOrderedDataStore("wins")
        local page = lb:GetSortedAsync(false, 10)
        local rows = page:GetCurrentPage()
        state.set("topKey", rows[1].key)
        state.set("topValue", rows[1].value)
        state.set("secondKey", rows[2].key)
        state.set("finished", page.IsFinished)
        state.set("u2", lb:GetAsync("u2"))
        local filtered = lb:GetSortedAsync(false, 10, 5, 20):GetCurrentPage()
        state.set("filteredCount", #filtered)
        state.set("filteredKey", filtered[1].key)
        local removedScore = lb:RemoveAsync("u2")
        state.set("removedScore", removedScore)
        state.set("afterRemoveScore", lb:GetAsync("u2"))
      `);
      expect(second.success).toBe(true);
      expect(runtimeB.getState('coins')).toBe(18);
      expect(runtimeB.getState('v1')).toBe(10);
      expect(runtimeB.getState('scoped')).toBe(99);
      expect(runtimeB.getState('topKey')).toBe('u1');
      expect(runtimeB.getState('topValue')).toBe(42);
      expect(runtimeB.getState('secondKey')).toBe('u2');
      expect(runtimeB.getState('finished')).toBe(true);
      expect(runtimeB.getState('u2')).toBe(7);
      expect(runtimeB.getState('filteredCount')).toBe(1);
      expect(runtimeB.getState('filteredKey')).toBe('u2');
      expect(runtimeB.getState('removedScore')).toBe(7);
      expect(runtimeB.getState('afterRemoveScore')).toBeNull();

      // UpdateAsync can abort by returning nil; unknown services raise.
      const runtimeC = new ServerLuaRuntime({ platform: createRoomPlatformHost(() => bridgeB, () => {}) });
      const third = await runtimeC.loadScript(`
        local store = game:GetService("DataStoreService"):GetDataStore("PlayerData")
        state.set("aborted", store:UpdateAsync("coins_u1", function(old) return nil end))
        state.set("coinsAfterAbort", store:GetAsync("coins_u1"))
        local ok2, err2 = pcall(function() game:GetService("Nope") end)
        state.set("unknownServiceOk", ok2)
        state.set("unknownServiceErr", err2)
      `);
      expect(third.success).toBe(true);
      expect(runtimeC.getState('aborted')).toBeNull();
      expect(runtimeC.getState('coinsAfterAbort')).toBe(18);
      expect(runtimeC.getState('unknownServiceOk')).toBe(false);
      expect(String(runtimeC.getState('unknownServiceErr'))).toContain('not a valid Service name');
    } finally {
      close();
    }
  });
});
