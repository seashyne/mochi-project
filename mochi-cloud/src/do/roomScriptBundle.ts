// Resolves the server-side script bundle for a published game and loads it into
// a room's Lua runtime. The bundle is cached in Durable Object storage so a room
// that restarts does not re-read the manifest from D1.

import type { MochiEnv } from '../types/env';
import type { ServerLuaRuntime } from '../services/serverLua';
import { extractCollidersFromManifest, type RoomWorldCollider } from './roomWorldPhysics';

export interface RoomScriptBundle {
  versionId: string;
  code: string;
  events: string[];
}

interface ScriptEntry {
  id?: string;
  name?: string;
  code?: string;
  enabled?: boolean;
}

interface EventEntry {
  name?: string;
  direction?: string;
}

const CACHE_PREFIX = 'script_bundle:';

/** Extracts enabled server scripts and the toServer event registry from a manifest. */
export function extractScriptBundle(versionId: string, manifestJson: string): RoomScriptBundle | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(manifestJson);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const root = parsed as Record<string, unknown>;

  const scripts = Array.isArray(root.serverScripts) ? (root.serverScripts as ScriptEntry[]) : [];
  const code = scripts
    .filter((entry) => entry && typeof entry.code === 'string' && entry.enabled !== false)
    .map((entry) => `-- ${entry.name || entry.id || 'server script'}\n${entry.code}`)
    .join('\n\n');

  const events = (Array.isArray(root.remoteEvents) ? (root.remoteEvents as EventEntry[]) : [])
    .filter((entry) => entry && typeof entry.name === 'string')
    .filter((entry) => entry.direction === undefined || entry.direction === 'toServer')
    .map((entry) => entry.name as string);

  if (!code.trim()) return null;
  return { versionId, code, events };
}

export async function fetchScriptBundle(
  env: MochiEnv,
  gameId: string
): Promise<RoomScriptBundle | null> {
  if (!env.DB) return null;
  const row = await env.DB.prepare(
    `SELECT v.id AS version_id, v.manifest_json
       FROM games g
       JOIN game_versions v ON v.id = g.current_version_id
      WHERE g.id = ? AND g.status = 'published'`
  )
    .bind(gameId)
    .first<{ version_id: string; manifest_json: string }>();

  if (!row) return null;
  return extractScriptBundle(row.version_id, row.manifest_json);
}

/** Cheap pointer read so a republished game invalidates the cached bundle. */
export async function fetchCurrentVersionId(
  env: MochiEnv,
  gameId: string
): Promise<string | null> {
  if (!env.DB) return null;
  const row = await env.DB.prepare(
    `SELECT current_version_id FROM games WHERE id = ? AND status = 'published'`
  )
    .bind(gameId)
    .first<{ current_version_id: string | null }>();
  return row?.current_version_id ?? null;
}

type BundleStorage = DurableObjectStorage | undefined;

async function readCachedBundle(storage: BundleStorage, key: string): Promise<RoomScriptBundle | null> {
  if (!storage || typeof storage.get !== 'function') return null;
  try {
    return (await storage.get<RoomScriptBundle>(key)) ?? null;
  } catch {
    return null;
  }
}

async function writeCachedBundle(storage: BundleStorage, key: string, bundle: RoomScriptBundle): Promise<void> {
  if (!storage || typeof storage.put !== 'function') return;
  try {
    await storage.put(key, bundle);
  } catch {
    // Cache failures are non-fatal: the next connection re-reads D1.
  }
}

export interface RoomScriptResult {
  status: 'loaded' | 'cached' | 'none' | 'error';
  versionId?: string;
  handlers?: string[];
  error?: string;
}

/**
 * Loads the published script bundle into the room runtime. The cache is keyed by
 * game and validated against `current_version_id`, so republishing takes effect
 * on the next room start. Returns `none` when the game has no server scripts.
 */
