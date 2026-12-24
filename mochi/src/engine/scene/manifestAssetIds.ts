// Access-id resolution for manifests. A model object may be authored with
// `assetAccessId` only (inserted from the creator's library); the sync scene
// loader cannot await, so callers resolve first and the loader reads the table.

import { isAccessId, resolveAssetUrl } from '../assets/assetResolver';
import type { StudioObject, StudioVec3 } from '../studio/types';

export const DEFAULT_POS_ROT: StudioVec3 = { x: 0, y: 0, z: 0 };
export const DEFAULT_SCALE: StudioVec3 = { x: 1, y: 1, z: 1 };

/** Finite-component vector or the fallback; manifests are untrusted input. */
export function sanitizeVec3(val: unknown, fallback: StudioVec3): StudioVec3 {
  if (!val || typeof val !== 'object') return { ...fallback };
  const rec = val as Record<string, unknown>;
  return {
    x: typeof rec.x === 'number' && Number.isFinite(rec.x) ? rec.x : fallback.x,
    y: typeof rec.y === 'number' && Number.isFinite(rec.y) ? rec.y : fallback.y,
    z: typeof rec.z === 'number' && Number.isFinite(rec.z) ? rec.z : fallback.z
  };
}

export type ResolvedAssetUrls = Map<string, string>;

let resolvedAssetUrls: ResolvedAssetUrls = new Map();

/** The current resolution table; the scene loader consults it while parsing. */
export function getResolvedAssetUrls(): ResolvedAssetUrls {
  return resolvedAssetUrls;
}

export const TEXTURE_ACCESS_PAIRS = [
  ['textureAccessId', 'textureUrl'],
  ['normalTextureAccessId', 'normalTextureUrl'],
  ['roughnessTextureAccessId', 'roughnessTextureUrl'],
  ['metalnessTextureAccessId', 'metalnessTextureUrl'],
  ['aoTextureAccessId', 'aoTextureUrl']
] as const;

/** Access ids referenced by models or custom PBR textures that have no URL of their own. */
export function collectUnresolvedAssetIds(objects: StudioObject[]): string[] {
  const ids = new Set<string>();
  for (const obj of objects) {
    if (obj.type === 'model' && !obj.assetUrl && isAccessId(obj.assetAccessId)) {
      ids.add(obj.assetAccessId as string);
    }
    for (const [accessKey, urlKey] of TEXTURE_ACCESS_PAIRS) {
      if (!obj[urlKey] && isAccessId(obj[accessKey])) {
        ids.add(obj[accessKey] as string);
      }
    }
  }
  return [...ids];
}

/** Resolves every id a set of objects references; await before `loadWorldFromManifest`. */
export async function resolveObjectAssetIds(
  objects: StudioObject[],
  resolver: (id: string) => Promise<string | null> = resolveAssetUrl
): Promise<ResolvedAssetUrls> {
  resolvedAssetUrls = new Map();
  await Promise.all(
    collectUnresolvedAssetIds(objects).map(async (id) => {
      const url = await resolver(id);
      if (url) resolvedAssetUrls.set(id, url);
    })
  );
  return resolvedAssetUrls;
}

/**
 * Same, for a raw manifest. The parser is injected by the scene module to
 * avoid a circular import; callers in the scene package use the re-export.
 */
export function bindManifestResolver(
  parse: (manifest: unknown) => StudioObject[]
): (manifest: unknown, resolver?: (id: string) => Promise<string | null>) => Promise<ResolvedAssetUrls> {
  return (manifest, resolver) => resolveObjectAssetIds(parse(manifest), resolver);
}
