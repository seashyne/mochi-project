import { Hono } from 'hono';
import { MochiEnv, AppVariables } from '../types/env';
import { authMiddleware, resolveRequestToken, verifyToken } from '../middleware/auth';
import { resolveJwtSecret } from '../middleware/jwtSecret';
import { isSessionRevoked } from '../services/sessionDb';
import { DEFAULT_ROOM_CAPACITY, pickRoomShard, publicGameRoom, shardRoomId } from '../services/roomShards';
import { resolveRoomTransport } from '../services/roomRouting';
import { buildPrivateRoomId, findPrivateServerByCode } from '../services/teleportService';
import { canAccessGamePlayability, findGameByIdOrSlug } from '../services/db';

const MAX_SERVER_SCRIPT_BYTES = 128 * 1024;

export const roomsRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

async function resolveRoomGame(db: D1Database | undefined, rawRoomId: string) {
  if (!db) return null;
  const base = rawRoomId.toLowerCase().trim().split('#')[0];
  const slug = base.startsWith('room_') ? base.slice('room_'.length) : base;
  if (!slug) return null;
  return findGameByIdOrSlug(db, slug);
}

function canonicalRoom(raw: string, game: { slug: string } | null) {
  const key = raw.toLowerCase().trim();
  if (!game || !key.startsWith('room_')) return key;
  return key.replace(/^[^#]+/, publicGameRoom(game.slug));
}

// GET /api/v1/rooms/:id/ws - Upgrade HTTP request to WebSocket multiplayer game room
roomsRouter.get('/:id/ws', async (c) => {
  const roomId = c.req.param('id');
  if (!roomId || roomId.trim().length === 0) {
    return c.json({ error: 'Room ID is required' }, 400);
  }

  const upgradeHeader = c.req.header('Upgrade');
  if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
    return c.json(
      { error: 'Expected Upgrade: websocket header for realtime multiplayer room' },
      426
    );
  }

  if (!c.env.GAME_ROOM) {
    return c.json(
      { error: 'Durable Object multiplayer namespace GAME_ROOM is not available' },
      503
    );
  }

  // Browser sockets send their session token in the URL. Only signed accounts can
  // supply profile IDs. Anonymous connections still count, with per-socket IDs.
  const token = resolveRequestToken(c)?.token || c.req.query('token');
  const user = token ? await verifyToken<NonNullable<AppVariables['user']>>(token, resolveJwtSecret(c.env)) : null;
  if (token && (!user?.id || !user.username || (user.sid && c.env.DB && await isSessionRevoked(c.env.DB, user.sid)))) {
    return c.json({ error: 'Invalid session' }, 401);
  }

  // Resolve the shard: an explicit ?shard= pins one (so friends can meet), an id
  // that already carries a shard suffix is used as-is, otherwise fill in order.
  const requestedShard = c.req.query('shard');
  const accessCode = c.req.query('accessCode')?.trim();
  const game = await resolveRoomGame(c.env.DB, roomId);
  const baseRoomId = canonicalRoom(roomId, game);
  const capacity = game?.maxPlayers ?? DEFAULT_ROOM_CAPACITY;

  let targetRoomId: string;
  let shardIndex: number | null = null;

  if (accessCode) {
    if (!c.env.DB) return c.json({ error: 'Database unavailable' }, 503);
    const priv = await findPrivateServerByCode(c.env.DB, accessCode);
    if (!priv || !game || priv.game_id !== game.id) {
      return c.json({ error: 'Invalid or expired private server access code' }, 403);
    }
    if (game.allowPrivateServers === false) {
      return c.json({ error: 'Private servers are disabled for this experience' }, 403);
    }
    const allowed = await canAccessGamePlayability(c.env.DB, game, user);
    if (!allowed) {
      return c.json({ error: 'Forbidden: This experience is restricted' }, 403);
    }
    targetRoomId = buildPrivateRoomId(baseRoomId, accessCode);
  } else {
    if (game) {
      const allowed = await canAccessGamePlayability(c.env.DB, game, user);
      if (!allowed) return c.json({ error: 'Forbidden: This experience is restricted' }, 403);
    }
    if (requestedShard !== undefined && /^\d+$/.test(requestedShard)) {
      shardIndex = Number(requestedShard);
      targetRoomId = shardRoomId(baseRoomId.split('#')[0], shardIndex);
    } else if (baseRoomId.includes('#')) {
      targetRoomId = baseRoomId;
      const parsed = Number(baseRoomId.split('#')[1]);
      shardIndex = Number.isFinite(parsed) ? parsed : null;
    } else {
      const picked = await pickRoomShard(c.env, baseRoomId, capacity);
      targetRoomId = picked.roomId;
      shardIndex = picked.shard;
    }
  }

  const doId = c.env.GAME_ROOM.idFromName(targetRoomId);
  const stub = c.env.GAME_ROOM.get(doId);

  const url = new URL(c.req.url);
  url.searchParams.delete('token');
  url.searchParams.set('playerId', user?.id ?? `guest:${crypto.randomUUID()}`);
  if (user) url.searchParams.set('username', user.username);
  if (game) url.searchParams.set('gameId', game.id);
  const forwarded = new Request(url, c.req.raw);
  if (shardIndex !== null) forwarded.headers.set('x-mochi-shard', String(shardIndex));
  if (game?.maxPlayers) forwarded.headers.set('x-mochi-max-players', String(game.maxPlayers));
  return stub.fetch(forwarded);
});

// GET /api/v1/rooms/:id/assign - Resolve which shard a new player should join
roomsRouter.get('/:id/assign', async (c) => {
  const roomId = c.req.param('id');
  if (!roomId || roomId.trim().length === 0) {
    return c.json({ error: 'Room ID is required' }, 400);
  }

  const requested = Number(c.req.query('capacity'));
  const game = Number.isFinite(requested) && requested > 0 ? null : await resolveRoomGame(c.env.DB, roomId);
  const capacity =
    Number.isFinite(requested) && requested > 0
      ? requested
      : game?.maxPlayers ?? DEFAULT_ROOM_CAPACITY;
  const requestedShard = c.req.query('shard');
  const baseRoomId = canonicalRoom(roomId, game);
  const shard =
    requestedShard !== undefined && /^\d+$/.test(requestedShard)
      ? {
          roomId: shardRoomId(baseRoomId.split('#')[0], Number(requestedShard)),
          shard: Number(requestedShard),
          players: 0,
          capacity
        }
      : baseRoomId.includes('#')
        ? {
            roomId: baseRoomId,
            shard: Number.isFinite(Number(baseRoomId.split('#')[1])) ? Number(baseRoomId.split('#')[1]) : 0,
            players: 0,
            capacity
          }
        : await pickRoomShard(c.env, baseRoomId, capacity);
  const preferDedicated = c.req.query('prefer') === 'dedicated';
  const regionHint = c.req.query('region') || c.req.header('cf-ipcountry') || null;
  const routing = resolveRoomTransport(c.env, {
    roomId: shard.roomId,
    shard: shard.shard,
    capacity: shard.capacity,
    preferDedicated,
    regionHint
  });

  return c.json({
    baseRoomId: roomId,
    roomId: shard.roomId,
    shard: shard.shard,
    players: shard.players,
    capacity: shard.capacity,
    ...routing
  });
});

// GET /api/v1/rooms/:id/info - Room discovery and status check
roomsRouter.get('/:id/info', (c) => {
  const roomId = c.req.param('id');
  return c.json({
    roomId,
    protocol: 'mochi-realtime-v1',
    endpoint: `/api/v1/rooms/${roomId}/ws`
  });
});

// POST /api/v1/rooms/:id/script - Load the authoritative server script into the
// room's Durable Object. `events` carries the declared remote event registry so
// undeclared client RPCs are rejected before reaching a handler.
roomsRouter.post('/:id/script', authMiddleware, async (c) => {
  const roomId = c.req.param('id');
  if (!roomId || !roomId.trim()) return c.json({ error: 'Room ID is required' }, 400);
  if (!c.env.GAME_ROOM) {
    return c.json({ error: 'Durable Object multiplayer namespace GAME_ROOM is not available' }, 503);
  }

  let body: { code?: unknown; events?: unknown };
  try {
    body = (await c.req.json()) as { code?: unknown; events?: unknown };
  } catch {
    return c.json({ error: 'Invalid JSON body' }, 400);
  }

  if (typeof body.code !== 'string' || !body.code.trim()) {
    return c.json({ error: 'code is required' }, 400);
  }
  if (new TextEncoder().encode(body.code).length > MAX_SERVER_SCRIPT_BYTES) {
    return c.json({ error: `Server script exceeds ${MAX_SERVER_SCRIPT_BYTES} bytes` }, 400);
  }

  const events = Array.isArray(body.events)
    ? body.events.filter((entry): entry is string => typeof entry === 'string')
    : null;

  const doId = c.env.GAME_ROOM.idFromName(roomId.toLowerCase().trim());
  const stub = c.env.GAME_ROOM.get(doId);
  const response = await stub.fetch(
    new Request('https://room.internal/script', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: body.code, events })
    })
  );

  const result = (await response.json()) as Record<string, unknown>;
  return c.json(result, response.ok ? 200 : 400);
});
