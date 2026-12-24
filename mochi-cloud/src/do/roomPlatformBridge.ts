// Durable Object bridge connecting GameRoomDO server Lua to persistence:
// player GamePass entitlements, named DataStores, OrderedDataStore,
// MessagingService, and TeleportService.

import { getOwnedPassIdsForGame } from '../services/billingDb';
import { acknowledgeDevProductReceipt, listPendingDevProductReceipts, type PendingDevProductReceipt } from '../services/productReceipts';
import { publishCrossShardMessage } from '../services/globalStoreDb';
import type { ServerPlatformHost } from '../services/lua/luaPlatformServices';
import type { ServerLuaRuntime } from '../services/serverLua';
import type { MochiEnv } from '../types/env';
import type { SpawnPoint } from './roomMovement';
import { ensureRoomScript, fetchRoomWorldGeometry } from './roomScriptBundle';
import { RoomPlayerData } from './roomPlayerData';
import { RoomDataStores } from './roomDataStores';
import type { RoomWorldPhysics } from './roomWorldPhysics';

type FlushScheduler = (task: Promise<void>) => void;

function scheduleWaitUntil(state: DurableObjectState, task: Promise<void>): void {
  try {
    state.waitUntil(task);
  } catch {
    void task;
  }
}

function initRoomPersistence(
  db: D1Database | undefined,
  state: DurableObjectState,
  gameId: string,
  shard: number | null,
  existingData: RoomPlayerData | null
): { playerData: RoomPlayerData; platform: RoomPlatformBridge } {
  const schedule: FlushScheduler = (task) => scheduleWaitUntil(state, task);
  return {
    playerData: existingData ?? new RoomPlayerData(db, gameId, schedule),
    platform: new RoomPlatformBridge(db, gameId, schedule, shard === null ? '' : `shard:${shard}`)
  };
}

export class RoomPlatformBridge {
  private ownedPassesByPlayer = new Map<string, Set<string>>();
  public readonly dataStores: RoomDataStores;

  constructor(
    private readonly db: D1Database | undefined,
    private readonly gameId: string,
    private readonly schedule: FlushScheduler = () => {},
    private readonly shardLabel = ''
  ) {
    this.dataStores = new RoomDataStores(db, gameId, schedule);
  }

  public async loadPlayerEntitlements(playerId: string): Promise<void> {
    if (!this.db || !this.gameId) return;
    try {
      const ids = await getOwnedPassIdsForGame(this.db, playerId, this.gameId);
      this.ownedPassesByPlayer.set(playerId, new Set(ids));
    } catch {
      this.ownedPassesByPlayer.set(playerId, new Set());
    }
  }

  public grantLocalPass(playerId: string, passId: string): void {
    let set = this.ownedPassesByPlayer.get(playerId);
    if (!set) {
      set = new Set();
      this.ownedPassesByPlayer.set(playerId, set);
    }
    set.add(passId);
  }

  public dropPlayer(playerId: string): void {
    this.ownedPassesByPlayer.delete(playerId);
  }

  public ownsGamePass(playerId: string, passId: string): boolean {
    return this.ownedPassesByPlayer.get(playerId)?.has(passId) ?? false;
  }

  public getOwnedGamePasses(playerId: string): string[] {
    return Array.from(this.ownedPassesByPlayer.get(playerId) ?? []);
  }

  public async loadPendingReceipts(playerId: string): Promise<PendingDevProductReceipt[]> {
    if (!this.db || !this.gameId) return [];
    return listPendingDevProductReceipts(this.db, this.gameId, playerId);
  }

  public async acknowledgeReceipt(receiptId: string, playerId: string): Promise<boolean> {
    if (!this.db) return false;
    const res = await acknowledgeDevProductReceipt(this.db, receiptId, playerId);
    return Boolean(res);
  }

  /** Preloads named + ordered DataStores before the room script runs. */
  public async loadDataStores(): Promise<void> {
    await this.dataStores.load();
  }

  public async flushDataStores(): Promise<void> {
    await this.dataStores.flush();
  }

  public orderedGet(storeName: string, key: string): number | null {
    return this.dataStores.orderedGet(storeName, key);
  }

  public orderedSet(storeName: string, key: string, score: number): void {
    this.dataStores.orderedSet(storeName, key, score);
  }

  public orderedIncrement(storeName: string, key: string, delta: number): number {
    return this.dataStores.orderedIncrement(storeName, key, delta);
  }

  public orderedRemove(storeName: string, key: string): number | null {
    return this.dataStores.orderedRemove(storeName, key);
  }

