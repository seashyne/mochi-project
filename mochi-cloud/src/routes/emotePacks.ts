// Creator animation packs: publish a group of emotes behind one shop item and
// grant access to the whole group on purchase.

import { Hono } from 'hono';
import { MochiEnv, AppVariables } from '../types/env';
import { authMiddleware, optionalAuthMiddleware } from '../middleware/auth';
import { checkPublishText } from '../services/displayNamePolicy';
import { describeAvatarAsset } from '../services/avatarAssetDb';
import { createShopItem } from '../services/shopDb';
import { createEmotePack, getEmotePack, listEmotePacks, ownsEmotePack } from '../services/emotePackDb';

export const MAX_PACK_EMOTES = 8;

export const emotePacksRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

// GET /api/v1/avatars/emote-packs - public list of published packs
emotePacksRouter.get('/emote-packs', optionalAuthMiddleware, async (c) => {
  const packs = await listEmotePacks(c.env.DB);
  const user = c.get('user');
  const withOwnership = await Promise.all(packs.map(async (pack) => ({
    ...pack,
    owned: user ? await ownsEmotePack(c.env.DB, user.id, pack) : false
  })));
  return c.json({ success: true, packs: withOwnership }, 200);
});

// POST /api/v1/avatars/emote-packs - creator publishes a pack through the real registry
emotePacksRouter.post('/emote-packs', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => null)) as {
    name?: unknown; description?: unknown; emoteIds?: unknown; price?: unknown;
  } | null;
  if (!body || typeof body !== 'object') return c.json({ error: 'Valid JSON body is required' }, 400);
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 64) : '';
  if (!name) return c.json({ error: 'Pack name is required' }, 400);
  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 280) : null;
  const textError = checkPublishText(name, description);
  if (textError) return c.json({ error: textError }, 400);
  if (!Array.isArray(body.emoteIds) || body.emoteIds.length === 0 || body.emoteIds.length > MAX_PACK_EMOTES) {
    return c.json({ error: `Provide between 1 and ${MAX_PACK_EMOTES} emote ids` }, 400);
  }
  const emoteIds = [...new Set(body.emoteIds.filter((id): id is string => typeof id === 'string' && id.length <= 128))];
  if (emoteIds.length !== body.emoteIds.length) return c.json({ error: 'Invalid emote id' }, 400);

  const viewer = { userId: user.id, role: user.role, shareTokenHash: null };
  for (const id of emoteIds) {
    const descriptor = await describeAvatarAsset(c.env.DB, c.env, id, viewer);
    if (descriptor.slot !== 'emote' || descriptor.status !== 'active' || !descriptor.render) {
      return c.json({ error: `Emote ${id} is not available` }, 400);
    }
  }
  const price = typeof body.price === 'number' && body.price >= 0 ? Math.floor(body.price) : 0;
  const id = `pack_${crypto.randomUUID().slice(0, 10)}`;
  const pack = await createEmotePack(c.env.DB, {
    id, creatorId: user.id, name, description, emoteIds, price
  });
  await createShopItem(c.env.DB, {
    id: pack.id,
    creatorId: user.id,
    slot: 'emote_pack',
    name,
    description,
    price,
    status: 'approved',
    assetKey: null,
    thumbKey: null
  });
  return c.json({ success: true, pack }, 201);
});

// GET /api/v1/avatars/emote-packs/available-emotes - the creator's own published emotes.
// A pack can only group emotes the creator already owns, so this list is the
// publisher's real source of choices (no sample rows).
emotePacksRouter.get('/emote-packs/available-emotes', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const rows = await c.env.DB.prepare(
    `SELECT si.id, si.name FROM shop_items si
     JOIN avatar_assets aa ON aa.asset_id = si.id AND aa.status = 'active'
     WHERE si.creator_id = ? AND si.slot = 'emote' AND si.status = 'approved'
     ORDER BY si.created_at DESC LIMIT 60`
  ).bind(user.id).all<{ id: string; name: string }>();
  return c.json({
    success: true,
    emotes: (rows.results ?? []).map((row) => ({ id: row.id, name: row.name || row.id }))
  }, 200);
});

// GET /api/v1/avatars/emote-packs/:id - one pack with ownership
emotePacksRouter.get('/emote-packs/:id', optionalAuthMiddleware, async (c) => {
  const pack = await getEmotePack(c.env.DB, c.req.param('id') || '');
  if (!pack || pack.status !== 'approved') return c.json({ error: 'Pack not found' }, 404);
  const user = c.get('user');
  return c.json({
    success: true,
    pack: { ...pack, owned: user ? await ownsEmotePack(c.env.DB, user.id, pack) : false }
  }, 200);
});
