// In-room cache for named DataStores. Server Lua is synchronous, so a room
// preloads the game's store snapshot at start, serves reads from memory, and
// writes through to D1 (entries + automatic version history) via waitUntil.

import {
  DATASTORE_VERSION_LIMIT,
  deleteDataStoreEntry,
  loadDataStoreSnapshot,
  serializeDataStoreValue,
  upsertDataStoreEntry
} from '../services/dataStoreDb';
import {
  incrementOrderedStoreScore,
  loadOrderedStoreSnapshot,
  removeOrderedStoreScore,
  setOrderedStoreScore
} from '../services/globalStoreDb';

type FlushScheduler = (task: Promise<void>) => void;

export interface DataStoreKeyInfo {
  key: string;
  version: number;
}

export interface DataStoreVersionInfo {
  version: number;
  createdAt: string;
  deleted: boolean;
}

interface CachedEntry {
  storeName: string;
  scope: string;
  key: string;
  value: unknown;
  version: number;
  updatedAt: string;
}

interface CachedVersion {
  version: number;
  value: unknown;
  deleted: boolean;
  createdAt: string;
}

function slotId(storeName: string, scope: string, key: string): string {
  return `${storeName}|${scope}|${key}`;
}

function clampPageSize(value: number, fallback = 25): number {
  const size = Math.trunc(Number(value));
  if (!Number.isFinite(size) || size <= 0) return fallback;
  return Math.max(1, Math.min(100, size));
}

export class RoomDataStores {
  private readonly entries = new Map<string, CachedEntry>();
  private readonly history = new Map<string, CachedVersion[]>();
  private readonly ordered = new Map<string, Map<string, number>>();
  private pending: Promise<void> = Promise.resolve();
  private loaded = false;

  constructor(
    private readonly db: D1Database | undefined,
    private readonly gameId: string,
    private readonly schedule: FlushScheduler = () => {}
  ) {}

  /** Preloads the game's datastore snapshot so Lua reads are synchronous. */
  public async load(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    if (!this.db || !this.gameId) return;
    try {
      const [snapshot, orderedRows] = await Promise.all([
        loadDataStoreSnapshot(this.db, this.gameId),
        loadOrderedStoreSnapshot(this.db, this.gameId)
      ]);
      for (const entry of snapshot.entries) {
        this.entries.set(slotId(entry.storeName, entry.scope, entry.key), { ...entry });
      }
      for (const version of snapshot.versions) {
        const id = slotId(version.storeName, version.scope, version.key);
        const list = this.history.get(id) ?? [];
        if (list.length < DATASTORE_VERSION_LIMIT) {
          list.push({
            version: version.version,
            value: version.value,
            deleted: version.deleted,
            createdAt: version.createdAt
          });
        }
        this.history.set(id, list);
      }
      for (const row of orderedRows) this.writeOrderedLocal(row.storeName, row.key, row.score);
    } catch {
      // D1 unreachable: keep serving from memory so the room still runs.
    }
  }

  /** Waits for every write-behind task queued so far. */
  public async flush(): Promise<void> {
    await this.pending;
  }

  // Write-behind tasks run strictly one after another so versions and history
  // rows never interleave, even when a script writes several keys per tick.
  private track(run: () => Promise<unknown>): void {
    const guarded = this.pending.then(run).then(() => {}, () => {});
    this.pending = guarded;
    this.schedule(guarded);
  }

  private pushHistory(id: string, entry: CachedVersion): void {
    const list = this.history.get(id) ?? [];
    list.unshift(entry);
    if (list.length > DATASTORE_VERSION_LIMIT) list.length = DATASTORE_VERSION_LIMIT;
    this.history.set(id, list);
  }

  public get(storeName: string, scope: string, key: string): unknown {
    return this.entries.get(slotId(storeName, scope, key))?.value ?? null;
  }

  public set(storeName: string, scope: string, key: string, value: unknown): number {
    serializeDataStoreValue(value);
    const id = slotId(storeName, scope, key);
    const previous = this.entries.get(id);
    const version = (previous?.version ?? 0) + 1;
    const now = new Date().toISOString();
    this.entries.set(id, { storeName, scope, key, value, version, updatedAt: now });
    this.pushHistory(id, { version, value, deleted: false, createdAt: now });
    const db = this.db;
    if (db && this.gameId) {
      this.track(() => upsertDataStoreEntry(db, this.gameId, storeName, scope, key, value));
    }
    return version;
  }

