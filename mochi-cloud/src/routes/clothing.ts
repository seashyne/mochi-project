// Creator clothing: a painted PNG on the Mochi clothing template becomes a
// versioned, access-controlled wearable. The server inspects the real bytes, so
// a mislabelled, corrupt or wrongly sized image never reaches the asset host.

import { Hono } from 'hono';
import { MochiEnv, AppVariables } from '../types/env';
import { authMiddleware } from '../middleware/auth';
import { registerUploadedFile } from '../services/fileDb';
import { issueAccessKey } from '../services/assetAccessKeysDb';
import { markScanStatus } from '../services/fileDbScan';
import { appendAssetVersion } from '../services/assetVersionDb';
import { registerAvatarAsset } from '../services/avatarAssetDb';
import { checkPublishText } from '../services/displayNamePolicy';
import { scanClothingImage } from '../services/clothingImageScan';
import { isBlockedArtworkHash, recordClothingFlag } from '../services/clothingScanDb';
import { setAdminAvatarAssetStatus } from '../services/avatarModerationDb';
import { createShopItem } from '../services/shopDb';
import { uploadToR2 } from '../services/storage';
import { sha256Hex } from '../services/sha256';
import type { CosmeticSlot } from '../models/shop';

export const clothingRouter = new Hono<{
  Bindings: MochiEnv;
  Variables: AppVariables;
}>();

/** Must stay in sync with mochi/src/engine/avatar/clothingTemplate.ts. */
export const CLOTHING_TEMPLATE_SIZE = 1024;
export const MAX_CLOTHING_BYTES = 2 * 1024 * 1024;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const IHDR_TYPE = [0x49, 0x48, 0x44, 0x52];

export interface PngHeader {
  width: number;
  height: number;
}

/** Reads width and height from the PNG signature and IHDR chunk. */
export function inspectPng(bytes: Uint8Array): PngHeader | null {
  if (bytes.length < 33) return null;
  if (!PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)) return null;
  if (!IHDR_TYPE.every((byte, index) => bytes[12 + index] === byte)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // IHDR is 13 bytes long and PNG defines a single compression method, 0.
  if (view.getUint32(8) !== 13 || bytes[26] !== 0) return null;
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  return width > 0 && height > 0 ? { width, height } : null;
}

// POST /api/v1/avatars/clothing?slot=shirt|pants&name=...&price=...
// Body: the raw PNG (image/png). Publishes a painted garment for the signed-in creator.
clothingRouter.post('/', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);

  const slot = c.req.query('slot');
  if (slot !== 'shirt' && slot !== 'pants' && slot !== 'skin' && slot !== 'headDecal') {
    return c.json({ error: 'Clothing slot must be shirt, pants, skin or headDecal' }, 400);
  }
  const name = (c.req.query('name') ?? '').trim().slice(0, 64);
  if (!name) return c.json({ error: 'Clothing name is required' }, 400);
  const textError = checkPublishText(name);
  if (textError) return c.json({ error: textError }, 400);
  const price = Math.min(1_000_000, Math.max(0, Math.trunc(Number(c.req.query('price')) || 0)));

  const contentType = (c.req.header('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
  if (contentType !== 'image/png') {
    return c.json({ error: 'Clothing must be uploaded as image/png' }, 415);
  }
  const body = await c.req.arrayBuffer();
  if (body.byteLength === 0) return c.json({ error: 'Empty body' }, 400);
  if (body.byteLength > MAX_CLOTHING_BYTES) {
    return c.json({ error: 'Clothing image exceeds the 2 MB limit' }, 413);
  }
  const dimensions = inspectPng(new Uint8Array(body));
  if (!dimensions) return c.json({ error: 'Body is not a valid PNG' }, 400);
  if (dimensions.width !== CLOTHING_TEMPLATE_SIZE || dimensions.height !== CLOTHING_TEMPLATE_SIZE) {
    return c.json({ error: `Clothing image must be ${CLOTHING_TEMPLATE_SIZE}x${CLOTHING_TEMPLATE_SIZE} pixels` }, 400);
  }

  const hash = sha256Hex(new Uint8Array(body));
  if (await isBlockedArtworkHash(c.env.DB, hash)) {
    return c.json({ error: 'This artwork was removed by moderation', code: 'blocked-artwork' }, 400);
  }

  // Content scan: hard failures never reach storage, soft signals are held for
  // a human moderator instead of being silently published.
  const scan = await scanClothingImage(new Uint8Array(body), { allowSkinTones: slot === 'skin' || slot === 'headDecal' });
  if (scan.verdict === 'rejected') {
    return c.json({ error: scan.reason ?? 'Artwork refused', code: scan.code }, 400);
  }

  const objectKey = `assets/sha256/${hash}`;
  await uploadToR2(c.env.ASSETS, objectKey, body, 'image/png');
  const now = new Date().toISOString();
  const file = await registerUploadedFile(c.env.DB, {
    id: crypto.randomUUID(),
    ownerId: user.id,
    folderId: null,
    name: `${name}.png`,
    kind: 'image',
    objectKey,
    hash,
    sizeBytes: body.byteLength,
    contentType: 'image/png',
    // A priced garment is readable by its owner and by buyers, who receive a
    // standing read grant on purchase. A free garment is public.
    visibility: price > 0 ? 'private' : 'public',
    createdAt: now,
    updatedAt: now
  });
  await markScanStatus(c.env.DB, file.id, scan.verdict === 'flagged' ? 'flagged' : 'clean');
  await appendAssetVersion(c.env.DB, {
    fileId: file.id,
    objectKey,
    hash,
    sizeBytes: body.byteLength,
    contentType: 'image/png',
    note: 'clothing upload'
  }, now);
  const key = await issueAccessKey(c.env.DB, file.id, user.id, now);

  const itemId = `ugc_${slot}_${crypto.randomUUID().slice(0, 8)}`;
  const item = await createShopItem(c.env.DB, {
    id: itemId,
    creatorId: user.id,
    slot: slot as CosmeticSlot,
    name,
    description: `Painted ${slot} on the Mochi clothing template`,
    price,
    status: 'approved',
    assetKey: key.accessId,
    thumbKey: null
  });
  // The creator owns their own work and can wear it straight away.
  await c.env.DB
    .prepare('INSERT OR IGNORE INTO inventory (user_id, item_id, acquired_at, price_paid) VALUES (?, ?, ?, 0)')
    .bind(user.id, itemId, now)
    .run();
  await registerAvatarAsset(c.env.DB, {
    assetId: itemId,
    accessId: key.accessId,
    slot,
    kind: slot,
    name,
    renderType: 'texture',
    audit: {
      width: dimensions.width,
      height: dimensions.height,
      bytes: body.byteLength,
      scan: { verdict: scan.verdict, code: scan.code, ...scan.metrics }
    }
  });

  // A flagged garment is held off sale until a moderator restores it. The
  // creator keeps wearing their own work; nobody else can buy or equip it.
  if (scan.verdict === 'flagged') {
    await setAdminAvatarAssetStatus(
      c.env.DB,
      itemId,
      'delisted',
      { id: 'system', username: 'content-scan' },
      scan.reason ?? 'Held by the clothing content scan'
    );
    await recordClothingFlag(c.env.DB, {
      assetId: itemId,
      creatorId: user.id,
      creatorUsername: user.username,
      reason: scan.reason ?? 'Held by the clothing content scan',
      code: scan.code ?? 'unknown',
      metrics: scan.metrics
    }, now);
  }
  return c.json({ success: true, item, assetId: itemId, scan: { verdict: scan.verdict, code: scan.code } }, 201);
});
