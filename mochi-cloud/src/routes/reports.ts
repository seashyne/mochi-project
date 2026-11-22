// In-game safety & bug report endpoints backed by Cloudflare D1

import { Hono } from 'hono';
import { MochiEnv, AppVariables } from '../types/env';
import { authMiddleware } from '../middleware/auth';

export const REPORT_TARGET_TYPES = ['player', 'world'] as const;
export const REPORT_CATEGORIES = ['cheating', 'harassment', 'inappropriate', 'bug', 'other'] as const;

export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];
export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export interface ReportRow {
  id: string;
  reporter_id: string;
  reporter_username: string;
  target_type: ReportTargetType;
  target_user_id: string | null;
  target_username: string | null;
  game_id: string | null;
  room_id: string | null;
  category: ReportCategory;
  description: string;
  status: string;
  created_at: string;
}

const MAX_SHORT_FIELD = 128;
const MIN_DESCRIPTION = 5;
const MAX_DESCRIPTION = 1000;

function trimOptional(value: unknown, maxLen = MAX_SHORT_FIELD): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  return clean ? clean.slice(0, maxLen) : null;
}

function formatReport(row: ReportRow) {
  return {
    id: row.id,
    targetType: row.target_type,
    targetUserId: row.target_user_id,
    targetUsername: row.target_username,
    gameId: row.game_id,
    roomId: row.room_id,
    category: row.category,
    description: row.description,
    status: row.status,
    createdAt: row.created_at
  };
}

export const reportsRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

// POST /api/v1/reports - Submit a player or world report from inside a game session
reportsRouter.post('/', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);

  const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== 'object') {
    return c.json({ error: 'Valid JSON body is required' }, 400);
  }

  const targetType = String(body.targetType ?? '') as ReportTargetType;
  if (!REPORT_TARGET_TYPES.includes(targetType)) {
    return c.json({ error: 'targetType must be player or world' }, 400);
  }

  const category = String(body.category ?? '') as ReportCategory;
  if (!REPORT_CATEGORIES.includes(category)) {
    return c.json({ error: 'Invalid report category' }, 400);
  }

  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (description.length < MIN_DESCRIPTION || description.length > MAX_DESCRIPTION) {
    return c.json(
      { error: `Description must be between ${MIN_DESCRIPTION} and ${MAX_DESCRIPTION} characters` },
      400
    );
  }

  const targetUserId = trimOptional(body.targetUserId);
  const targetUsername = trimOptional(body.targetUsername);
  if (targetType === 'player' && !targetUsername && !targetUserId) {
    return c.json({ error: 'Select or enter the player to report' }, 400);
  }

  const gameId = trimOptional(body.gameId);
  const roomId = trimOptional(body.roomId);
  const id = `rep_${crypto.randomUUID()}`;
  const createdAt = new Date().toISOString();

  await c.env.DB.prepare(
    `INSERT INTO player_reports
       (id, reporter_id, reporter_username, target_type, target_user_id, target_username, game_id, room_id, category, description, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      user.id,
      user.username,
      targetType,
      targetUserId,
      targetUsername,
      gameId,
      roomId,
      category,
      description,
      'open',
      createdAt
    )
    .run();

  return c.json(
    {
      success: true,
      report: formatReport({
        id,
        reporter_id: user.id,
        reporter_username: user.username,
        target_type: targetType,
        target_user_id: targetUserId,
        target_username: targetUsername,
        game_id: gameId,
        room_id: roomId,
        category,
        description,
        status: 'open',
        created_at: createdAt
      })
    },
    201
  );
});

// GET /api/v1/reports/mine - Return recent reports submitted by the signed-in user
reportsRouter.get('/mine', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);

  const res = await c.env.DB.prepare(
    `SELECT id, reporter_id, reporter_username, target_type, target_user_id, target_username, game_id, room_id, category, description, status, created_at
     FROM player_reports
     WHERE reporter_id = ?
     ORDER BY created_at DESC
     LIMIT 20`
  )
    .bind(user.id)
    .all<ReportRow>();

  return c.json(
    {
      success: true,
      reports: (res.results ?? []).map(formatReport)
    },
    200
  );
});
