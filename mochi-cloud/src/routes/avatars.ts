// Avatar HTTP endpoints for retrieving and customizing 3D player avatars

import { Hono } from 'hono';
import { MochiEnv, AppVariables } from '../types/env';
import { authMiddleware } from '../middleware/auth';
import {
  getAvatarByUserId,
  provisionDefaultAvatar,
  updateAvatar
} from '../services/avatarDb';
import { findUserById } from '../services/userDb';
import { createShopItem, getShopItemById, isItemOwned } from '../services/shopDb';
import { isValidAccessId } from '../services/assetAccessKeys';
import { UpdateAvatarInput, isValidHexColor, BODY_PARTS, type BodyPart } from '../models/avatar';
import { getEmotePack, ownsEmotePack } from '../services/emotePackDb';
import { AVATAR_CATALOG } from '../models/avatarCatalog';
import { checkPublishText } from '../services/displayNamePolicy';
import { describeAvatarAsset, listAvatarAssets, registerAvatarAsset } from '../services/avatarAssetDb';
import type { AccessViewer } from '../services/assetAccess';
import type { CosmeticSlot } from '../models/shop';

export const avatarsRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

// GET /api/v1/avatars/catalog - Public accessory catalog, must precede the :userId route
avatarsRouter.get('/catalog', async (c) => {
  // The registry is the source of truth. The in-code catalog is only a
  // pre-migration fallback for databases that have not run migration 0038.
  const rows = await listAvatarAssets(c.env.DB);
  const items = rows.length > 0
    ? rows.map((row) => ({
        id: row.assetId,
        kind: row.kind,
        name: row.displayName ?? row.assetId,
        style: row.primitiveStyle ?? row.renderType,
        color: row.color ?? '#9fb0ca'
      }))
    : AVATAR_CATALOG;
  return c.json({ success: true, items }, 200);
});

// GET /api/v1/avatars/me - Fetch authenticated user's 3D avatar
avatarsRouter.get('/me', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  const avatar = await provisionDefaultAvatar(c.env.DB, user.id);
  return c.json({ success: true, avatar }, 200);
});

// PUT /api/v1/avatars/me - Update customizable avatar attributes and colors
avatarsRouter.put('/me', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  const body = ((await c.req.json().catch(() => ({}))) ?? {}) as UpdateAvatarInput;

  // Validate color format if supplied
  const colorFields: (keyof UpdateAvatarInput)[] = [
    'headColor',
    'torsoColor',
    'leftArmColor',
    'rightArmColor',
    'leftLegColor',
    'rightLegColor'
  ];

  for (const field of colorFields) {
    const val = body[field];
    if (typeof val === 'string' && !isValidHexColor(val)) {
      return c.json(
        { error: `Invalid color format for ${field}. Expected 3 or 6 digit hex (e.g. #0284c7)` },
        400
      );
    }
  }

  const accessoryFields: { field: keyof UpdateAvatarInput; kind: string }[] = [
    { field: 'hatId', kind: 'hat' },
    { field: 'shirtId', kind: 'shirt' },
    { field: 'pantsId', kind: 'pants' },
    { field: 'faceId', kind: 'face' },
    { field: 'hairId', kind: 'hair' },
    { field: 'backId', kind: 'back' },
    { field: 'skinId', kind: 'skin' },
    { field: 'headDecalId', kind: 'headDecal' },
    { field: 'wristId', kind: 'wrist' },
    { field: 'waistId', kind: 'waist' }
  ];

  for (const { field, kind } of accessoryFields) {
    const val = body[field] as string | null | undefined;
    if (val === undefined || val === null || val === '') continue;
    if (typeof val !== 'string') {
      return c.json({ error: `Invalid identifier for ${kind}` }, 400);
    }

    // Registry is authoritative: active asset, correct slot, readable bytes.
    const viewer: AccessViewer = { userId: user.id, role: user.role, shareTokenHash: null };
    const descriptor = await describeAvatarAsset(c.env.DB, c.env, val, viewer);
    const shopItem = await getShopItemById(c.env.DB, val);
    const registryUsable = (descriptor.status === 'active' || descriptor.status === 'delisted')
      && descriptor.slot === kind && Boolean(descriptor.render);
    // A pre-registry shop item stays equippable while creators migrate their
    // catalog. Explicitly delisted or blocked registry rows never get this path.
    const legacyShopItem = descriptor.status === 'unknown' && shopItem?.slot === kind;
    if (!registryUsable && !legacyShopItem) {
      return c.json(
        { error: `Unknown ${kind} identifier. Fetch /api/v1/avatars/catalog for available items` },
        400
      );
    }

    if (shopItem) {
      if (shopItem.slot !== kind) {
        return c.json({ error: `Item ${val} does not match slot ${kind}` }, 400);
      }
      if (shopItem.price > 0) {
        const owned = await isItemOwned(c.env.DB, user.id, val);
        if (!owned) {
          return c.json(
            { error: `You do not own item ${val}. Please purchase it in the shop first.` },
            403
          );
        }
      }
    }
  }

  if (body.partIds !== undefined) {
    if (!body.partIds || typeof body.partIds !== 'object' || Array.isArray(body.partIds)) {
      return c.json({ error: 'partIds must be an object' }, 400);
    }
    const viewer: AccessViewer = { userId: user.id, role: user.role, shareTokenHash: null };
    for (const [part, id] of Object.entries(body.partIds)) {
      if (!BODY_PARTS.includes(part as BodyPart) || typeof id !== 'string' || id.length > 128) {
        return c.json({ error: `Unknown body part ${part}` }, 400);
      }
      if (!id) continue;
      const descriptor = await describeAvatarAsset(c.env.DB, c.env, id, viewer);
      if (descriptor.status !== 'active' || descriptor.slot !== part || !descriptor.render) {
        return c.json({ error: `Unknown ${part} body part identifier` }, 400);
      }
      const shopItem = await getShopItemById(c.env.DB, id);
      if (shopItem && shopItem.price > 0 && !(await isItemOwned(c.env.DB, user.id, id))) {
        return c.json({ error: `You do not own body part ${id}` }, 403);
      }
    }
  }

  if (body.emoteIds !== undefined) {
    if (!Array.isArray(body.emoteIds)) {
      return c.json({ error: 'emoteIds must be an array of strings' }, 400);
    }
    if (body.emoteIds.length > 4) {
      return c.json({ error: 'Maximum 4 equipped emotes allowed' }, 400);
    }
  }

  if (body.emotePackId !== undefined) {
    const packId = body.emotePackId;
    if (typeof packId !== 'string' || packId.length > 128) {
      return c.json({ error: 'Invalid emotePackId' }, 400);
    }
    if (packId) {
      const pack = await getEmotePack(c.env.DB, packId);
      if (!pack || pack.status !== 'approved') {
        return c.json({ error: 'Emote pack not found' }, 404);
      }
      if (!(await ownsEmotePack(c.env.DB, user.id, pack))) {
        return c.json({ error: 'You do not own this emote pack' }, 403);
      }
    }
  }

  const updated = await updateAvatar(c.env.DB, user.id, body);
  return c.json({ success: true, avatar: updated }, 200);
});

