// M-A: one stable access id from Studio to runtime. The resolver is shared by
// the Studio library, the model loader, the texture builder and Lua `asset.*`,
// so these tests pin the contract every one of them relies on.

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  clearAssetResolverCache,
  isAccessId,
  resolveAssetUrl
} from '../src/engine/assets/assetResolver';
import { parseManifestObjects, resolveManifestAssetIds } from '../src/engine/scene/sceneLoader';
import { createAssetApi } from '../src/engine/runtime/luaAssetApi';
import type { RuntimeApiDeps } from '../src/engine/runtime/luaNodeApi';

const ID_A = 'acc_0123456789abcdef0123';
const ID_B = 'acc_abcdef0123456789abcd';

function fakeFetch(responses: Record<string, { ok: boolean; url?: string }>) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const path = String(input);
    const id = Object.keys(responses).find((key) => path.endsWith(key));
    const res = id ? responses[id] : undefined;
    return {
      ok: res?.ok ?? false,
      status: res?.ok ? 200 : 404,
      json: async () => ({ url: res?.url })
    } as unknown as Response;
  }) as unknown as typeof fetch;
}

describe('assetResolver', () => {
  beforeEach(() => clearAssetResolverCache());

  it('accepts only well-formed access ids', () => {
    expect(isAccessId(ID_A)).toBe(true);
    expect(isAccessId('acc_0123')).toBe(false);
    expect(isAccessId('ACC_0123456789ABCDEF0123')).toBe(false);
    expect(isAccessId(undefined)).toBe(false);
  });

  it('resolves through the access route and memoises the result', async () => {
    const fetchImpl = fakeFetch({ [ID_A]: { ok: true, url: 'https://x/a.glb' } });
    const first = await resolveAssetUrl(ID_A, { fetchImpl, baseUrl: '/api/v1' });
    const second = await resolveAssetUrl(ID_A, { fetchImpl, baseUrl: '/api/v1' });
    expect(first).toBe('https://x/a.glb');
    expect(second).toBe('https://x/a.glb');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('returns null for malformed ids without a network call', async () => {
    const fetchImpl = fakeFetch({});
    expect(await resolveAssetUrl('nope', { fetchImpl })).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('remembers a refusal for a short time instead of re-fetching', async () => {
    const fetchImpl = fakeFetch({ [ID_B]: { ok: false } });
    expect(await resolveAssetUrl(ID_B, { fetchImpl })).toBeNull();
    expect(await resolveAssetUrl(ID_B, { fetchImpl })).toBeNull();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe('manifest objects with access ids', () => {
  beforeEach(() => clearAssetResolverCache());

  it('keeps a model that only carries assetAccessId (no URL) through sanitising', () => {
    const objects = parseManifestObjects({
      objects: [{ id: 'm1', type: 'model', name: 'Tree', assetAccessId: ID_A }]
    });
    expect(objects).toHaveLength(1);
    expect(objects[0].assetAccessId).toBe(ID_A);
    expect(objects[0].assetUrl).toBeUndefined();
  });

  it('resolveManifestAssetIds fills assetUrl before the sync loader runs', async () => {
    const manifest = {
      objects: [
        { id: 'm1', type: 'model', name: 'Tree', assetAccessId: ID_A },
        { id: 'm2', type: 'model', name: 'Rock', assetAccessId: ID_B },
        { id: 'm3', type: 'model', name: 'Static', assetUrl: 'https://x/s.glb' }
      ]
    };
    const calls: string[] = [];
    const table = await resolveManifestAssetIds(manifest, async (id) => {
      calls.push(id);
      return id === ID_A ? 'https://x/tree.glb' : null;
    });
    expect(table.get(ID_A)).toBe('https://x/tree.glb');
    expect(table.has(ID_B)).toBe(false);
    const objects = parseManifestObjects(manifest);
    expect(calls.sort()).toEqual([ID_A, ID_B].sort());
    expect(objects.find((o) => o.id === 'm1')?.assetUrl).toBe('https://x/tree.glb');
    expect(objects.find((o) => o.id === 'm2')?.assetUrl).toBeUndefined();
    expect(objects.find((o) => o.id === 'm3')?.assetUrl).toBe('https://x/s.glb');
  });
});

describe('Lua asset.*', () => {
  function deps(over: Partial<RuntimeApiDeps> = {}): RuntimeApiDeps {
    const logs: Array<{ level: string; message: string }> = [];
    return {
      log: (level, message) => logs.push({ level, message }),
      ...over
    } as unknown as RuntimeApiDeps & { logs: typeof logs };
  }

  it('routes a well-formed id through the host await and resumes with the URL', async () => {
    const pending = new Map<string, (v: unknown) => void>();
    const d = deps({
      scheduleAwait: (work) => {
        const id = `awa_${pending.size + 1}`;
        pending.set(id, () => undefined);
        void work.then((v) => {
          const done = pending.get(id);
          pending.delete(id);
          done?.(v);
        });
        return id;
      }
    });
    const api = createAssetApi(d);
    expect(api.isAccessId(ID_A)).toBe(true);
    const req = api.url(ID_A);
    expect(typeof req).toBe('string');
  });

  it('falls back to a Promise when the host has no await', async () => {
    const d = deps();
    const api = createAssetApi(d);
    const result = await api.exists('not-an-id');
    expect(result).toBe(false);
  });
});
