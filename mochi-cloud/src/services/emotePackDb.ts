// Emote packs: one shop purchase grants access to every emote in the group.

export interface EmotePack {
  id: string;
  creatorId: string;
  name: string;
  description: string | null;
  emoteIds: string[];
  price: number;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmotePackRow {
  id: string;
  creator_id: string;
  name: string;
  description: string | null;
  emote_ids: string;
  price: number;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface CreateEmotePackInput {
  id: string;
  creatorId: string;
  name: string;
  description: string | null;
  emoteIds: string[];
  price: number;
}

export function parseEmoteIds(json: string | null | undefined): string[] {
  if (!json) return [];
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function mapEmotePack(row: EmotePackRow): EmotePack {
  return {
    id: row.id,
    creatorId: row.creator_id,
    name: row.name,
    description: row.description,
    emoteIds: parseEmoteIds(row.emote_ids),
    price: row.price,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export async function createEmotePack(db: D1Database, input: CreateEmotePackInput): Promise<EmotePack> {
  const now = new Date().toISOString();
  await db.prepare(
    `INSERT INTO emote_packs (id, creator_id, name, description, emote_ids, price, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'approved', ?, ?)`
  ).bind(
    input.id, input.creatorId, input.name, input.description,
    JSON.stringify(input.emoteIds), input.price, now, now
  ).run();
  return {
    id: input.id,
    creatorId: input.creatorId,
    name: input.name,
    description: input.description,
    emoteIds: input.emoteIds,
    price: input.price,
    status: 'approved',
    createdAt: now,
    updatedAt: now
  };
}

export async function getEmotePack(db: D1Database, id: string): Promise<EmotePack | null> {
  const row = await db.prepare('SELECT * FROM emote_packs WHERE id = ? LIMIT 1').bind(id).first<EmotePackRow>();
  return row ? mapEmotePack(row) : null;
}

export async function listEmotePacks(db: D1Database, limit = 30): Promise<EmotePack[]> {
  const rows = await db.prepare(
    "SELECT * FROM emote_packs WHERE status = 'approved' ORDER BY created_at DESC LIMIT ?"
  ).bind(Math.min(Math.max(limit, 1), 60)).all<EmotePackRow>();
  return (rows.results ?? []).map(mapEmotePack);
}

/** Owning the pack shop item grants every emote inside it. */
export async function ownsEmotePack(db: D1Database, userId: string, pack: EmotePack): Promise<boolean> {
  if (pack.price <= 0) return true;
  const row = await db.prepare(
    'SELECT user_id FROM inventory WHERE user_id = ? AND item_id = ? LIMIT 1'
  ).bind(userId, pack.id).first<{ user_id: string }>();
  return Boolean(row);
}

/** Pack emotes plus individually equipped emotes, deduplicated. */
export function effectiveEmoteIds(pack: EmotePack | null, individual: string[]): string[] {
  const ids = [...(pack?.emoteIds ?? []), ...individual];
  return [...new Set(ids)].slice(0, 8);
}
