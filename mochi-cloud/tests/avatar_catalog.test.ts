// Avatar accessory catalog contract: the platform ships no built-in accessories.
// The registry (avatar_assets) is the source of truth; the curated list is empty
// and every removed mock id is refused on equip.

import { describe, it, expect, beforeEach } from 'vitest';
import { app } from '../src/index';
import { createMockDb } from './mockDb';
import { MochiEnv } from '../src/types/env';
import {
  AVATAR_CATALOG,
  getCatalogItem,
  isValidAccessoryId,
  listCatalogByKind
} from '../src/models/avatarCatalog';

const KINDS = ['hat', 'shirt', 'hair', 'face', 'back', 'pants', 'emote'] as const;

describe('Mochi Cloud API - Avatar Accessory Catalog', () => {
  describe('Catalog Model', () => {
    it('ships no built-in accessories', () => {
      expect(AVATAR_CATALOG).toEqual([]);
      for (const kind of KINDS) {
        expect(listCatalogByKind(kind)).toEqual([]);
      }
    });

    it('returns undefined and refuses every removed mock identifier', () => {
      expect(getCatalogItem('hat_cyber_beanie')).toBeUndefined();
      expect(getCatalogItem('shirt_space_cadet')).toBeUndefined();
      expect(getCatalogItem('')).toBeUndefined();
      expect(isValidAccessoryId('hat_cyber_beanie', 'hat')).toBe(false);
      expect(isValidAccessoryId('shirt_space_cadet', 'shirt')).toBe(false);
      expect(isValidAccessoryId('usr_injection_attempt', 'hat')).toBe(false);
    });
  });

  describe('HTTP Endpoints', () => {
    let env: MochiEnv;
    let authToken: string;

    beforeEach(async () => {
      env = {
        DB: createMockDb(),
        ASSETS: {} as R2Bucket,
        GAME_ROOM: {} as DurableObjectNamespace,
        ENVIRONMENT: 'test',
        ALLOWED_ORIGINS: 'https://tonnam.online,http://localhost:5173',
        API_HOSTNAME: 'api.tonnam.online',
        PUBLIC_ASSETS_URL: 'https://assets.tonnam.online',
        JWT_SECRET: 'catalog-test-secret-key-32-bytes-minimum'
      };

      const regRes = await app.request(
        '/api/v1/auth/register',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: 'catalogcreator',
            email: 'catalog@mochi.test',
            password: 'password123',
            displayName: 'Catalog Creator'
          })
        },
        env
      );
      expect(regRes.status).toBe(201);

      const otp = await env.DB.prepare(
        'SELECT code FROM email_verification_otps WHERE email = ?'
      )
        .bind('catalog@mochi.test')
        .first<{ code: string }>();

      const verifyRes = await app.request(
        '/api/v1/auth/verify-otp',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'catalog@mochi.test', code: otp!.code })
        },
        env
      );
      expect(verifyRes.status).toBe(200);
      authToken = ((await verifyRes.json()) as { token: string }).token;
    });

    async function putAvatar(body: Record<string, unknown>) {
      return app.request(
        '/api/v1/avatars/me',
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${authToken}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(body)
        },
        env
      );
    }

    it('serves the catalog publicly without an authorization header', async () => {
      const res = await app.request('/api/v1/avatars/catalog', { method: 'GET' }, env);
      expect(res.status).toBe(200);
      const json = (await res.json()) as { success: boolean; items: typeof AVATAR_CATALOG };
      expect(json.success).toBe(true);
      expect(json.items).toEqual([]);
    });

    it('routes /catalog ahead of the :userId parameter route', async () => {
      const res = await app.request('/api/v1/avatars/catalog', { method: 'GET' }, env);
      expect(res.status).not.toBe(404);
      const json = (await res.json()) as { items?: unknown[]; avatar?: unknown };
      expect(json.items).toBeDefined();
      expect(json.avatar).toBeUndefined();
    });

    it('rejects a removed curated mock identifier with 400', async () => {
      const res = await putAvatar({ hatId: 'hat_cyber_beanie' });
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toContain('Unknown hat identifier');
    });

    it('rejects a removed mock shirt identifier with 400', async () => {
      const res = await putAvatar({ shirtId: 'shirt_space_cadet' });
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toContain('Unknown shirt identifier');
    });

    it('rejects an unknown identifier with 400', async () => {
      const res = await putAvatar({ hatId: 'hat_admin_override' });
      expect(res.status).toBe(400);
    });

    it('persists body colors on their own', async () => {
      const res = await putAvatar({ torsoColor: '#10b981', headColor: '#ffffff' });
      expect(res.status).toBe(200);
      const json = (await res.json()) as { avatar: { torsoColor: string; headColor: string; hatId?: string } };
      expect(json.avatar.torsoColor).toBe('#10b981');
      expect(json.avatar.headColor).toBe('#ffffff');
      expect(json.avatar.hatId).toBeUndefined();
    });

    it('accepts an empty identifier to leave a slot unequipped', async () => {
      const res = await putAvatar({ hatId: '' });
      expect(res.status).toBe(200);
      const json = (await res.json()) as { avatar: { hatId?: string } };
      expect(json.avatar.hatId).toBeUndefined();
    });

    it('still rejects malformed colors before accessory validation runs', async () => {
      const res = await putAvatar({ headColor: 'javascript:alert(1)', hatId: 'hat_cap_classic' });
      expect(res.status).toBe(400);
      expect(((await res.json()) as { error: string }).error).toContain('Invalid color format');
    });
  });
});
