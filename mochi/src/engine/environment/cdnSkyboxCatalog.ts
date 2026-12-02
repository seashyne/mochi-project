// Remote R2 CDN Skybox Catalog loader & on-demand EXR resolver.
// Keeps bundled starter builds fast and offline-ready while streaming extra
// PureSky 1K HDRI skyboxes on demand from https://assets-game.lenout.com/catalog/v1/skyboxes/.

import { resolvePublicCdnHost } from '../../config/assets';
import { clampNumber, normalizeHexColor, type CdnSkyboxPresetId, type SkyboxPreset } from './environmentTypes';

export const CDN_SKYBOX_PREFIX = 'cdn:';
export const CDN_SKYBOX_CATALOG_PATH = '/catalog/v1/skyboxes/index.json';
const CACHE_STORAGE_KEY = 'mochi_cdn_skybox_catalog_v1';
const VALID_SLUG = /^[a-z0-9][a-z0-9_-]{1,63}$/;

export type SkyboxCategory = 'day' | 'sunset' | 'overcast' | 'night';

export interface CdnSkyboxPreset extends SkyboxPreset {
  id: CdnSkyboxPresetId;
  category: SkyboxCategory;
  remote: true;
}

interface RawSkyboxItem {
  id?: unknown;
  slug?: unknown;
  label?: unknown;
  category?: unknown;
  environment?: unknown;
  preview?: unknown;
  exposure?: unknown;
  sunIntensity?: unknown;
  sunColor?: unknown;
  ambientIntensity?: unknown;
  fogColor?: unknown;
  fogDensity?: unknown;
}

const remoteRegistry = new Map<string, CdnSkyboxPreset>();
let inFlight: Promise<CdnSkyboxPreset[]> | null = null;
let loadedHost: string | null = null;

export function isCdnSkyboxId(id: string | null | undefined): id is CdnSkyboxPresetId {
  if (typeof id !== 'string' || !id.startsWith(CDN_SKYBOX_PREFIX)) return false;
  return VALID_SLUG.test(id.slice(CDN_SKYBOX_PREFIX.length));
}

function normalizeUrl(value: unknown, host: string): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (!trimmed.startsWith('/')) return null;
  return host ? `${host.replace(/\/+$/, '')}${trimmed}` : trimmed;
}