const SLOT_MAX_EXTENTS: Record<string, [number, number, number]> = {
  hat: [1.6, 1.6, 1.6],
  hair: [1.6, 1.6, 1.6],
  face: [1.2, 1.0, 1.0],
  shirt: [2.2, 2.2, 1.8],
  back: [2.4, 2.4, 2.2],
  pants: [2.0, 2.2, 1.6]
};

// POST /api/v1/avatars/ugc - Publish creator UGC 3D accessory (.glb) validated by bounds & triangle budget
avatarsRouter.post('/ugc', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as {
    slot?: string; name?: string; description?: string; price?: number;
    assetKey?: string; triangleCount?: number; extents?: [number, number, number];
  };
  const slot = (body.slot || '').trim();
  const limit = SLOT_MAX_EXTENTS[slot];
  if (!limit) return c.json({ error: 'Invalid wearable slot for UGC mesh' }, 400);
  if (!body.name?.trim()) return c.json({ error: 'Accessory name is required' }, 400);
  const textError = checkPublishText(body.name.trim(), body.description);
  if (textError) return c.json({ error: textError }, 400);

  const tris = Math.trunc(Number(body.triangleCount ?? 0));
  if (!Number.isFinite(tris) || tris < 1 || tris > 2500) {
    return c.json({ error: 'Triangle count must be between 1 and 2500' }, 400);
  }
  const ex = Array.isArray(body.extents) ? body.extents.map(Number) : [0.5, 0.5, 0.5];
  if (ex.length !== 3 || ex.some((v) => !Number.isFinite(v) || v <= 0) || ex[0] > limit[0] || ex[1] > limit[1] || ex[2] > limit[2]) {
    return c.json({ error: `Mesh bounds exceed ${slot} anatomical limit (${limit.join('x')}m)` }, 400);
  }

  const itemId = `ugc_${slot}_${crypto.randomUUID().slice(0, 8)}`;
  const item = await createShopItem(c.env.DB, {
    id: itemId,
    creatorId: user.id,
    slot: slot as CosmeticSlot,
    name: body.name.trim().slice(0, 64),
    description: body.description?.trim().slice(0, 240) || `UGC .glb (${tris} tris)`,
    price: Math.max(0, Math.trunc(Number(body.price ?? 50))),
    status: 'approved',
    assetKey: body.assetKey?.trim() || `${slot}_ugc`,
    thumbKey: null
  });
  const accessId = isValidAccessId(body.assetKey) ? body.assetKey!.trim() : null;
  await registerAvatarAsset(c.env.DB, {
    assetId: itemId,
    accessId,
    slot,
    name: item.name,
    renderType: accessId ? 'glb' : 'primitive',
    primitiveStyle: `${slot}_ugc`,
    bounds: ex as [number, number, number],
    audit: { triangles: tris, extents: ex }
  });
  return c.json({ success: true, item, audit: { triangles: tris, extents: ex } }, 201);
});

// GET /api/v1/avatars/:userId - Fetch public 3D avatar by user ID
avatarsRouter.get('/:userId', async (c) => {
  const userId = c.req.param('userId');
  if (!userId) {
    return c.json({ error: 'User ID is required' }, 400);
  }

  let avatar = await getAvatarByUserId(c.env.DB, userId);
  if (!avatar) {
    const user = await findUserById(c.env.DB, userId);
    if (!user) {
      return c.json({ error: 'Avatar not found' }, 404);
    }
    avatar = await provisionDefaultAvatar(c.env.DB, userId);
  }

  return c.json({ success: true, avatar }, 200);
});
