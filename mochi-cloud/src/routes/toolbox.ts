// Public Creator Toolbox Marketplace routes (M32): list, publish with safety scan, and track inserts.

import { Hono } from 'hono';
import { authMiddleware } from '../middleware/auth';
import type { AppVariables, MochiEnv } from '../types/env';

export const toolboxRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

const VALID_KINDS = new Set(['model', 'script', 'material', 'ui']);
const UNSAFE_SCRIPT_RE = /\b(loadstring|eval|Function|setfenv|getfenv|os\.execute)\b|https?:\/\/[^\s'"]+webhook/i;

export function scanToolboxSafety(payloadJson: string): { safe: boolean; reason?: string } {
  if (UNSAFE_SCRIPT_RE.test(payloadJson)) {
    return { safe: false, reason: 'Potentially unsafe dynamic code execution or webhook call detected' };
  }
  return { safe: true };
}

toolboxRouter.get('/', async (c) => {
  const kind = c.req.query('kind')?.trim() || '';
  const query = c.req.query('q')?.trim() || '';
  let sql = 'SELECT id, creator_id, creator_name, kind, name, description, payload_json, uses_count, verified, has_unsafe_patterns, created_at FROM toolbox_items WHERE has_unsafe_patterns = 0';
  const bindings: unknown[] = [];

  if (kind && VALID_KINDS.has(kind)) {
    sql += ' AND kind = ?';
    bindings.push(kind);
  }
  if (query) {
    sql += ' AND (name LIKE ? OR description LIKE ?)';
    bindings.push(`%${query}%`, `%${query}%`);
  }
  sql += ' ORDER BY uses_count DESC, created_at DESC LIMIT 40';

  const res = await c.env.DB.prepare(sql).bind(...bindings).all<Record<string, unknown>>();
  const items = (res.results ?? []).map((r) => {
    let payload: unknown = {};
    try { payload = JSON.parse(String(r.payload_json || '{}')); } catch { payload = {}; }
    return {
      id: String(r.id),
      creatorId: String(r.creator_id),
      creatorName: String(r.creator_name || 'Creator'),
      kind: String(r.kind),
      name: String(r.name),
      description: String(r.description || ''),
      payload,
      usesCount: Number(r.uses_count ?? 0),
      verified: Number(r.verified ?? 0) === 1,
      createdAt: String(r.created_at)
    };
  });
  return c.json({ success: true, items }, 200);
});

toolboxRouter.post('/', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as {
    kind?: string;
    name?: string;
    description?: string;
    payload?: unknown;
  };
  const kind = (body.kind || 'model').trim();
  if (!VALID_KINDS.has(kind)) return c.json({ error: 'Invalid toolbox item kind' }, 400);
  const name = (body.name || '').trim().slice(0, 64);
  if (!name) return c.json({ error: 'Name is required' }, 400);

  const payloadJson = JSON.stringify(body.payload ?? {});
  if (payloadJson.length > 32 * 1024) return c.json({ error: 'Payload exceeds 32 KB limit' }, 400);

  const safety = scanToolboxSafety(payloadJson);
  if (!safety.safe) {
    return c.json({ error: safety.reason || 'Unsafe script blocked by toolbox scanner', flagged: true }, 422);
  }

  const id = `tb_${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();
  await c.env.DB
    .prepare(
      `INSERT INTO toolbox_items
         (id, creator_id, creator_name, kind, name, description, payload_json, uses_count, verified, has_unsafe_patterns, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1, 0, ?)`
    )
    .bind(id, user.id, user.username, kind, name, (body.description || '').trim().slice(0, 200), payloadJson, now)
    .run();

  return c.json({
    success: true,
    item: {
      id, creatorId: user.id, creatorName: user.username, kind, name,
      description: (body.description || '').trim(), payload: body.payload ?? {}, usesCount: 0, verified: true, createdAt: now
    }
  }, 201);
});

toolboxRouter.post('/:id/use', async (c) => {
  const id = c.req.param('id') || '';
  await c.env.DB.prepare('UPDATE toolbox_items SET uses_count = uses_count + 1 WHERE id = ?').bind(id).run();
  return c.json({ success: true }, 200);
});
