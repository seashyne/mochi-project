// Zero-bundle-overhead bridge to the Tauri v2 native Rust host (Windows, Linux, Android).
// Calls `window.__TAURI_INTERNALS__.invoke` dynamically so pure web deploys carry
// zero Tauri runtime dependencies and degrade cleanly to WASM / browser fetch.

export interface NativePlatformInfo {
  os: string;
  arch: string;
  appMode: 'player' | 'studio';
  appVersion: string;
  cpuCores: number;
  nativeCompute: boolean;
  cacheDir: string;
}

export interface DeepLinkRoute {
  kind: 'play' | 'profile' | 'studio';
  targetId: string;
  roomCode: string | null;
  rawUrl: string;
}

export interface NativeCacheStats {
  entryCount: number;
  totalBytes: number;
  maxBytes: number;
  cacheDir: string;
}

export interface PackAtlasNativeRequest {
  widths: number[];
  heights: number[];
  atlasSize: number;
  padding: number;
}

export interface PackAtlasNativeResult {
  packedCount: number;
  rects: Uint32Array;
}

export interface BakeLightmapNativeRequest {
  charts: number[];
  chartRects: number[];
  occluders: number[];
  lightingParams: [number, number, number, number, number, number, number, number, number];
  aoSamples: number;
  aoRadius: number;
  atlasSize: number;
}

export interface BakeLightmapNativeResult {
  texelsBaked: number;
  rgba: Uint8Array;
  atlasSize: number;
}

export interface TerrainMeshNativeRequest {
  heights: number[];
  materials: number[];
  paletteRgb: number[];
  width: number;
  depth: number;
  cellSize: number;
  voxelHeight: number;
  greedy: boolean;
}

export interface TerrainMeshNativeResult {
  quadCount: number;
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
}

export interface OpenedStudioFile {
  fileName: string;
  bytes: Uint8Array;
  byteLength: number;
}

export interface NativeUpdateCheck {
  currentVersion: string;
  latestVersion: string | null;
  updateAvailable: boolean;
  downloadUrl: string | null;
  sha256: string | null;
}

interface TauriInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

interface TauriWindow extends Window {
  __TAURI_INTERNALS__?: TauriInternals;
}

function getTauriInternals(): TauriInternals | null {
  try {
    if (typeof window === 'undefined') return null;
    const internals = (window as TauriWindow).__TAURI_INTERNALS__;
    if (internals && typeof internals.invoke === 'function') {
      return internals;
    }
    return null;
  } catch {
    return null;
  }
}

/** True only when running inside the Mochi Tauri v2 desktop or Android shell. */
export function isTauri(): boolean {
  return getTauriInternals() !== null;
}

export async function invokeTauri<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  const internals = getTauriInternals();
  if (!internals) return null;
  return internals.invoke<T>(cmd, args);
}

export function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function decodeBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export async function getNativePlatformInfo(): Promise<NativePlatformInfo | null> {
  return invokeTauri<NativePlatformInfo>('mochi_platform_info');
}

export async function consumePendingDeepLink(): Promise<DeepLinkRoute | null> {
  return invokeTauri<DeepLinkRoute | null>('mochi_consume_deep_link');
}

/**
 * Fetches an immutable Mochi R2 asset through the native Rust LRU disk cache.
 * Returns null on pure web so callers fall back to browser `fetch()`.
 */
export async function fetchCachedAssetNative(url: string): Promise<ArrayBuffer | null> {
  const res = await invokeTauri<ArrayBuffer | number[]>('mochi_cache_fetch', { url });
  if (res === null) return null;
  if (res instanceof ArrayBuffer) return res;
  return new Uint8Array(res).buffer;
}

export async function getNativeCacheStats(): Promise<NativeCacheStats | null> {
  return invokeTauri<NativeCacheStats>('mochi_cache_stats');
}

export async function clearNativeCache(): Promise<number> {
  const removed = await invokeTauri<number>('mochi_cache_clear');
  return typeof removed === 'number' ? removed : 0;
}

export async function packLightmapAtlasNative(
  req: PackAtlasNativeRequest
): Promise<PackAtlasNativeResult | null> {
  const res = await invokeTauri<{ packedCount: number; rects: number[] }>(
    'mochi_pack_lightmap_atlas',
    { req }
  );
  if (!res) return null;
  return {
    packedCount: res.packedCount,
    rects: Uint32Array.from(res.rects)
  };
}

export async function bakeLightmapNative(
  req: BakeLightmapNativeRequest
): Promise<BakeLightmapNativeResult | null> {
  const res = await invokeTauri<{ texelsBaked: number; rgbaBase64: string; atlasSize: number }>(
    'mochi_bake_lightmap',
    { req }
  );
  if (!res) return null;
  return {
    texelsBaked: res.texelsBaked,
    rgba: decodeBase64(res.rgbaBase64),
    atlasSize: res.atlasSize
  };
}

export async function buildTerrainMeshNative(
  req: TerrainMeshNativeRequest
): Promise<TerrainMeshNativeResult | null> {
  const res = await invokeTauri<{
    quadCount: number;
    positions: number[];
    normals: number[];
    colors: number[];
  }>('mochi_build_terrain_mesh', { req });
  if (!res) return null;
  return {
    quadCount: res.quadCount,
    positions: Float32Array.from(res.positions),
    normals: Float32Array.from(res.normals),
    colors: Float32Array.from(res.colors)
  };
}

export async function buildTerrainCollidersNative(
  heights: Uint8Array,
  width: number,
  depth: number
): Promise<Uint32Array | null> {
  const res = await invokeTauri<number[]>('mochi_build_terrain_colliders', {
    req: { heights: Array.from(heights), width, depth }
  });
  if (!res) return null;
  return Uint32Array.from(res);
}

export async function saveStudioFileNative(
  suggestedName: string,
  extension: 'mochi' | 'json' | 'glb' | 'lua' | 'luau',
  bytes: Uint8Array
): Promise<string | null> {
  return invokeTauri<string | null>('mochi_studio_save_file', {
    suggestedName,
    extension,
    bytesBase64: encodeBase64(bytes)
  });
}

export async function openStudioFileNative(
  extensions: Array<'mochi' | 'json' | 'glb' | 'lua' | 'luau'> = ['mochi']
): Promise<OpenedStudioFile | null> {
  const res = await invokeTauri<{
    fileName: string;
    bytesBase64: string;
    byteLength: number;
  } | null>('mochi_studio_open_file', { extensions });
  if (!res) return null;
  return {
    fileName: res.fileName,
    bytes: decodeBase64(res.bytesBase64),
    byteLength: res.byteLength
  };
}

export async function checkNativeUpdate(): Promise<NativeUpdateCheck | null> {
  return invokeTauri<NativeUpdateCheck>('mochi_check_update');
}
