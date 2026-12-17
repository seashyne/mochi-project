// Wearable asset registry: stable asset ids mapped onto the existing access-id
// and immutable version chain. No URLs are persisted here; descriptors are
// assembled at resolve time so read permission is evaluated for the viewer.

import { findFileById } from './fileDb';
import { findAccessKey } from './assetAccessKeysDb';
import { listGrantsForFile, createGrant } from './assetAccessDb';
import { resolveAccessKey } from './assetAccessKeys';
import type { AccessViewer } from './assetAccess';
import { resolveAccessAssetUrl } from './assetPipeline';
import { getCatalogItem } from '../models/avatarCatalog';
import type { MochiEnv } from '../types/env';

export const WEARABLE_SLOTS = ['hat', 'shirt', 'pants', 'face', 'hair', 'back'] as const;
export type WearableSlot = (typeof WEARABLE_SLOTS)[number];
export type AssetStatus = 'active' | 'delisted' | 'blocked';
export type RenderType = 'primitive' | 'glb';

export interface AvatarAssetRecord {
  assetId: string;
  accessId: string | null;
  slot: string;
  kind: string;
  displayName: string | null;
  renderType: RenderType;
  primitiveStyle: string | null;
  color: string | null;
  boundsJson: string | null;
  auditJson: string | null;
  status: AssetStatus;
  createdAt: string;
  updatedAt: string;
}

