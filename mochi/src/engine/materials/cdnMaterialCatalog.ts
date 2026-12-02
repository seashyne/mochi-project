// Remote R2 CDN Material Catalog loader & on-demand resolver.
// Pairs with bundled starter presets so Studio/Player stay small and offline-ready
// while streaming 1K PBR materials from https://assets-game.lenout.com/catalog/v1/materials/.

import { resolvePublicCdnHost } from '../../config/assets';
import {
  getMaterialPreset,
  resolveMaterialUrl,
  type MaterialMapPaths,
  type MaterialPreset
} from './materialPresets';

export const CDN_MATERIAL_PREFIX = 'cdn:';
export const CDN_MATERIAL_CATALOG_PATH = '/catalog/v1/materials/index.json';
const CACHE_STORAGE_KEY = 'mochi_cdn_material_catalog_v1';
const VALID_SLUG = /^[a-z0-9][a-z0-9_-]{1,63}$/;

export interface CdnMaterialPreset extends MaterialPreset {
  thumb: string;
  remote: true;
}

interface RawCatalogItem {
  id?: unknown;
  slug?: unknown;
  name?: unknown;
  category?: unknown;
  thumb?: unknown;
  maps?: { color?: unknown; normal?: unknown; roughness?: unknown };
}

const remoteRegistry = new Map<string, CdnMaterialPreset>();
let inFlight: Promise<CdnMaterialPreset[]> | null = null;
let loadedHost: string | null = null;

export function isCdnMaterialId(id: string | null | undefined): boolean {
  if (typeof id !== 'string' || !id.startsWith(CDN_MATERIAL_PREFIX)) return false;
  return VALID_SLUG.test(id.slice(CDN_MATERIAL_PREFIX.length));
}

function normalizeMapUrl(value: unknown, host: string): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (!trimmed.startsWith('/')) return undefined;
  return resolveMaterialUrl(trimmed, host);
}

