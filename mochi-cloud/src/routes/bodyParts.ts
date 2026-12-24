// Creator body parts: a GLB mesh for one R6 part becomes a versioned,
// access-controlled wearable asset. The other five parts stay untouched.

import { Hono } from 'hono';
import { MochiEnv, AppVariables } from '../types/env';
import { authMiddleware } from '../middleware/auth';
import { BODY_PARTS, type BodyPart } from '../models/avatar';
import { registerUploadedFile } from '../services/fileDb';
import { issueAccessKey } from '../services/assetAccessKeysDb';
import { markScanStatus } from '../services/fileDbScan';
import { appendAssetVersion } from '../services/assetVersionDb';
import { registerAvatarAsset } from '../services/avatarAssetDb';
import { checkPublishText } from '../services/displayNamePolicy';
import { createShopItem } from '../services/shopDb';
import { uploadToR2 } from '../services/storage';
import { sha256Hex } from '../services/sha256';
import type { CosmeticSlot } from '../models/shop';

export const bodyPartsRouter = new Hono<{ Bindings: MochiEnv; Variables: AppVariables }>();
export const MAX_PART_BYTES = 4 * 1024 * 1024;
export const MAX_PART_TRIANGLES = 2500;
// Anatomical ceilings per part (metres), derived from the canonical R6 boxes
// with ~1.6x tolerance. They keep physics, clothing shells and pivots sane.
export const PART_EXTENT_LIMITS: Record<string, [number, number, number]> = {
  head: [0.9, 0.9, 0.9],
  torso: [1.4, 0.9, 1.6],
  leftArm: [0.7, 0.7, 1.4],
  rightArm: [0.7, 0.7, 1.4],
  leftLeg: [0.75, 0.75, 1.5],
  rightLeg: [0.75, 0.75, 1.5]
};

interface GlbJson {
  meshes?: Array<{ primitives?: Array<{ indices?: number; attributes?: { POSITION?: number }; mode?: number }> }>;
  accessors?: Array<{ count?: number; min?: number[]; max?: number[] }>;
}

/** Reads the GLB header, triangle count and AABB extents without loading meshes. */
export function inspectPartGlb(bytes: Uint8Array): { triangles: number; extents: [number, number, number] | null } | null {
  if (bytes.length < 20) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) return null;
  if (view.getUint32(8, true) !== bytes.length) return null;
  const chunkLength = view.getUint32(12, true);
  if (view.getUint32(16, true) !== 0x4e4f534a || chunkLength < 2 || 20 + chunkLength > bytes.length) return null;
  try {
    const gltf = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + chunkLength))) as GlbJson;
    const meshes = gltf.meshes ?? [];
    if (!meshes.length) return null;
    let triangles = 0;
    let extents: [number, number, number] | null = null;
    for (const mesh of meshes) {
      for (const primitive of mesh.primitives ?? []) {
        if (primitive.mode !== undefined && primitive.mode !== 4) continue;
        const accessor = primitive.indices ?? primitive.attributes?.POSITION;
        triangles += (accessor === undefined ? 0 : gltf.accessors?.[accessor]?.count ?? 0) / 3;
        const position = primitive.attributes?.POSITION;
        const pos = position === undefined ? undefined : gltf.accessors?.[position];
        if (pos?.min && pos.max && pos.min.length >= 3 && pos.max.length >= 3) {
          const current: [number, number, number] = [
            pos.max[0] - pos.min[0], pos.max[1] - pos.min[1], pos.max[2] - pos.min[2]
          ];
          extents = extents
            ? [Math.max(extents[0], current[0]), Math.max(extents[1], current[1]), Math.max(extents[2], current[2])]
            : current;
        }
      }
    }
    return { triangles: Math.round(triangles), extents };
  } catch {
    return null;
  }
}

// POST /api/v1/avatars/body-part?part=head|torso|leftArm|...&name=...&price=...
// Body: raw GLB bytes with one mesh for that part.
bodyPartsRouter.post('/', authMiddleware, async (c) => {
  const user = c.get('user');
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const part = c.req.query('part') as BodyPart;
  if (!BODY_PARTS.includes(part)) return c.json({ error: 'Unknown body part' }, 400);
  const name = (c.req.query('name') ?? '').trim().slice(0, 64);
  if (!name) return c.json({ error: 'Part name is required' }, 400);
  const textError = checkPublishText(name);
  if (textError) return c.json({ error: textError }, 400);
  const price = Math.min(1_000_000, Math.max(0, Math.trunc(Number(c.req.query('price')) || 0)));
  const contentType = (c.req.header('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
  if (contentType !== 'model/gltf-binary') {
    return c.json({ error: 'Body parts must be uploaded as model/gltf-binary' }, 415);
  }
  const body = await c.req.arrayBuffer();
  if (!body.byteLength) return c.json({ error: 'Empty body' }, 400);
  if (body.byteLength > MAX_PART_BYTES) return c.json({ error: 'Body part exceeds the 4 MB limit' }, 413);
  const mesh = inspectPartGlb(new Uint8Array(body));
  if (!mesh) return c.json({ error: 'Body is not a valid GLB mesh' }, 400);
  if (mesh.triangles < 1 || mesh.triangles > MAX_PART_TRIANGLES) {
    return c.json({ error: `Part must have 1 to ${MAX_PART_TRIANGLES} triangles` }, 400);
  }
  const limit = PART_EXTENT_LIMITS[part];
  if (!mesh.extents || mesh.extents.some((value, index) => !Number.isFinite(value) || value <= 0 || value > limit[index])) {
    return c.json({ error: `Part bounds must be positive and within ${limit.join('x')}m for ${part}` }, 400);
  }

  const hash = sha256Hex(new Uint8Array(body));
  const objectKey = `assets/sha256/${hash}`;
  await uploadToR2(c.env.ASSETS, objectKey, body, 'model/gltf-binary');
  const now = new Date().toISOString();
  const file = await registerUploadedFile(c.env.DB, {
    id: crypto.randomUUID(), ownerId: user.id, folderId: null, name: `${name}.glb`, kind: 'model',
    objectKey, hash, sizeBytes: body.byteLength, contentType: 'model/gltf-binary',
    visibility: price > 0 ? 'private' : 'public', createdAt: now, updatedAt: now
  });
  await markScanStatus(c.env.DB, file.id, 'clean');
  await appendAssetVersion(c.env.DB, {
    fileId: file.id, objectKey, hash, sizeBytes: body.byteLength,
    contentType: 'model/gltf-binary', note: 'body part upload'
  }, now);
  const key = await issueAccessKey(c.env.DB, file.id, user.id, now);
  const itemId = `part_${part}_${crypto.randomUUID().slice(0, 8)}`;
  const item = await createShopItem(c.env.DB, {
    id: itemId, creatorId: user.id, slot: part as CosmeticSlot, name,
    description: `Creator ${part} body part`, price, status: 'approved',
    assetKey: key.accessId, thumbKey: null
  });
  await c.env.DB
    .prepare('INSERT OR IGNORE INTO inventory (user_id, item_id, acquired_at, price_paid) VALUES (?, ?, ?, 0)')
    .bind(user.id, itemId, now)
    .run();
  await registerAvatarAsset(c.env.DB, {
    assetId: itemId, accessId: key.accessId, slot: part, kind: 'bodyPart', name,
    renderType: 'glb', audit: { triangles: mesh.triangles, extents: mesh.extents, bytes: body.byteLength }
  });
  return c.json({ success: true, item, assetId: itemId }, 201);
});