interface AvatarAssetRow {
  asset_id: string;
  access_id: string | null;
  slot: string;
  kind: string;
  display_name: string | null;
  render_type: string;
  primitive_style: string | null;
  color: string | null;
  bounds_json: string | null;
  audit_json: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export type AssetRender =
  | { type: 'primitive'; style: string; color: string }
  | { type: 'glb'; url: string; bounds: [number, number, number] }
  | null;

export interface AssetDescriptor {
  assetId: string;
  accessId: string | null;
  slot: string;
  kind: string;
  versionHash: string | null;
  status: AssetStatus | 'unknown';
  render: AssetRender;
  reason: string | null;
}

export interface RegisterAvatarAssetInput {
  assetId: string;
  accessId?: string | null;
  slot: string;
  kind?: string;
  name?: string | null;
  renderType?: RenderType;
  primitiveStyle?: string | null;
  color?: string | null;
  bounds?: [number, number, number] | null;
  audit?: unknown;
}

function mapRow(row: AvatarAssetRow): AvatarAssetRecord {
  return {
    assetId: row.asset_id,
    accessId: row.access_id,
    slot: row.slot,
    kind: row.kind,
    displayName: row.display_name,
    renderType: row.render_type === 'glb' ? 'glb' : 'primitive',
    primitiveStyle: row.primitive_style,
    color: row.color,
    boundsJson: row.bounds_json,
    auditJson: row.audit_json,
    status: row.status as AssetStatus,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export async function getAvatarAsset(db: D1Database, assetId: string): Promise<AvatarAssetRecord | null> {
  const row = await db
    .prepare('SELECT * FROM avatar_assets WHERE asset_id = ?')
    .bind(assetId)
    .first<AvatarAssetRow>();
  if (row) return mapRow(row);

  // Rollout shim: databases or test doubles without the registry still resolve
  // the curated primitives. Registry rows always win; creator assets do not
  // get this fallback and must be registered before they can be equipped.
  const legacy = getCatalogItem(assetId);
  if (!legacy) return null;
  return {
    assetId: legacy.id,
    accessId: null,
    slot: legacy.kind,
    kind: legacy.kind,
    displayName: legacy.name,
    renderType: 'primitive',
    primitiveStyle: legacy.style,
    color: legacy.color,
    boundsJson: null,
    auditJson: null,
    status: 'active',
    createdAt: '',
    updatedAt: ''
  };
}

export async function listAvatarAssets(db: D1Database): Promise<AvatarAssetRecord[]> {
  const result = await db
    .prepare("SELECT * FROM avatar_assets WHERE status = 'active' ORDER BY asset_id")
    .all<AvatarAssetRow>();
  return (result.results || []).map(mapRow);
}

export async function registerAvatarAsset(
  db: D1Database,
  input: RegisterAvatarAssetInput
): Promise<AvatarAssetRecord> {
  const now = new Date().toISOString();
  const record: AvatarAssetRecord = {
    assetId: input.assetId,
    accessId: input.accessId ?? null,
    slot: input.slot,
    kind: input.kind ?? input.slot,
    displayName: input.name ?? null,
    renderType: input.renderType ?? (input.accessId ? 'glb' : 'primitive'),
    primitiveStyle: input.primitiveStyle ?? null,
    color: input.color ?? null,
    boundsJson: input.bounds ? JSON.stringify(input.bounds) : null,
    auditJson: input.audit ? JSON.stringify(input.audit) : null,
    status: 'active',
    createdAt: now,
    updatedAt: now
  };
  await db
    .prepare(
      `INSERT OR REPLACE INTO avatar_assets
       (asset_id, access_id, slot, kind, display_name, render_type, primitive_style, color,
        bounds_json, audit_json, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      record.assetId, record.accessId, record.slot, record.kind, record.displayName,
      record.renderType, record.primitiveStyle, record.color, record.boundsJson, record.auditJson,
      record.status, record.createdAt, record.updatedAt
    )
    .run();
  return record;
}

/**
 * A purchase is also a standing read grant on the backing file. Keeping the
 * grant explicit (rather than inferring access from inventory) means sharing,
 * revocation and audits all use the same asset_access_grants table.
 */
export async function grantWearableReadAfterPurchase(
  db: D1Database,
  userId: string,
  assetId: string,
  nowIso: string
): Promise<void> {
  const asset = await getAvatarAsset(db, assetId);
  if (!asset?.accessId) return;
  const key = await findAccessKey(db, asset.accessId);
  if (!key) return;

  const label = `wearable:${assetId}`;
  const grants = await listGrantsForFile(db, key.fileId);
  const exists = grants.some(
    (grant) => grant.granteeType === 'user'
      && grant.granteeId === userId
      && grant.permission === 'read'
      && grant.label === label
  );
  if (exists) return;

  await createGrant(db, {
    id: `agr_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`,
    fileId: key.fileId,
    ownerId: key.ownerId,
    granteeType: 'user',
    granteeId: userId,
    permission: 'read',
    tokenHash: null,
    label,
    expiresAt: null,
    createdAt: nowIso
  });
}

function readBounds(asset: AvatarAssetRecord): [number, number, number] {
  if (!asset.boundsJson) return [1, 1, 1];
  try {
    const parsed = JSON.parse(asset.boundsJson) as unknown;
    if (Array.isArray(parsed) && parsed.length === 3 && parsed.every((n) => typeof n === 'number')) {
      return parsed as [number, number, number];
    }
  } catch {
    // A malformed descriptor must not break the appearance pipeline.
  }
  return [1, 1, 1];
}

/** Resolves one asset id into a render descriptor for a specific viewer. */
export async function describeAvatarAsset(
  db: D1Database,
  env: Pick<MochiEnv, 'ACCESS_ASSETS_URL'>,
  assetId: string,
  viewer: AccessViewer
): Promise<AssetDescriptor> {
  const asset = await getAvatarAsset(db, assetId);
  if (!asset) {
    return {
      assetId, accessId: null, slot: '', kind: '', versionHash: null,
      status: 'unknown', render: null, reason: 'not_found'
    };
  }

  const base = {
    assetId: asset.assetId,
    accessId: asset.accessId,
    slot: asset.slot,
    kind: asset.kind
  };

  if (asset.status !== 'active') {
    return { ...base, versionHash: null, status: asset.status, render: null, reason: asset.status };
  }

  if (asset.renderType === 'primitive') {
    return {
      ...base,
      versionHash: 'primitive',
      status: 'active',
      render: { type: 'primitive', style: asset.primitiveStyle ?? '', color: asset.color ?? '#9fb0ca' },
      reason: null
    };
  }

  const key = asset.accessId ? await findAccessKey(db, asset.accessId) : null;
  const file = key ? await findFileById(db, key.fileId) : null;
  const grants = file ? await listGrantsForFile(db, file.id) : [];
  const result = resolveAccessKey(
    key,
    file ? { ownerId: file.ownerId, visibility: file.visibility } : null,
    viewer,
    grants,
    new Date().toISOString()
  );
  if (!result.ok || !file) {
    return {
      ...base, versionHash: null, status: 'blocked',
      render: null, reason: result.ok ? 'not_found' : result.reason
    };
  }

  const version = file.currentVersionId
    ? await db.prepare('SELECT hash FROM asset_versions WHERE id = ?').bind(file.currentVersionId).first<{ hash: string }>()
    : null;
  return {
    ...base,
    versionHash: version?.hash ?? file.hash,
    status: 'active',
    render: { type: 'glb', url: resolveAccessAssetUrl(env, file.objectKey), bounds: readBounds(asset) },
    reason: null
  };
}
