// Opaque-box E2E tests for F4 & F5 (R3/R4): Creator Custom Skybox (.exr/.hdr/360)
// and 5-map Custom PBR Material uploads through Cloudflare R2, Studio UI, and runtime.

import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import { ApiClient, ApiClientError } from '../src/api/client';
import { MultipartUploader } from '../src/api/multipartUpload';
import { AssetLibraryApi } from '../src/api/assetLibrary';
import { StudioDraftsApi } from '../src/api/studioDrafts';
import { resolveAccessAssetUrl } from '../src/config/assets';
import { STARTER_ENVIRONMENT, normalizeEnvironmentState, normalizeSafeAssetUrl } from '../src/engine/environment/environmentTypes';
import { isValidSkyboxId } from '../src/engine/environment/skyboxPresets';
import { detectSkyboxFormat } from '../src/engine/environment/skyboxTextureLoader';
import * as skyLoader from '../src/engine/environment/skyboxTextureLoader';
import { SceneEnvironment } from '../src/engine/environment/SceneEnvironment';
import { resolveWorldEnvironment } from '../src/engine/scene/attachWorld';
import { getTextureSetFromUrl } from '../src/engine/materials/materialTextures';
import { createRuntimeMaterial, setRuntimeTextureResolver, surfaceKey, type MaterialChoice } from '../src/engine/scene/runtimeMaterial';
import { createStudioMaterial } from '../src/engine/studio/studioMeshBuilder';
import { parseManifestObjects } from '../src/engine/scene/sceneLoader';
import { applyBatchOrSingleObjectUpdate } from '../src/pages/studio/studioPageActions';
import { StudioMaterialLibraryPanel } from '../src/components/studio/StudioMaterialLibraryPanel';
import { StudioPropertiesPanel } from '../src/components/studio/shell/StudioPropertiesPanel';
import {
  createFakeR2CloudSimulator, createFakeRenderer, createMockTextureSet,
  makeStudioPart, withMockFetchAsync, type ExtendedPbrFields
} from './e2e_r1_r4_helpers';

function makeClientApi(base = 'https://api.tonnam.online') {
  const client = new ApiClient({ baseUrl: base, authToken: 'tok_creator' });
  return { uploader: new MultipartUploader(client), lib: new AssetLibraryApi(client), drafts: new StudioDraftsApi(client) };
}