export async function ensureRoomScript(
  env: MochiEnv,
  storage: BundleStorage,
  runtime: ServerLuaRuntime,
  gameId: string
): Promise<RoomScriptResult> {
  const key = CACHE_PREFIX + gameId;

  let currentVersion: string | null = null;
  try {
    currentVersion = await fetchCurrentVersionId(env, gameId);
  } catch (err) {
    return { status: 'error', error: err instanceof Error ? err.message : String(err) };
  }
  if (!currentVersion) return { status: 'none' };

  const cached = await readCachedBundle(storage, key);
  if (cached && cached.versionId === currentVersion) {
    return applyBundle(runtime, cached, 'cached');
  }

  let bundle: RoomScriptBundle | null = null;
  try {
    bundle = await fetchScriptBundle(env, gameId);
  } catch (err) {
    return { status: 'error', error: err instanceof Error ? err.message : String(err) };
  }
  if (!bundle) return { status: 'none' };

  await writeCachedBundle(storage, key, bundle);
  return applyBundle(runtime, bundle, 'loaded');
}

export function extractSpawnPointsFromManifest(manifestJson: string): Array<{ x: number; y: number; z: number }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(manifestJson);
  } catch {
    return [];
  }
  if (!parsed || typeof parsed !== 'object') return [];
  const root = parsed as { objects?: unknown[]; spawn?: { x?: number; y?: number; z?: number } };
  const objects = Array.isArray(root.objects) ? root.objects : [];
  const spawns: Array<{ x: number; y: number; z: number }> = [];
  for (const item of objects) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as {
      type?: unknown;
      position?: { x?: number; y?: number; z?: number };
      scale?: { y?: number };
    };
    if (obj.type !== 'spawn' || !obj.position) continue;
    const scaleY = typeof obj.scale?.y === 'number' ? Math.abs(obj.scale.y) : 0.4;
    spawns.push({
      x: typeof obj.position.x === 'number' ? obj.position.x : 0,
      y: (typeof obj.position.y === 'number' ? obj.position.y : 0) + scaleY / 2 + 1.0,
      z: typeof obj.position.z === 'number' ? obj.position.z : 0
    });
  }
  if (spawns.length === 0 && root.spawn && typeof root.spawn.x === 'number') {
    spawns.push({
      x: root.spawn.x,
      y: typeof root.spawn.y === 'number' ? root.spawn.y : 1.5,
      z: typeof root.spawn.z === 'number' ? root.spawn.z : 0
    });
  }
  return spawns;
}

export interface RoomWorldGeometry {
  spawns: Array<{ x: number; y: number; z: number }>;
  colliders: RoomWorldCollider[];
}

export async function fetchRoomWorldGeometry(
  env: MochiEnv,
  storage: BundleStorage,
  gameId: string
): Promise<RoomWorldGeometry> {
  if (!env.DB || !gameId) return { spawns: [], colliders: [] };
  try {
    const versionId = await fetchCurrentVersionId(env, gameId);
    if (!versionId) return { spawns: [], colliders: [] };
    const key = `world_geom:${gameId}`;
    if (storage && typeof storage.get === 'function') {
      const cached = await storage.get<{ versionId: string; spawns: Array<{ x: number; y: number; z: number }>; colliders: RoomWorldCollider[] }>(key);
      if (cached && cached.versionId === versionId && Array.isArray(cached.spawns) && Array.isArray(cached.colliders)) {
        return { spawns: cached.spawns, colliders: cached.colliders };
      }
    }
    const row = await env.DB.prepare(
      `SELECT manifest_json FROM game_versions WHERE id = ?`
    ).bind(versionId).first<{ manifest_json: string }>();
    const spawns = row?.manifest_json ? extractSpawnPointsFromManifest(row.manifest_json) : [];
    const colliders = row?.manifest_json ? extractCollidersFromManifest(row.manifest_json) : [];
    if (storage && typeof storage.put === 'function') {
      await storage.put(key, { versionId, spawns, colliders });
    }
    return { spawns, colliders };
  } catch {
    return { spawns: [], colliders: [] };
  }
}

export async function fetchRoomSpawnPoints(
  env: MochiEnv,
  storage: BundleStorage,
  gameId: string
): Promise<Array<{ x: number; y: number; z: number }>> {
  const geom = await fetchRoomWorldGeometry(env, storage, gameId);
  return geom.spawns;
}

async function applyBundle(
  runtime: ServerLuaRuntime,
  bundle: RoomScriptBundle,
  status: 'loaded' | 'cached'
): Promise<RoomScriptResult> {
  runtime.setEventAllowlist(bundle.events);
  const result = await runtime.loadScript(bundle.code);
  if (!result.success) {
    return { status: 'error', error: result.error, versionId: bundle.versionId };
  }
  return {
    status,
    versionId: bundle.versionId,
    handlers: runtime.getHandlerNames()
  };
}