function slugToLabel(slug: string): string {
  return slug
    .split(/[_-]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}

function inferCategory(slug: string, raw?: unknown): SkyboxCategory {
  if (raw === 'day' || raw === 'sunset' || raw === 'overcast' || raw === 'night') return raw;
  const s = slug.toLowerCase();
  if (s.includes('night') || s.includes('moonrise')) return 'night';
  if (s.includes('sunset') || s.includes('dusk') || s.includes('twilight')) return 'sunset';
  if (s.includes('overcast')) return 'overcast';
  return 'day';
}

function defaultsForCategory(cat: SkyboxCategory): Omit<SkyboxPreset, 'id' | 'label' | 'environment' | 'preview'> {
  if (cat === 'night') {
    return { exposure: 1.25, sunIntensity: 0.45, sunColor: '#a8bef0', ambientIntensity: 0.38, fogColor: '#0e1626', fogDensity: 0.0045 };
  }
  if (cat === 'sunset') {
    return { exposure: 1.12, sunIntensity: 1.45, sunColor: '#ffae73', ambientIntensity: 0.58, fogColor: '#d99c79', fogDensity: 0.0045 };
  }
  if (cat === 'overcast') {
    return { exposure: 1.05, sunIntensity: 1.35, sunColor: '#eef3f8', ambientIntensity: 0.85, fogColor: '#b8c4cf', fogDensity: 0.005 };
  }
  return { exposure: 1.0, sunIntensity: 1.55, sunColor: '#fff6e5', ambientIntensity: 0.5, fogColor: '#a8c0d8', fogDensity: 0.0025 };
}

/** Builds a validated CDN skybox preset deterministically (works even before index.json finishes). */
export function buildCdnSkyboxPreset(
  slug: string,
  host = resolvePublicCdnHost(),
  meta?: RawSkyboxItem
): CdnSkyboxPreset | null {
  if (!VALID_SLUG.test(slug)) return null;
  const base = host.replace(/\/+$/, '');
  const prefix = `/catalog/v1/skyboxes/${slug}`;
  const environment = normalizeUrl(meta?.environment ?? `${prefix}/env.exr`, base);
  if (!environment) return null;
  const preview = normalizeUrl(meta?.preview ?? `${prefix}/preview.jpg`, base);
  const category = inferCategory(slug, meta?.category);
  const defs = defaultsForCategory(category);

  return {
    id: `${CDN_SKYBOX_PREFIX}${slug}`,
    label: typeof meta?.label === 'string' && meta.label.trim() ? meta.label.trim() : slugToLabel(slug),
    category,
    remote: true,
    environment,
    preview,
    exposure: clampNumber(meta?.exposure, 0.2, 4, defs.exposure),
    sunIntensity: clampNumber(meta?.sunIntensity, 0, 5, defs.sunIntensity),
    sunColor: normalizeHexColor(meta?.sunColor, defs.sunColor),
    ambientIntensity: clampNumber(meta?.ambientIntensity, 0, 3, defs.ambientIntensity),
    fogColor: normalizeHexColor(meta?.fogColor, defs.fogColor),
    fogDensity: clampNumber(meta?.fogDensity, 0, 0.2, defs.fogDensity)
  };
}

function parseRawCatalog(payload: unknown, host: string): CdnSkyboxPreset[] {
  const list = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && Array.isArray((payload as { items?: unknown }).items)
      ? (payload as { items: unknown[] }).items
      : [];

  const out: CdnSkyboxPreset[] = [];
  const seen = new Set<string>();
  for (const entry of list) {
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as RawSkyboxItem;
    const rawId = typeof raw.id === 'string' ? raw.id.trim() : '';
    const slug = rawId.startsWith(CDN_SKYBOX_PREFIX)
      ? rawId.slice(CDN_SKYBOX_PREFIX.length)
      : typeof raw.slug === 'string'
        ? raw.slug.trim()
        : rawId;
    if (!VALID_SLUG.test(slug) || seen.has(slug)) continue;
    seen.add(slug);
    const preset = buildCdnSkyboxPreset(slug, host, raw);
    if (preset) out.push(preset);
  }
  return out;
}

export function registerCdnSkyboxPresets(presets: CdnSkyboxPreset[]): void {
  for (const preset of presets) remoteRegistry.set(preset.id, preset);
}

export function listCdnSkyboxPresets(): CdnSkyboxPreset[] {
  return Array.from(remoteRegistry.values());
}

export function resolveCdnSkyboxPreset(
  id: string | null | undefined,
  host = resolvePublicCdnHost()
): CdnSkyboxPreset | null {
  if (!isCdnSkyboxId(id)) return null;
  const cached = remoteRegistry.get(id);
  if (cached) return cached;
  const derived = buildCdnSkyboxPreset(id.slice(CDN_SKYBOX_PREFIX.length), host);
  if (derived) remoteRegistry.set(derived.id, derived);
  return derived;
}

export function loadCachedCdnSkyboxes(host = resolvePublicCdnHost()): CdnSkyboxPreset[] {
  if (remoteRegistry.size > 0) return listCdnSkyboxPresets();
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = parseRawCatalog(JSON.parse(raw), host);
    registerCdnSkyboxPresets(parsed);
    return parsed;
  } catch {
    return [];
  }
}

function saveCache(presets: CdnSkyboxPreset[]): void {
  try {
    if (typeof localStorage === 'undefined' || presets.length === 0) return;
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify({ items: presets }));
  } catch {
    // ignore quota errors
  }
}

export interface LoadCdnSkyboxOptions {
  host?: string;
  forceRefresh?: boolean;
  fetcher?: typeof fetch;
}

export async function loadCdnSkyboxCatalog(options?: LoadCdnSkyboxOptions): Promise<CdnSkyboxPreset[]> {
  const host = (options?.host ?? resolvePublicCdnHost()).replace(/\/+$/, '');
  if (!host) return [];
  if (!options?.forceRefresh && loadedHost === host && remoteRegistry.size > 0) {
    return listCdnSkyboxPresets();
  }
  if (!options?.forceRefresh && inFlight) return inFlight;

  const fetchImpl = options?.fetcher ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetchImpl) return loadCachedCdnSkyboxes(host);

  const task = (async () => {
    try {
      const url = `${host}${CDN_SKYBOX_CATALOG_PATH}`;
      const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
        ? AbortSignal.timeout(5000)
        : undefined;
      const res = await fetchImpl(url, { mode: 'cors', ...(signal ? { signal } : {}) });
      if (!res.ok) return loadCachedCdnSkyboxes(host);
      const presets = parseRawCatalog(await res.json(), host);
      if (presets.length > 0) {
        remoteRegistry.clear();
        registerCdnSkyboxPresets(presets);
        loadedHost = host;
        saveCache(presets);
        return presets;
      }
      return loadCachedCdnSkyboxes(host);
    } catch {
      return loadCachedCdnSkyboxes(host);
    } finally {
      inFlight = null;
    }
  })();

  inFlight = task;
  return task;
}

export function clearCdnSkyboxCache(): void {
  remoteRegistry.clear();
  inFlight = null;
  loadedHost = null;
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(CACHE_STORAGE_KEY);
  } catch {
    // ignore
  }
}
