import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  bakeLightmapNative,
  buildTerrainMeshNative,
  checkNativeUpdate,
  clearNativeCache,
  consumePendingDeepLink,
  decodeBase64,
  encodeBase64,
  fetchCachedAssetNative,
  getNativeCacheStats,
  getNativePlatformInfo,
  isTauri,
  openStudioFileNative,
  packLightmapAtlasNative,
  saveStudioFileNative
} from '../src/native/tauriBridge';
import { isNative } from '../src/native/nativeBridge';
import { bakeLightmapAtlasAsync, type LightmapChart } from '../src/engine/rendering/lightmapBaker';
import { buildTerrainMeshAsync } from '../src/engine/studio/terrainWasm';

const win = globalThis as unknown as {
  window?: Record<string, unknown>;
};

describe('tauriBridge (Windows, Linux, Android native Rust IPC)', () => {
  const originalWindow = win.window;

  afterEach(() => {
    win.window = originalWindow;
  });

  it('returns false and null gracefully on pure web (no __TAURI_INTERNALS__)', async () => {
    win.window = {};
    expect(isTauri()).toBe(false);
    expect(await getNativePlatformInfo()).toBeNull();
    expect(await consumePendingDeepLink()).toBeNull();
    expect(await fetchCachedAssetNative('https://assets-game.lenout.com/a.glb')).toBeNull();
    expect(await getNativeCacheStats()).toBeNull();
    expect(await clearNativeCache()).toBe(0);
    expect(await saveStudioFileNative('world.mochi', 'mochi', new Uint8Array([1, 2]))).toBeNull();
    expect(await openStudioFileNative(['mochi'])).toBeNull();
    expect(await checkNativeUpdate()).toBeNull();
  });

  it('round-trips binary payloads through encodeBase64 and decodeBase64', () => {
    const sample = new Uint8Array([0, 1, 127, 128, 254, 255, 42, 99]);
    const b64 = encodeBase64(sample);
    expect(Array.from(decodeBase64(b64))).toEqual(Array.from(sample));
  });

  it('detects Tauri runtime and routes IPC commands cleanly', async () => {
    const invoke = vi.fn(async (cmd: string, args?: Record<string, unknown>) => {
      switch (cmd) {
        case 'mochi_platform_info':
          return {
            os: 'linux',
            arch: 'x86_64',
            appMode: 'studio',
            appVersion: '0.1.0',
            cpuCores: 8,
            nativeCompute: true,
            cacheDir: '/tmp/mochi'
          };
        case 'mochi_consume_deep_link':
          return {
            kind: 'play',
            targetId: 'obby_42',
            roomCode: 'ROOM9',
            rawUrl: 'mochi://play/obby_42?join=ROOM9'
          };
        case 'mochi_cache_fetch':
          return new Uint8Array([10, 20, 30]).buffer;
        case 'mochi_cache_stats':
          return { entryCount: 3, totalBytes: 1024, maxBytes: 536870912, cacheDir: '/tmp/mochi' };
        case 'mochi_cache_clear':
          return 3;
        case 'mochi_pack_lightmap_atlas':
          return { packedCount: 1, rects: [1, 1, 4, 4] };
        case 'mochi_bake_lightmap': {
          const rgba = new Uint8Array(16 * 16 * 4);
          rgba.fill(200);
          return { texelsBaked: 16, rgbaBase64: encodeBase64(rgba), atlasSize: 16 };
        }
        case 'mochi_build_terrain_mesh':
          return { quadCount: 6, positions: [0, 1, 2], normals: [0, 1, 0], colors: [1, 1, 1] };
        case 'mochi_studio_save_file':
          expect(args?.extension).toBe('mochi');
          return 'saved.mochi';
        case 'mochi_studio_open_file':
          return { fileName: 'island.mochi', bytesBase64: encodeBase64(new Uint8Array([7, 8])), byteLength: 2 };
        case 'mochi_check_update':
          return {
            currentVersion: '26.1.0',
            latestVersion: '26.2.0',
            updateAvailable: true,
            downloadUrl: 'https://assets-game.lenout.com/releases/v26.2.0/MochiPlayer.AppImage',
            sha256: 'deadbeef'
          };
        default:
          throw new Error(`Unexpected cmd: ${cmd}`);
      }
    });

    win.window = { __TAURI_INTERNALS__: { invoke } };

    expect(isTauri()).toBe(true);
    expect(isNative()).toBe(true);

    const info = await getNativePlatformInfo();
    expect(info?.os).toBe('linux');
    expect(info?.cpuCores).toBe(8);

    const link = await consumePendingDeepLink();
    expect(link?.targetId).toBe('obby_42');
    expect(link?.roomCode).toBe('ROOM9');

    const cached = await fetchCachedAssetNative('https://assets-game.lenout.com/m.glb');
    expect(cached ? Array.from(new Uint8Array(cached)) : []).toEqual([10, 20, 30]);
    expect((await getNativeCacheStats())?.entryCount).toBe(3);
    expect(await clearNativeCache()).toBe(3);

    const packed = await packLightmapAtlasNative({ widths: [4], heights: [4], atlasSize: 16, padding: 1 });
    expect(packed?.packedCount).toBe(1);
    expect(Array.from(packed?.rects ?? [])).toEqual([1, 1, 4, 4]);

    const baked = await bakeLightmapNative({
      charts: [0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0],
      chartRects: [1, 1, 4, 4],
      occluders: [],
      lightingParams: [0, 1, 0, 1, 1, 1, 0.2, 0.2, 0.2],
      aoSamples: 8,
      aoRadius: 4,
      atlasSize: 16
    });
    expect(baked?.texelsBaked).toBe(16);
    expect(baked?.rgba.length).toBe(16 * 16 * 4);

    const mesh = await buildTerrainMeshNative({
      heights: [1],
      materials: [0],
      paletteRgb: [0.3, 0.6, 0.3],
      width: 1,
      depth: 1,
      cellSize: 1,
      voxelHeight: 1,
      greedy: true
    });
    expect(mesh?.quadCount).toBe(6);

    const saved = await saveStudioFileNative('world.mochi', 'mochi', new Uint8Array([1, 2, 3]));
    expect(saved).toBe('saved.mochi');

    const opened = await openStudioFileNative(['mochi']);
    expect(opened?.fileName).toBe('island.mochi');
    expect(Array.from(opened?.bytes ?? [])).toEqual([7, 8]);

    // Verify bakeLightmapAtlasAsync routes through Tauri Rayon IPC cleanly
    const charts: LightmapChart[] = [{
      width: 4,
      height: 4,
      origin: { x: 0, y: 0, z: 0 },
      uAxis: { x: 4, y: 0, z: 0 },
      vAxis: { x: 0, y: 0, z: 4 },
      normal: { x: 0, y: 1, z: 0 }
    }];
    const atlas = await bakeLightmapAtlasAsync(
      charts,
      [],
      { sunDirection: { x: 0, y: 1, z: 0 }, sunColor: [1, 1, 1], ambientColor: [0.2, 0.2, 0.2] },
      { atlasSize: 16, padding: 1 }
    );
    expect(atlas.texelsBaked).toBe(16);
    expect(atlas.rgba[0]).toBe(200);
    atlas.texture.dispose();

    // Verify buildTerrainMeshAsync routes through Tauri native Rust mesher cleanly
    const terrainGeo = await buildTerrainMeshAsync(
      {
        width: 1,
        depth: 1,
        cellSize: 1,
        voxelHeight: 1,
        heights: new Uint8Array([1]),
        materials: new Uint8Array([0])
      },
      true
    );
    expect(terrainGeo?.userData?.quadCount).toBe(6);
    terrainGeo?.dispose();

    const update = await checkNativeUpdate();
    expect(update?.updateAvailable).toBe(true);
    expect(update?.latestVersion).toBe('26.2.0');
  });
});
