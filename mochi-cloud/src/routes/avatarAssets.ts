// Batch descriptor resolution and server-authoritative appearance manifests.
// Mounted ahead of avatarsRouter so /assets/resolve and /:userId/appearance are
// never swallowed by the /:userId catch-all.

import { Hono } from 'hono';
import { MochiEnv, AppVariables } from '../types/env';
import { optionalAuthMiddleware } from '../middleware/auth';
import { getAvatarByUserId } from '../services/avatarDb';
import { getShopItemById, isItemOwned } from '../services/shopDb';
import {
  describeAvatarAsset,
  WEARABLE_SLOTS,
  type AssetDescriptor
} from '../services/avatarAssetDb';
import type { AccessViewer } from '../services/assetAccess';
import { DEFAULT_STARTER_AVATAR, type UserAvatar } from '../models/avatar';
import { effectiveEmoteIds, getEmotePack } from '../services/emotePackDb';

export const MAX_RESOLVE_IDS = 32;

const LAYER_FIELDS: Record<(typeof WEARABLE_SLOTS)[number], keyof UserAvatar> = {
  hat: 'hatId',
  shirt: 'shirtId',
  pants: 'pantsId',
  face: 'faceId',
  hair: 'hairId',
  back: 'backId',
  skin: 'skinId',
  headDecal: 'headDecalId',
  wrist: 'wristId',
  waist: 'waistId'
};

export const avatarAssetsRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

avatarAssetsRouter.use('*', optionalAuthMiddleware);

function viewerOf(c: { get: (key: 'user') => AppVariables['user'] }): AccessViewer {
  const user = c.get('user');
  return { userId: user?.id ?? null, role: user?.role ?? null, shareTokenHash: null };
}

function colorsOf(avatar: UserAvatar) {
  return {
    headColor: avatar.headColor,
    torsoColor: avatar.torsoColor,
    leftArmColor: avatar.leftArmColor,
    rightArmColor: avatar.rightArmColor,
    leftLegColor: avatar.leftLegColor,
    rightLegColor: avatar.rightLegColor
  };
}

/** A layer is visible only when the asset resolves to a render for this viewer. */
async function layerAllowed(
  db: D1Database,
  env: MochiEnv,
  assetId: string,
  slot: string,
  viewer: AccessViewer
): Promise<boolean> {
  const descriptor = await describeAvatarAsset(db, env, assetId, viewer);
  // describeAvatarAsset withholds the render for blocked assets and for
  // delisted assets the viewer does not own.
  if (!descriptor.render || descriptor.slot !== slot) return false;
  const item = await getShopItemById(db, assetId);
  if (item && item.price > 0 && viewer.userId) {
    return isItemOwned(db, viewer.userId, assetId);
  }
  return true;
}

// GET /api/v1/avatars/assets/resolve?ids=a,b,c - batch render descriptors
avatarAssetsRouter.get('/assets/resolve', async (c) => {
  const raw = c.req.query('ids') ?? '';
  const ids = [...new Set(raw.split(',').map((id) => id.trim()).filter(Boolean))];
  if (ids.length > MAX_RESOLVE_IDS) {
    return c.json({ error: `At most ${MAX_RESOLVE_IDS} ids per request` }, 400);
  }

  const viewer = viewerOf(c);
  const descriptors: AssetDescriptor[] = [];
  for (const id of ids) {
    descriptors.push(await describeAvatarAsset(c.env.DB, c.env, id, viewer));
  }
  const viewerSpecific = descriptors.some((d) => d.render?.type === 'glb');
  c.header('Cache-Control', viewerSpecific ? 'no-store' : 'public, max-age=300');
  return c.json({ descriptors }, 200);
});

// GET /api/v1/avatars/:userId/appearance - never returns a file URL
avatarAssetsRouter.get('/:userId/appearance', async (c) => {
  const userId = c.req.param('userId');
  if (!userId) return c.json({ error: 'User ID is required' }, 400);

  const avatar = await getAvatarByUserId(c.env.DB, userId);
  const effective = avatar ?? { userId, ...DEFAULT_STARTER_AVATAR, updatedAt: new Date().toISOString() };
  const identity = await c.env.DB
    .prepare('SELECT rig_id, appearance_version FROM user_avatars WHERE user_id = ?')
    .bind(userId)
    .first<{ rig_id?: string; appearance_version?: number }>();

  const viewer = viewerOf(c);
  const layers: Record<string, string | null> = {};
  for (const slot of WEARABLE_SLOTS) {
    const id = effective[LAYER_FIELDS[slot]];
    const value = typeof id === 'string' && id ? id : null;
    layers[slot] = value && await layerAllowed(c.env.DB, c.env, value, slot, viewer) ? value : null;
  }

  const pack = effective.emotePackId ? await getEmotePack(c.env.DB, effective.emotePackId) : null;
  const emoteIds = effectiveEmoteIds(pack && pack.status === 'approved' ? pack : null, effective.emoteIds ?? []);

  c.header('Cache-Control', 'public, max-age=60');
  return c.json({
    userId,
    rigId: identity?.rig_id ?? 'r6',
    appearanceVersion: identity?.appearance_version ?? 1,
    colors: colorsOf(effective),
    layers,
    emotePackId: pack && pack.status === 'approved' ? pack.id : null,
    emoteIds
  }, 200);
});
