// One resolver for every surface: player, playtest, peer avatars and Studio.
// Caches by assetId@versionHash so a replaced file reloads without an id change.
// Malformed or refused ids are remembered briefly instead of hammering the API.

import { avatarAssetsApi, AvatarAssetsApi } from '../../api/avatarAssets';
import type { AvatarAppearanceManifest, AvatarAssetDescriptor } from '../../api/avatarAssetsTypes';

const MANIFEST_TTL_MS = 30_000;
const NEGATIVE_TTL_MS = 15_000;
const MAX_BATCH = 32;

const manifestCache = new Map<string, { manifest: AvatarAppearanceManifest; at: number }>();
const descriptorCache = new Map<string, AvatarAssetDescriptor>();
const activeByAsset = new Map<string, AvatarAssetDescriptor>();
const refused = new Map<string, number>();

export interface ResolvedAppearance {
  manifest: AvatarAppearanceManifest;
  descriptors: AvatarAssetDescriptor[];
}

export interface ResolverDeps {
  api?: Pick<AvatarAssetsApi, 'getAppearance' | 'resolveAssets'>;
  now?: () => number;
}

export function clearAppearanceResolverCache(): void {
  manifestCache.clear();
  descriptorCache.clear();
  activeByAsset.clear();
  refused.clear();
}

/** Drops a user's cached manifest after a save so the next read sees new layers. */
export function invalidateAppearance(userId?: string): void {
  if (!userId) {
    manifestCache.clear();
    return;
  }
  const cached = manifestCache.get(userId);
  if (cached) {
    for (const id of Object.values(cached.manifest.layers)) {
      if (typeof id === 'string' && id) activeByAsset.delete(id);
    }
  }
  manifestCache.delete(userId);
}

/** Drops one asset's descriptors when a new version is published. */
export function invalidateAsset(assetId: string): void {
  for (const key of descriptorCache.keys()) {
    if (key.startsWith(`${assetId}@`)) descriptorCache.delete(key);
  }
  activeByAsset.delete(assetId);
  refused.delete(assetId);
}

function cacheKey(descriptor: AvatarAssetDescriptor): string {
  return `${descriptor.assetId}@${descriptor.versionHash ?? 'none'}`;
}

function isUsable(descriptor: AvatarAssetDescriptor | undefined): descriptor is AvatarAssetDescriptor {
  return Boolean(descriptor && descriptor.status === 'active' && descriptor.render);
}

export async function resolveAppearance(
  userId: string,
  deps: ResolverDeps = {}
): Promise<ResolvedAppearance | null> {
  const api = deps.api ?? avatarAssetsApi;
  const now = deps.now ?? Date.now;

  const cached = manifestCache.get(userId);
  const freshFetch = !cached || now() - cached.at >= MANIFEST_TTL_MS;
  let manifest: AvatarAppearanceManifest;
  if (cached && !freshFetch) {
    manifest = cached.manifest;
  } else {
    const fetched = await api.getAppearance(userId);
    if (!fetched) return null;
    manifest = fetched;
    manifestCache.set(userId, { manifest, at: now() });
  }

  const layerIds = Object.values(manifest.layers)
    .filter((value): value is string => typeof value === 'string' && value.length > 0);
  const pending = layerIds.filter((id) => {
    const refusedAt = refused.get(id);
    if (refusedAt !== undefined && now() - refusedAt < NEGATIVE_TTL_MS) return false;
    return freshFetch || !activeByAsset.has(id);
  });

  for (let i = 0; i < pending.length; i += MAX_BATCH) {
    const chunk = pending.slice(i, i + MAX_BATCH);
    const descriptors = await api.resolveAssets(chunk);
    for (const id of chunk) {
      const descriptor = descriptors.find((d) => d.assetId === id);
      if (!descriptor) {
        refused.set(id, now());
        continue;
      }
      descriptorCache.set(cacheKey(descriptor), descriptor);
      if (isUsable(descriptor)) {
        activeByAsset.set(id, descriptor);
        refused.delete(id);
      } else {
        refused.set(id, now());
        activeByAsset.delete(id);
      }
    }
  }

  const descriptors = layerIds
    .map((id) => activeByAsset.get(id))
    .filter((d): d is AvatarAssetDescriptor => isUsable(d));
  return { manifest, descriptors };
}