function slugToDisplayName(slug: string): string {
  return slug
    .split(/[_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/** Builds a concrete CDN preset from a validated slug (deterministic even before index loads). */
export function buildCdnMaterialPreset(
  slug: string,
  host = resolvePublicCdnHost(),
  meta?: { name?: string; category?: string; maps?: Partial<MaterialMapPaths>; thumb?: string }
): CdnMaterialPreset | null {
  if (!VALID_SLUG.test(slug)) return null;
  const base = host.replace(/\/+$/, '');
  const prefix = `/catalog/v1/materials/${slug}`;
  const color = normalizeMapUrl(meta?.maps?.color ?? `${prefix}/color.jpg`, base);
  if (!color) return null;
  const hasExplicitMaps = Boolean(meta?.maps);
  const normal = hasExplicitMaps
    ? normalizeMapUrl(meta?.maps?.normal, base)
    : normalizeMapUrl(`${prefix}/normal.jpg`, base);
  const roughness = hasExplicitMaps
    ? normalizeMapUrl(meta?.maps?.roughness, base)
    : normalizeMapUrl(`${prefix}/roughness.jpg`, base);
  const thumb = normalizeMapUrl(meta?.thumb ?? `${prefix}/thumb.jpg`, base) ?? color;

  return {
    id: `${CDN_MATERIAL_PREFIX}${slug}`,
    name: meta?.name?.trim() || slugToDisplayName(slug),
    category: meta?.category?.trim().toLowerCase() || 'other',
    thumb,
    remote: true,
    maps: {
      color,
      ...(normal ? { normal } : {}),
      ...(roughness ? { roughness } : {})
    }
  };
}

function parseRawCatalog(payload: unknown, host: string): CdnMaterialPreset[] {
  const list = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && Array.isArray((payload as { items?: unknown }).items)
      ? (payload as { items: unknown[] }).items
      : [];

  const out: CdnMaterialPreset[] = [];
  const seen = new Set<string>();
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as RawCatalogItem;
    const rawId = typeof raw.id === 'string' ? raw.id.trim() : '';
    const slug = rawId.startsWith(CDN_MATERIAL_PREFIX)
      ? rawId.slice(CDN_MATERIAL_PREFIX.length)
      : typeof raw.slug === 'string'
        ? raw.slug.trim()
        : rawId;
    if (!VALID_SLUG.test(slug) || seen.has(slug)) continue;
    seen.add(slug);

    const maps: Partial<MaterialMapPaths> | undefined =
      raw.maps && typeof raw.maps === 'object'
        ? {
            color: typeof raw.maps.color === 'string' ? raw.maps.color : undefined,
            ...(raw.maps.normal !== undefined
              ? { normal: typeof raw.maps.normal === 'string' ? raw.maps.normal : undefined }
              : {}),
            ...(raw.maps.roughness !== undefined
              ? { roughness: typeof raw.maps.roughness === 'string' ? raw.maps.roughness : undefined }
              : {})
          }
        : undefined;

    const preset = buildCdnMaterialPreset(slug, host, {
      name: typeof raw.name === 'string' ? raw.name : undefined,
      category: typeof raw.category === 'string' ? raw.category : undefined,
      thumb: typeof raw.thumb === 'string' ? raw.thumb : undefined,
      maps
    });
    if (preset) out.push(preset);
  }
  return out;
}

export function registerCdnMaterialPresets(presets: CdnMaterialPreset[]): void {
  for (const preset of presets) {
    remoteRegistry.set(preset.id, preset);
  }
}

export function listCdnMaterialPresets(): CdnMaterialPreset[] {
  return Array.from(remoteRegistry.values());
}

/** Resolves either a bundled local preset or an on-demand CDN `cdn:<slug>` preset. */
export function resolveAnyMaterialPreset(
  id: string | null | undefined,
  cdnHost = resolvePublicCdnHost()
): MaterialPreset | null {
  if (!id) return null;
  const bundled = getMaterialPreset(id);
  if (bundled) return bundled;
  const cached = remoteRegistry.get(id);
  if (cached) return cached;
  if (isCdnMaterialId(id)) {
    const derived = buildCdnMaterialPreset(id.slice(CDN_MATERIAL_PREFIX.length), cdnHost);
    if (derived) remoteRegistry.set(derived.id, derived);
    return derived;
  }
  return null;
}

export function loadCachedCdnMaterials(host = resolvePublicCdnHost()): CdnMaterialPreset[] {
  if (remoteRegistry.size > 0) return listCdnMaterialPresets();
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = parseRawCatalog(JSON.parse(raw), host);
    registerCdnMaterialPresets(parsed);
    return parsed;
  } catch {
    return [];
  }
}

function saveCatalogCache(presets: CdnMaterialPreset[]): void {
  try {
    if (typeof localStorage === 'undefined' || presets.length === 0) return;
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify({ items: presets }));
  } catch {
    // Storage quota or private browsing mode: in-memory registry still works.
  }
}

export interface LoadCdnCatalogOptions {
  host?: string;
  forceRefresh?: boolean;
  fetcher?: typeof fetch;
}

/** Fetches the live CDN material catalog index from R2, falling back cleanly when offline. */
export async function loadCdnMaterialCatalog(
  options?: LoadCdnCatalogOptions
): Promise<CdnMaterialPreset[]> {
  const host = (options?.host ?? resolvePublicCdnHost()).replace(/\/+$/, '');
  if (!host) return [];
  if (!options?.forceRefresh && loadedHost === host && remoteRegistry.size > 0) {
    return listCdnMaterialPresets();
  }
  if (!options?.forceRefresh && inFlight) return inFlight;

  const fetchImpl = options?.fetcher ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetchImpl) return loadCachedCdnMaterials(host);

  const task = (async () => {
    try {
      const url = `${host}${CDN_MATERIAL_CATALOG_PATH}`;
      const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
        ? AbortSignal.timeout(5000)
        : undefined;
      const res = await fetchImpl(url, { mode: 'cors', ...(signal ? { signal } : {}) });
      if (!res.ok) return loadCachedCdnMaterials(host);
      const payload = (await res.json()) as unknown;
      const presets = parseRawCatalog(payload, host);
      if (presets.length > 0) {
        remoteRegistry.clear();
        registerCdnMaterialPresets(presets);
        loadedHost = host;
        saveCatalogCache(presets);
        return presets;
      }
      return loadCachedCdnMaterials(host);
    } catch {
      return loadCachedCdnMaterials(host);
    } finally {
      inFlight = null;
    }
  })();

  inFlight = task;
  return task;
}

export function clearCdnMaterialCache(): void {
  remoteRegistry.clear();
  inFlight = null;
  loadedHost = null;
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(CACHE_STORAGE_KEY);
  } catch {
    // ignore
  }
}
