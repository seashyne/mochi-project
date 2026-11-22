// Durable Object bridge connecting GameRoomDO server Lua to M30 persistence:
// player GamePass entitlements, global OrderedDataStore, MessagingService, and TeleportService.

import { getOwnedPassIdsForGame } from '../services/billingDb';
import {
  incrementOrderedStoreScore,
  publishCrossShardMessage,
  setOrderedStoreScore
} from '../services/globalStoreDb';
import type { ServerPlatformHost } from '../services/lua/luaPlatformServices';
import type { ServerLuaRuntime } from '../services/serverLua';
import type { MochiEnv } from '../types/env';
import type { SpawnPoint } from './roomMovement';
import { ensureRoomScript, fetchRoomSpawnPoints } from './roomScriptBundle';
import { RoomPlayerData } from './roomPlayerData';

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

type FlushScheduler = (task: Promise<void>) => void;

export class RoomPlatformBridge {
  private ownedPassesByPlayer = new Map<string, Set<string>>();
  private orderedStores = new Map<string, Map<string, number>>();

  constructor(
    private readonly db: D1Database | undefined,
    private readonly gameId: string,
    private readonly schedule: FlushScheduler = () => {},
    private readonly shardLabel = ''
  ) {}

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

  public orderedSet(storeName: string, key: string, score: number): void {
    const cleanScore = Math.trunc(Number(score)) || 0;
    let store = this.orderedStores.get(storeName);
    if (!store) {
      store = new Map();
      this.orderedStores.set(storeName, store);
    }
    store.set(key, cleanScore);
    if (this.db && this.gameId) {
      this.schedule(
        setOrderedStoreScore(this.db, this.gameId, storeName, key, cleanScore).then(() => {}).catch(() => {})
      );
    }
  }

  public orderedIncrement(storeName: string, key: string, delta: number): number {
    let store = this.orderedStores.get(storeName);
    if (!store) {
      store = new Map();
      this.orderedStores.set(storeName, store);
    }
    const next = (store.get(key) ?? 0) + (Math.trunc(Number(delta)) || 0);
    store.set(key, next);
    if (this.db && this.gameId) {
      this.schedule(
        incrementOrderedStoreScore(this.db, this.gameId, storeName, key, delta).then(() => {}).catch(() => {})
      );
    }
    return next;
  }

  public orderedGetSorted(storeName: string, ascending: boolean, pageSize: number): Array<{ key: string; value: number }> {
    const store = this.orderedStores.get(storeName);
    if (!store) return [];
    return Array.from(store.entries())
      .map(([key, value]) => ({ key, value }))
      .sort((a, b) => (ascending ? a.value - b.value : b.value - a.value))
      .slice(0, Math.max(1, Math.min(100, pageSize)));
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
  fireClient: (playerId: string, eventName: string, data: unknown) => void
): ServerPlatformHost {
  return {
    ownsGamePass: (pid, passId) => getBridge()?.ownsGamePass(pid, passId) ?? false,
    ownedGamePasses: (pid) => getBridge()?.getOwnedGamePasses(pid) ?? [],
    promptPurchase: (pid, productId, productType) =>
      fireClient(pid, '__mochi_prompt_purchase', { productId, productType }),
    orderedSet: (store, key, val) => getBridge()?.orderedSet(store, key, val),
    orderedIncrement: (store, key, delta) => getBridge()?.orderedIncrement(store, key, delta) ?? delta,
    orderedGetSorted: (store, asc, pageSize) => getBridge()?.orderedGetSorted(store, asc, pageSize) ?? [],
    publishMessage: (topic, payload) => getBridge()?.publishMessage(topic, payload),
    teleportPlayer: (pid, targetGameId, opts) =>
      fireClient(pid, '__mochi_teleport', { targetGameId, accessCode: opts.accessCode ?? null, teleportData: opts.data ?? null })
  };
}

export async function prepareGameRoomState(
  env: MochiEnv,
  state: DurableObjectState,
  luaRuntime: ServerLuaRuntime,
  gameId: string,
  shard: number | null,
  spawnPoints: SpawnPoint[],
  existingData: RoomPlayerData | null
): Promise<{
  scriptLoaded: boolean;
  scriptVersionId: string | null;
  playerData: RoomPlayerData;
  platform: RoomPlatformBridge;
}> {
  const result = await ensureRoomScript(env, state.storage, luaRuntime, gameId);
  const scriptLoaded = result.status === 'loaded' || result.status === 'cached';
  if (result.status === 'error') {
    console.warn(`Server script failed to load for ${gameId}: ${result.error}`);
  }
  const spawns = await fetchRoomSpawnPoints(env, state.storage, gameId);
  spawnPoints.splice(0, spawnPoints.length, ...spawns);
  const { playerData, platform } = initRoomPersistence(env.DB, state, gameId, shard, existingData);
  return { scriptLoaded, scriptVersionId: result.versionId ?? null, playerData, platform };
}