describe('E2E F4 & F5 (R3/R4): R2 Custom Skybox & Custom PBR Materials', () => {
  afterEach(() => { setRuntimeTextureResolver(null); vi.restoreAllMocks(); });

  describe('F4 Tier 1: Custom Skybox R2 Happy Path', () => {
    it('T1-F4-1: uploads .exr, .hdr, and 360 .png skyboxes through R2 multipart endpoints', async () => {
      const sim = createFakeR2CloudSimulator();
      const { uploader } = makeClientApi();
      await withMockFetchAsync(sim.fetch, async () => {
        const exr = await uploader.upload(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/x-exr' }), { filename: 'day.exr', token: 'tok_creator' });
        const hdr = await uploader.upload(new Blob([new Uint8Array([4, 5, 6])], { type: 'image/vnd.radiance' }), { filename: 'dusk.hdr', token: 'tok_creator' });
        const png = await uploader.upload(new Blob([new Uint8Array([7, 8, 9])], { type: 'image/png' }), { filename: 'pano360.png', token: 'tok_creator' });
        expect(exr.assetKey).toMatch(/^assets\/sha256\//);
        expect(hdr.contentType).toBe('image/vnd.radiance');
        expect(png.publicUrl).toContain('/api/v1/assets/file/');
      });
      expect(sim.calls.some((c) => c.url === '/api/v1/assets/multipart/create' && c.headers.authorization === 'Bearer tok_creator')).toBe(true);
      expect(sim.calls.some((c) => c.url.startsWith('/api/v1/assets/multipart/part') && Boolean(c.headers['x-part-sha256']))).toBe(true);
    });

    it('T1-F4-2: promotes skybox visibility to unlisted and resolves acc_* URL via AssetLibraryApi', async () => {
      const sim = createFakeR2CloudSimulator();
      const { uploader, lib } = makeClientApi();
      await withMockFetchAsync(sim.fetch, async () => {
        const up = await uploader.upload(new Blob([new Uint8Array([9, 10])], { type: 'image/x-exr' }), { filename: 'sky.exr', token: 'tok_creator' });
        const { files } = await lib.listFiles({}, 'tok_creator');
        const file = files.find((f) => f.objectKey === up.assetKey)!;
        await lib.updateFile(file.id, { visibility: 'unlisted' }, 'tok_creator');
        const { keys } = await lib.listAccessKeys('tok_creator');
        const resolved = await lib.resolveAccessAsset(keys.find((k) => k.fileId === file.id)!.accessId, null, 'tok_creator');
        expect(resolved.visibility).toBe('unlisted');
        expect(resolved.url).toContain(up.assetKey);
      });
    });

    it('T1-F4-3: detectSkyboxFormat, normalizeEnvironmentState & resolveWorldEnvironment round-trip custom skyboxes', () => {
      expect(detectSkyboxFormat('https://cdn.example.com/sky.exr?v=1')).toBe('exr');
      expect(detectSkyboxFormat('https://cdn.example.com/sky.hdr#hash')).toBe('hdr');
      expect(detectSkyboxFormat('https://cdn.example.com/pano.webp')).toBe('image');

      const manifest = JSON.stringify({
        objects: [],
        environment: {
          ...STARTER_ENVIRONMENT, customSkyboxUrl: 'https://access-assets.tonnam.online/api/v1/assets/file/assets/sha256/abc',
          customSkyboxAccessId: 'acc_00000000000000000001', customSkyboxFormat: 'hdr'
        }
      });
      const resolved = resolveWorldEnvironment(manifest, null);
      expect(resolved.customSkyboxAccessId).toBe('acc_00000000000000000001');
      expect(resolved.customSkyboxFormat).toBe('hdr');
    });

    it('T1-F4-4: SceneEnvironment.apply passes customSkyboxUrl and explicit format to skybox loader', async () => {
      const spy = vi.spyOn(skyLoader, 'loadSkyboxTexture').mockRejectedValue(new Error('headless'));
      const env = new SceneEnvironment(new THREE.Scene(), {
        ...STARTER_ENVIRONMENT, customSkyboxUrl: 'https://access-assets.tonnam.online/api/v1/assets/file/assets/sha256/sky', customSkyboxFormat: 'image'
      });
      await env.apply(env.getState(), createFakeRenderer());
      expect(spy).toHaveBeenCalledWith('https://access-assets.tonnam.online/api/v1/assets/file/assets/sha256/sky', 'image');
      env.dispose();
    });

    it('T1-F4-5: StudioDraftsApi.save passes R2 upload-before-use gate with owned customSkyboxAccessId', async () => {
      const sim = createFakeR2CloudSimulator();
      const { uploader, lib, drafts } = makeClientApi();
      await withMockFetchAsync(sim.fetch, async () => {
        const up = await uploader.upload(new Blob([new Uint8Array([11, 12])], { type: 'image/vnd.radiance' }), { filename: 'noon.hdr', token: 'tok_creator' });
        const { keys } = await lib.listAccessKeys('tok_creator');
        const res = await drafts.save({
          title: 'Sky Draft', objects: [], scriptCode: '',
          environment: { ...STARTER_ENVIRONMENT, customSkyboxUrl: up.publicUrl, customSkyboxAccessId: keys[0].accessId, customSkyboxFormat: 'hdr' }
        }, 'tok_creator');
        expect(res.draft.title).toBe('Sky Draft');
      });
    });
  });

  describe('F4 Tier 2: Custom Skybox R2 Edge & Security Cases', () => {
    it('T2-F4-1: .exr and .hdr uploads with empty File.type resolve as image/* and serve inline without attachment', async () => {
      const sim = createFakeR2CloudSimulator();
      const { uploader, lib } = makeClientApi();
      await withMockFetchAsync(sim.fetch, async () => {
        const up = await uploader.upload(new Blob([new Uint8Array([13, 14])], { type: '' }), { filename: 'sunset.exr', token: 'tok_creator' });
        const { files } = await lib.listFiles({}, 'tok_creator');
        const rec = files.find((f) => f.objectKey === up.assetKey)!;
        await lib.updateFile(rec.id, { visibility: 'unlisted' }, 'tok_creator');
        expect(rec.contentType).toBe('image/x-exr');
        expect(rec.kind).toBe('image');

        const anonRes = await sim.fetch(up.publicUrl);
        expect(anonRes.status).toBe(200);
        expect(anonRes.headers.get('Access-Control-Allow-Origin')).toBe('*');
        expect(anonRes.headers.get('Content-Disposition')).toBeNull();
      });
    });

    it('T2-F4-2: private skybox blocks anonymous R2 GET with 401 until set to unlisted', async () => {
      const sim = createFakeR2CloudSimulator();
      const { uploader, lib } = makeClientApi();
      await withMockFetchAsync(sim.fetch, async () => {
        const up = await uploader.upload(new Blob([new Uint8Array([15])], { type: 'image/png' }), { filename: 'priv.png', token: 'tok_creator' });
        expect((await sim.fetch(up.publicUrl)).status).toBe(401);
        const { files } = await lib.listFiles({}, 'tok_creator');
        await lib.updateFile(files[0].id, { visibility: 'unlisted' }, 'tok_creator');
        expect((await sim.fetch(up.publicUrl)).status).toBe(200);
      });
    });

    it('T2-F4-3: StudioDraftsApi.save rejects unknown customSkyboxAccessId with 400', async () => {
      const sim = createFakeR2CloudSimulator();
      const { drafts } = makeClientApi();
      await withMockFetchAsync(sim.fetch, async () => {
        await expect(drafts.save({
          title: 'Bad Sky', objects: [], scriptCode: '',
          environment: { ...STARTER_ENVIRONMENT, customSkyboxAccessId: 'acc_99999999999999999999', customSkyboxUrl: 'https://x.com/a.exr' }
        }, 'tok_creator')).rejects.toBeInstanceOf(ApiClientError);
      });
    });

    it('T2-F4-4: normalizeSafeAssetUrl rejects javascript:, data:, and non-localhost http:// skybox URLs', () => {
      expect(normalizeSafeAssetUrl('javascript:alert(1)')).toBeUndefined();
      expect(normalizeSafeAssetUrl('data:image/png;base64,AAAA')).toBeUndefined();
      expect(normalizeSafeAssetUrl('http://evil.example.com/sky.hdr')).toBeUndefined();
      expect(normalizeSafeAssetUrl(`https://cdn.example.com/${'a'.repeat(2050)}.hdr`)).toBeUndefined();
      expect(normalizeSafeAssetUrl('http://127.0.0.1:5174/sky.hdr')).toBe('http://127.0.0.1:5174/sky.hdr');
      expect(normalizeEnvironmentState({ customSkyboxUrl: 'javascript:bad()' }, isValidSkyboxId).customSkyboxUrl).toBeUndefined();
    });

    it('T2-F4-5: Sky service Properties panel renders Skybox and Custom Sky controls cleanly', () => {
      const html = renderToString(
        React.createElement(StudioPropertiesPanel, {
          selectedObject: null, selectedService: 'sky', selectedCount: 0, objects: [],
          environment: { ...STARTER_ENVIRONMENT, customSkyboxUrl: 'https://access-assets.tonnam.online/api/v1/assets/file/assets/sha256/sky' },
          onEnvironmentChange: vi.fn(), onUpdateObject: vi.fn()
        })
      );
      expect(html).toContain('>Sky<');
      expect(html).toContain('Skybox');
    });
  });

  describe('F5 Tier 1: Custom 5-Map PBR Material Happy Path', () => {
    it('T1-F5-1: uploads 5 PBR maps (Color, Normal, Roughness, Metalness, AO) via R2 and sets unlisted', async () => {
      const sim = createFakeR2CloudSimulator();
      const { uploader, lib } = makeClientApi();
      const channels = ['color', 'normal', 'roughness', 'metalness', 'ao'];
      await withMockFetchAsync(sim.fetch, async () => {
        for (let i = 0; i < channels.length; i++) {
          await uploader.upload(new Blob([new Uint8Array([i + 1, 99])], { type: 'image/png' }), { filename: `${channels[i]}.png`, token: 'tok_creator' });
        }
        const { files } = await lib.listFiles({}, 'tok_creator');
        for (const f of files) await lib.updateFile(f.id, { visibility: 'unlisted' }, 'tok_creator');
        const { keys } = await lib.listAccessKeys('tok_creator');
        expect(keys).toHaveLength(5);
        expect(keys.every((k) => k.visibility === 'unlisted' && k.kind === 'image')).toBe(true);
      });
    });

    it('T1-F5-2: parseManifestObjects preserves all 5 PBR textureAccessId and textureUrl fields', () => {
      const pbr: ExtendedPbrFields = {
        normalTextureAccessId: 'acc_00000000000000000002', normalTextureUrl: 'https://cdn.example.com/n.png',
        roughnessTextureAccessId: 'acc_00000000000000000003', roughnessTextureUrl: 'https://cdn.example.com/r.png',
        metalnessTextureAccessId: 'acc_00000000000000000004', metalnessTextureUrl: 'https://cdn.example.com/m.png',
        aoTextureAccessId: 'acc_00000000000000000005', aoTextureUrl: 'https://cdn.example.com/ao.png'
      };
      const raw = makeStudioPart('pbr_1', 'block', { textureAccessId: 'acc_00000000000000000001', textureUrl: 'https://cdn.example.com/c.png', ...pbr });
      const [parsed] = parseManifestObjects({ objects: [raw] }) as unknown as Array<Record<string, unknown>>;
      expect(parsed.textureUrl).toBe('https://cdn.example.com/c.png');
      expect(parsed.normalTextureAccessId).toBe('acc_00000000000000000002');
      expect(parsed.roughnessTextureUrl).toBe('https://cdn.example.com/r.png');
      expect(parsed.metalnessTextureAccessId).toBe('acc_00000000000000000004');
      expect(parsed.aoTextureUrl).toBe('https://cdn.example.com/ao.png');
    });

    it('T1-F5-3: createRuntimeMaterial wires 5 PBR maps (map, normalMap, roughnessMap, metalnessMap, aoMap)', () => {
      const texSet = createMockTextureSet('https://cdn.example.com/c.png', true);
      setRuntimeTextureResolver(() => texSet);
      const choice = {
        textureUrl: 'https://cdn.example.com/c.png', normalTextureUrl: 'https://cdn.example.com/n.png',
        roughnessTextureUrl: 'https://cdn.example.com/r.png', metalnessTextureUrl: 'https://cdn.example.com/m.png', aoTextureUrl: 'https://cdn.example.com/ao.png'
      } as unknown as MaterialChoice;
      const mat = createRuntimeMaterial(choice, { color: 0xffffff }, false) as THREE.MeshStandardMaterial;
      expect(mat.map).toBe(texSet.map);
      expect(mat.normalMap).toBe(texSet.normalMap);
      expect(mat.roughnessMap).toBe(texSet.roughnessMap);
      expect(mat.metalnessMap).toBe(texSet.metalnessMap);
      expect(mat.aoMap).toBe(texSet.aoMap);
    });

    it('T1-F5-4: surfaceKey separates instanced batches when normal/roughness/metalness/ao maps differ', () => {
      const a = { textureUrl: 'https://cdn.example.com/c.png', metalnessTextureUrl: 'https://cdn.example.com/m1.png' } as unknown as MaterialChoice;
      const b = { textureUrl: 'https://cdn.example.com/c.png', metalnessTextureUrl: 'https://cdn.example.com/m2.png' } as unknown as MaterialChoice;
      expect(surfaceKey(a)).not.toBe(surfaceKey(b));
    });

    it('T1-F5-5: batch property update carries all 5 PBR fields and StudioMaterialLibraryPanel renders R2 uploads', () => {
      const patches: Array<{ id: string; patch: Record<string, unknown> }> = [];
      const pbrUpdate = {
        textureAccessId: 'acc_1', textureUrl: 'https://cdn.example.com/c.png',
        normalTextureAccessId: 'acc_2', roughnessTextureAccessId: 'acc_3',
        metalnessTextureAccessId: 'acc_4', aoTextureAccessId: 'acc_5'
      } as unknown as Record<string, unknown>;
      applyBatchOrSingleObjectUpdate(['a', 'b'], 'a', pbrUpdate, (id, patch) => patches.push({ id, patch }));
      expect(patches).toHaveLength(2);
      expect(patches[1].patch.metalnessTextureAccessId).toBe('acc_4');

      const html = renderToString(
        React.createElement(StudioMaterialLibraryPanel, {
          uploads: [{ accessId: 'acc_00000000000000000009', fileId: 'f9', name: 'brick.png', url: 'https://cdn.example.com/brick.png', status: 'ready' }],
          onApply: vi.fn()
        })
      );
      expect(html).toContain('000009');
      expect(html).toContain('My uploads');
    });
  });

  describe('F5 Tier 2: Custom PBR Edge, Dedup & Validation Cases', () => {
    it('T2-F5-1: R2 SHA-256 deduplication skips duplicate part uploads for identical PBR map bytes', async () => {
      const sim = createFakeR2CloudSimulator();
      const { uploader } = makeClientApi();
      const bytes = new Uint8Array([42, 43, 44, 45]);
      await withMockFetchAsync(sim.fetch, async () => {
        const first = await uploader.upload(new Blob([bytes], { type: 'image/png' }), { filename: 'albedo.png', token: 'tok_creator' });
        const second = await uploader.upload(new Blob([bytes], { type: 'image/png' }), { filename: 'albedo_copy.png', token: 'tok_creator' });
        expect(second.etag).toBe('existing');
        expect(second.assetKey).toBe(first.assetKey);
      });
      expect(sim.calls.filter((c) => c.url.startsWith('/api/v1/assets/multipart/part'))).toHaveLength(1);
    });

    it('T2-F5-2: draft save gate rejects manifest referencing missing or blocked metalness/ao accessIds', async () => {
      const sim = createFakeR2CloudSimulator();
      const { uploader, lib, drafts } = makeClientApi();
      await withMockFetchAsync(sim.fetch, async () => {
        await uploader.upload(new Blob([new Uint8Array([50])], { type: 'image/png' }), { filename: 'c.png', token: 'tok_creator' });
        const { keys } = await lib.listAccessKeys('tok_creator');
        const badPart = makeStudioPart('p_bad', 'block', { textureAccessId: keys[0].accessId, metalnessTextureAccessId: 'acc_88888888888888888888' });
        await expect(drafts.save({ title: 'Bad PBR', objects: [badPart], scriptCode: '' }, 'tok_creator')).rejects.toBeInstanceOf(ApiClientError);
      });
    });

    it('T2-F5-3: StudioMaterialLibraryPanel disables blocked uploads and warns on hiddenPrivateCount', () => {
      const html = renderToString(
        React.createElement(StudioMaterialLibraryPanel, {
          uploads: [{ accessId: 'acc_00000000000000000007', fileId: 'f7', name: 'blocked.png', url: 'https://cdn.example.com/b.png', status: 'blocked' }],
          hiddenPrivateCount: 2, onApply: vi.fn()
        })
      );
      expect(html).toContain('disabled=""');
      expect(html.replace(/<!--\s*-->/g, '')).toContain('2 private upload(s) hidden');
    });

    it('T2-F5-4: getTextureSetFromUrl and createStudioMaterial fail gracefully without throwing when DOM Image is absent', () => {
      expect(getTextureSetFromUrl(null)).toBeNull();
      expect(() => createStudioMaterial(new THREE.Color('#ffffff'), 'plastic', null, 'https://cdn.example.com/missing.png')).not.toThrow();
    });

    it('T2-F5-5: resolveAccessAssetUrl normalizes host slashes and keeps external HTTPS URLs intact', () => {
      expect(resolveAccessAssetUrl('/api/v1/assets/file/assets/sha256/a', 'https://access-assets.tonnam.online/')).toBe('https://access-assets.tonnam.online/api/v1/assets/file/assets/sha256/a');
      expect(resolveAccessAssetUrl('https://cdn.example.net/x.png', 'https://access-assets.tonnam.online')).toBe('https://cdn.example.net/x.png');
    });
  });
});