  public orderedGetSorted(
    storeName: string,
    ascending: boolean,
    pageSize: number,
    minValue?: number,
    maxValue?: number
  ): Array<{ key: string; value: number }> {
    return this.dataStores.orderedGetSorted(storeName, ascending, pageSize, minValue, maxValue);
  }

  public publishMessage(topic: string, payload: unknown): void {
    if (!this.db || !this.gameId) return;
    this.schedule(
      publishCrossShardMessage(this.db, this.gameId, topic, payload, this.shardLabel)
        .then(() => {})
        .catch(() => {})
    );
  }
}

export function createRoomPlatformHost(
  getBridge: () => RoomPlatformBridge | null,
  fireClient: (playerId: string, eventName: string, data: unknown) => void,
  worldPhysics?: RoomWorldPhysics
): ServerPlatformHost {
  return {
    ownsGamePass: (pid, passId) => getBridge()?.ownsGamePass(pid, passId) ?? false,
    ownedGamePasses: (pid) => getBridge()?.getOwnedGamePasses(pid) ?? [],
    promptPurchase: (pid, productId, productType) =>
      fireClient(pid, '__mochi_prompt_purchase', { productId, productType }),
    orderedSet: (store, key, val) => getBridge()?.orderedSet(store, key, val),
    orderedIncrement: (store, key, delta) => getBridge()?.orderedIncrement(store, key, delta) ?? delta,
    orderedGet: (store, key) => getBridge()?.orderedGet(store, key) ?? null,
    orderedRemove: (store, key) => getBridge()?.orderedRemove(store, key) ?? null,
    orderedGetSorted: (store, asc, pageSize, min, max) =>
      getBridge()?.orderedGetSorted(store, asc, pageSize, min, max) ?? [],
    dataStoreGet: (store, scope, key) => getBridge()?.dataStores.get(store, scope, key) ?? null,
    dataStoreSet: (store, scope, key, value) => getBridge()?.dataStores.set(store, scope, key, value) ?? 1,
    dataStoreRemove: (store, scope, key) => getBridge()?.dataStores.remove(store, scope, key) ?? null,
    dataStoreIncrement: (store, scope, key, delta) =>
      getBridge()?.dataStores.increment(store, scope, key, delta) ?? delta,
    dataStoreListKeys: (store, scope, prefix, pageSize) =>
      getBridge()?.dataStores.listKeys(store, scope, prefix, pageSize) ?? [],
    dataStoreGetVersion: (store, scope, key, version) =>
      getBridge()?.dataStores.getVersion(store, scope, key, version) ?? null,
    dataStoreListVersions: (store, scope, key, limit) =>
      getBridge()?.dataStores.listVersions(store, scope, key, limit) ?? [],
    publishMessage: (topic, payload) => getBridge()?.publishMessage(topic, payload),
    teleportPlayer: (pid, targetGameId, opts) =>
      fireClient(pid, '__mochi_teleport', { targetGameId, accessCode: opts.accessCode ?? null, teleportData: opts.data ?? null }),
    raycast: (origin, direction, maxDist, ignoreIds) =>
      worldPhysics?.raycast(origin, direction, maxDist, ignoreIds) ?? null,
    queryRadius: (center, radius) => worldPhysics?.queryRadius(center, radius) ?? [],
    getColliderCount: () => worldPhysics?.size ?? 0
  };
}

export async function prepareGameRoomState(
  env: MochiEnv,
  state: DurableObjectState,
  luaRuntime: ServerLuaRuntime,
  gameId: string,
  shard: number | null,
  spawnPoints: SpawnPoint[],
  existingData: RoomPlayerData | null,
  onPlatformReady?: (playerData: RoomPlayerData, platform: RoomPlatformBridge) => void,
  worldPhysics?: RoomWorldPhysics
): Promise<{
  scriptLoaded: boolean;
  scriptVersionId: string | null;
  playerData: RoomPlayerData;
  platform: RoomPlatformBridge;
}> {
  const { playerData, platform } = initRoomPersistence(env.DB, state, gameId, shard, existingData);
  // Publish the bridge before scripts load so top-level DataStore calls reach it.
  onPlatformReady?.(playerData, platform);
  await platform.loadDataStores();
  const geom = await fetchRoomWorldGeometry(env, state.storage, gameId);
  spawnPoints.splice(0, spawnPoints.length, ...geom.spawns);
  worldPhysics?.load(geom.colliders);
  const result = await ensureRoomScript(env, state.storage, luaRuntime, gameId);
  const scriptLoaded = result.status === 'loaded' || result.status === 'cached';
  if (result.status === 'error') {
    console.warn(`Server script failed to load for ${gameId}: ${result.error}`);
  }
  return { scriptLoaded, scriptVersionId: result.versionId ?? null, playerData, platform };
}
