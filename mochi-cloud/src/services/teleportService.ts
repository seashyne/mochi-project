// M30 Cross-Game Teleportation & Private (Reserved) Server management.

import { signToken, verifyToken } from '../middleware/auth';
import { canAccessGamePlayability, findGameByIdOrSlug } from './gameDb';
import type { MochiEnv } from '../types/env';
import { resolveJwtSecret } from '../middleware/jwtSecret';

export interface PrivateServerRecord {
  id: string;
  gameId: string;
  ownerId: string;
  accessCode: string;
  name: string;
  maxPlayers: number;
  roomId: string;
  createdAt: string;
}

export interface TeleportTicketPayload {
  kind: 'teleport';
  sub: string;
  targetGameId: string;
  targetSlug: string;
  targetTitle: string;
  shard: number | null;
  accessCode: string | null;
  roomId: string;
  teleportData: unknown;
}

interface PrivateServerRow {
  id: string;
  game_id: string;
  owner_id: string;
  access_code: string;
  name: string;
  max_players: number;
  active: number;
  created_at: string;
}

function resolveSecret(env: MochiEnv): string {
  return resolveJwtSecret(env);
}

export function buildPrivateRoomId(baseRoomId: string, accessCode: string): string {
  const cleanBase = baseRoomId.toLowerCase().trim().split('#')[0];
  return `${cleanBase}#vip-${accessCode.trim()}`;
}

export async function findPrivateServerByCode(
  db: D1Database,
  accessCode: string
): Promise<PrivateServerRow | null> {
  const clean = accessCode.trim();
  if (!clean) return null;
  return db
    .prepare(
      `SELECT id, game_id, owner_id, access_code, name, max_players, active, created_at
         FROM private_servers WHERE access_code = ? AND active = 1 LIMIT 1`
    )
    .bind(clean)
    .first<PrivateServerRow>();
}

export async function reservePrivateServer(
  db: D1Database,
  gameIdOrSlug: string,
  ownerId: string,
  name = 'Private Server',
  maxPlayers = 12
): Promise<PrivateServerRecord | null> {
  const game = await findGameByIdOrSlug(db, gameIdOrSlug);
  if (!game) return null;
  if (game.allowPrivateServers === false) return null;

  const id = `srv_${crypto.randomUUID().slice(0, 12)}`;
  const accessCode = `vip_${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;
  const cleanName = name.trim().slice(0, 48) || 'Private Server';
  const cap = Math.min(50, game.maxPlayers ?? 50);
  const clampedMax = Math.max(1, Math.min(cap, Math.trunc(maxPlayers) || 12));
  const now = new Date().toISOString();

  await db
    .prepare(
      `INSERT INTO private_servers (id, game_id, owner_id, access_code, name, max_players, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
    )
    .bind(id, game.id, ownerId, accessCode, cleanName, clampedMax, now)
    .run();

  return {
    id,
    gameId: game.id,
    ownerId,
    accessCode,
    name: cleanName,
    maxPlayers: clampedMax,
    roomId: buildPrivateRoomId(`room_${game.slug}`, accessCode),
    createdAt: now
  };
}

export async function listPrivateServers(
  db: D1Database,
  gameIdOrSlug: string,
  ownerId: string
): Promise<PrivateServerRecord[] | null> {
  const game = await findGameByIdOrSlug(db, gameIdOrSlug);
  if (!game) return null;

  const res = await db
    .prepare(
      `SELECT id, game_id, owner_id, access_code, name, max_players, active, created_at
         FROM private_servers
        WHERE game_id = ? AND owner_id = ? AND active = 1
        ORDER BY created_at DESC LIMIT 20`
    )
    .bind(game.id, ownerId)
    .all<PrivateServerRow>();

  return (res.results ?? []).map((r) => ({
    id: r.id,
    gameId: r.game_id,
    ownerId: r.owner_id,
    accessCode: r.access_code,
    name: r.name,
    maxPlayers: Number(r.max_players),
    roomId: buildPrivateRoomId(`room_${game.slug}`, r.access_code),
    createdAt: r.created_at
  }));
}

export async function createTeleportTicket(
  db: D1Database,
  env: MochiEnv,
  userId: string,
  input: { targetGameId: string; shard?: number | null; accessCode?: string | null; teleportData?: unknown }
): Promise<{
  ticket?: string;
  payload?: TeleportTicketPayload;
  error?: string;
  status?: 403 | 404;
}> {
  const game = await findGameByIdOrSlug(db, input.targetGameId);
  if (!game) return { error: 'Target game not found', status: 404 };
  if (game.status !== 'published' && game.creatorId !== userId) {
    return { error: 'Target game is not published', status: 403 };
  }

  let accessCode: string | null = null;
  let roomId = `room_${game.slug}`;
  if (input.accessCode && input.accessCode.trim()) {
    const priv = await findPrivateServerByCode(db, input.accessCode);
    if (!priv || priv.game_id !== game.id) {
      return { error: 'Private server access code is invalid or expired', status: 403 };
    }
    accessCode = priv.access_code;
    roomId = buildPrivateRoomId(roomId, accessCode);
  } else {
    const allowed = await canAccessGamePlayability(db, game, { id: userId });
    if (!allowed) {
      return { error: 'Forbidden: Target experience is restricted', status: 403 };
    }
  }

  const shard =
    accessCode === null && typeof input.shard === 'number' && Number.isFinite(input.shard) && input.shard >= 0
      ? Math.trunc(input.shard)
      : null;

  const payload: TeleportTicketPayload = {
    kind: 'teleport',
    sub: userId,
    targetGameId: game.id,
    targetSlug: game.slug,
    targetTitle: game.title,
    shard,
    accessCode,
    roomId,
    teleportData: input.teleportData ?? null
  };

  const ticket = await signToken(payload as unknown as Record<string, unknown>, resolveSecret(env), 300);
  return { ticket, payload };
}

export async function verifyTeleportTicket(
  env: MochiEnv,
  ticket: string,
  userId: string
): Promise<TeleportTicketPayload | null> {
  const payload = await verifyToken<TeleportTicketPayload>(ticket, resolveSecret(env));
  if (!payload || payload.kind !== 'teleport' || payload.sub !== userId) return null;
  return payload;
}