  public remove(storeName: string, scope: string, key: string): unknown {
    const id = slotId(storeName, scope, key);
    const previous = this.entries.get(id);
    if (!previous) return null;
    const version = previous.version + 1;
    const now = new Date().toISOString();
    this.entries.delete(id);
    this.pushHistory(id, { version, value: null, deleted: true, createdAt: now });
    const db = this.db;
    if (db && this.gameId) {
      this.track(() => deleteDataStoreEntry(db, this.gameId, storeName, scope, key));
    }
    return previous.value;
  }

  public increment(storeName: string, scope: string, key: string, delta: number): number {
    const current = this.get(storeName, scope, key);
    if (current !== null && typeof current !== 'number') {
      throw new Error('DataStore:IncrementAsync requires the key to hold a number');
    }
    const base = typeof current === 'number' && Number.isFinite(current) ? current : 0;
    const step = Number.isFinite(delta) ? delta : 0;
    const next = base + step;
    this.set(storeName, scope, key, next);
    return next;
  }

  public listKeys(storeName: string, scope: string, prefix: string, pageSize: number): DataStoreKeyInfo[] {
    const keys: DataStoreKeyInfo[] = [];
    for (const entry of this.entries.values()) {
      if (entry.storeName !== storeName || entry.scope !== scope) continue;
      if (prefix && !entry.key.startsWith(prefix)) continue;
      keys.push({ key: entry.key, version: entry.version });
    }
    keys.sort((a, b) => a.key.localeCompare(b.key));
    return keys.slice(0, clampPageSize(pageSize));
  }

  public getVersion(storeName: string, scope: string, key: string, version: number): unknown {
    const list = this.history.get(slotId(storeName, scope, key)) ?? [];
    const found = list.find((entry) => entry.version === version);
    if (!found || found.deleted) return null;
    return found.value;
  }

  public listVersions(storeName: string, scope: string, key: string, limit: number): DataStoreVersionInfo[] {
    const list = this.history.get(slotId(storeName, scope, key)) ?? [];
    return list.slice(0, clampPageSize(limit)).map((entry) => ({
      version: entry.version,
      createdAt: entry.createdAt,
      deleted: entry.deleted
    }));
  }

  private writeOrderedLocal(storeName: string, key: string, score: number): void {
    let store = this.ordered.get(storeName);
    if (!store) {
      store = new Map();
      this.ordered.set(storeName, store);
    }
    store.set(key, score);
  }

  public orderedGet(storeName: string, key: string): number | null {
    return this.ordered.get(storeName)?.get(key) ?? null;
  }

  public orderedSet(storeName: string, key: string, score: number): void {
    const cleanScore = Math.trunc(Number(score)) || 0;
    this.writeOrderedLocal(storeName, key, cleanScore);
    const db = this.db;
    if (db && this.gameId) {
      this.track(() => setOrderedStoreScore(db, this.gameId, storeName, key, cleanScore));
    }
  }

  public orderedIncrement(storeName: string, key: string, delta: number): number {
    const step = Math.trunc(Number(delta)) || 0;
    const next = (this.ordered.get(storeName)?.get(key) ?? 0) + step;
    this.writeOrderedLocal(storeName, key, next);
    const db = this.db;
    if (db && this.gameId) {
      this.track(() => incrementOrderedStoreScore(db, this.gameId, storeName, key, step));
    }
    return next;
  }

  public orderedRemove(storeName: string, key: string): number | null {
    const previous = this.ordered.get(storeName)?.get(key) ?? null;
    this.ordered.get(storeName)?.delete(key);
    const db = this.db;
    if (previous !== null && db && this.gameId) {
      this.track(() => removeOrderedStoreScore(db, this.gameId, storeName, key));
    }
    return previous;
  }

  public orderedGetSorted(
    storeName: string,
    ascending: boolean,
    pageSize: number,
    minValue?: number,
    maxValue?: number
  ): Array<{ key: string; value: number }> {
    const store = this.ordered.get(storeName);
    if (!store) return [];
    return Array.from(store.entries())
      .map(([key, value]) => ({ key, value }))
      .filter((entry) => (typeof minValue === 'number' ? entry.value >= minValue : true))
      .filter((entry) => (typeof maxValue === 'number' ? entry.value <= maxValue : true))
      .sort((a, b) => (ascending ? a.value - b.value : b.value - a.value) || a.key.localeCompare(b.key))
      .slice(0, clampPageSize(pageSize));
  }
}
