// Appearance resolver: batch dedupe, version-keyed cache and negative TTL.

import { describe, it, expect } from 'vitest';
import {
  clearAppearanceResolverCache,
  invalidateAppearance,
  invalidateAsset,
  resolveAppearance
} from '../src/engine/avatar/appearanceResolver';
import type { AvatarAppearanceManifest, AvatarAssetDescriptor } from '../src/api/avatarAssetsTypes';

const manifest: AvatarAppearanceManifest = {
  userId: 'u1',
  rigId: 'r6',
  appearanceVersion: 1,
  colors: {
    headColor: '#fcd34d', torsoColor: '#0284c7', leftArmColor: '#fcd34d',
    rightArmColor: '#fcd34d', leftLegColor: '#1e293b', rightLegColor: '#1e293b'
  },
  layers: { hat: 'hat_crown_royal', shirt: null, hair: null, face: null, back: null, pants: null },
  emoteIds: []
};

function descriptor(versionHash: string): AvatarAssetDescriptor {
  return {
    assetId: 'hat_crown_royal',
    accessId: null,
    slot: 'hat',
    kind: 'hat',
    versionHash,
    status: 'active',
    render: { type: 'primitive', style: 'crown', color: '#fbbf24' },
    reason: null
  };
}

describe('appearance resolver', () => {
  it('resolves a manifest and dedupes layer ids into one batch', async () => {
    clearAppearanceResolverCache();
    let batches = 0;
    const api = {
      getAppearance: async () => manifest,
      resolveAssets: async (ids: string[]) => {
        batches += 1;
        expect(ids).toEqual(['hat_crown_royal']);
        return [descriptor('primitive')];
      }
    };
    const result = await resolveAppearance('u1', { api });
    expect(result?.descriptors).toHaveLength(1);
    expect(batches).toBe(1);
  });

  it('reuses cached descriptors until the version hash changes', async () => {
    clearAppearanceResolverCache();
    let current = descriptor('v1');
    let batches = 0;
    let clock = 1000;
    const api = {
      getAppearance: async () => manifest,
      resolveAssets: async () => { batches += 1; return [current]; }
    };
    const deps = { api, now: () => clock };
    await resolveAppearance('u1', deps);
    await resolveAppearance('u1', deps);
    expect(batches).toBe(1);

    current = descriptor('v2');
    clock += 31_000;
    const next = await resolveAppearance('u1', deps);
    expect(batches).toBe(2);
    expect(next?.descriptors[0].versionHash).toBe('v2');
  });

  it('remembers a refused id for the negative TTL', async () => {
    clearAppearanceResolverCache();
    let clock = 1000;
    let batches = 0;
    const api = {
      getAppearance: async () => manifest,
      resolveAssets: async () => { batches += 1; return []; }
    };
    const deps = { api, now: () => clock };
    await resolveAppearance('u1', deps);
    await resolveAppearance('u1', deps);
    expect(batches).toBe(1);
    clock += 16_000;
    await resolveAppearance('u1', deps);
    expect(batches).toBe(2);
  });

  it('invalidateAppearance and invalidateAsset force fresh reads', async () => {
    clearAppearanceResolverCache();
    let gets = 0;
    let batches = 0;
    const api = {
      getAppearance: async () => { gets += 1; return manifest; },
      resolveAssets: async () => { batches += 1; return [descriptor('v1')]; }
    };
    await resolveAppearance('u1', { api });
    invalidateAppearance('u1');
    await resolveAppearance('u1', { api });
    expect(gets).toBe(2);
    expect(batches).toBe(2);

    invalidateAsset('hat_crown_royal');
    await resolveAppearance('u1', { api });
    expect(batches).toBe(3);
  });

  it('clearAppearanceResolverCache forces a fresh manifest read', async () => {
    clearAppearanceResolverCache();
    let gets = 0;
    const api = {
      getAppearance: async () => { gets += 1; return manifest; },
      resolveAssets: async () => [descriptor('primitive')]
    };
    await resolveAppearance('u1', { api });
    clearAppearanceResolverCache();
    await resolveAppearance('u1', { api });
    expect(gets).toBe(2);
  });
});
