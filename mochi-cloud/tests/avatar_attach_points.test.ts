// Extra attach points: wrist (both arms) and waist (torso) are first-class
// registry slots with avatar fields, validation and manifest layers.

import { describe, it, expect } from 'vitest';
import { app } from '../src/index';
import { signToken } from '../src/middleware/auth';
import type { MochiEnv } from '../src/types/env';
import { createMigratedSqliteD1 } from './sqliteD1Harness';
import { registerAvatarAsset } from '../src/services/avatarAssetDb';
import { createShopItem } from '../src/services/shopDb';

const SECRET = 'attach-points-test-secret-32-bytes';
const USER = { id: 'usr_attach_creator', username: 'beltmaker', email: 'beltmaker@mochi.test', role: 'creator' };
const NOW = '2026-12-19T00:00:00.000Z';

async function setup() {
  const { db, close } = createMigratedSqliteD1();
  await db.prepare(
    `INSERT INTO users (id, numeric_id, username, email, password_hash, display_name, role, is_verified, coins, is_banned, created_at, updated_at)
     VALUES (?, 9601, ?, ?, 'x', ?, 'creator', 1, 500, 0, ?, ?)`
  ).bind(USER.id, USER.username, USER.email, USER.username, NOW, NOW).run();
  for (const [slot, id] of [['wrist', 'acc_wrist_band'], ['waist', 'acc_waist_belt']] as const) {
    await registerAvatarAsset(db, { assetId: id, slot, name: `${slot} item`, primitiveStyle: slot === 'wrist' ? 'band' : 'belt', color: '#84cc16' });
    await createShopItem(db, {
      id, creatorId: USER.id, slot, name: `${slot} item`, description: '', price: 0,
      status: 'approved', assetKey: null, thumbKey: null
    });
  }
  const env = { DB: db, JWT_SECRET: SECRET } as MochiEnv;
  return { db, close, env, token: await signToken(USER, SECRET) };
}

function equip(env: MochiEnv, token: string, patch: Record<string, string>) {
  return app.request('/api/v1/avatars/me', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(patch)
  }, env);
}

describe('extra attach points', () => {
  it('equips a wristband and a belt on their own slots', async () => {
    const fx = await setup();
    try {
      const res = await equip(fx.env, fx.token, { wristId: 'acc_wrist_band', waistId: 'acc_waist_belt' });
      expect(res.status).toBe(200);
      const avatar = (await res.json()) as { avatar: { wristId: string; waistId: string } };
      expect(avatar.avatar.wristId).toBe('acc_wrist_band');
      expect(avatar.avatar.waistId).toBe('acc_waist_belt');

      const manifest = await app.request(`/api/v1/avatars/${USER.id}/appearance`, {}, fx.env);
      const json = (await manifest.json()) as { layers: Record<string, string | null> };
      expect(json.layers.wrist).toBe('acc_wrist_band');
      expect(json.layers.waist).toBe('acc_waist_belt');
    } finally {
      fx.close();
    }
  });

  it('refuses to put one slot\'s asset into another slot', async () => {
    const fx = await setup();
    try {
      expect((await equip(fx.env, fx.token, { wristId: 'acc_waist_belt' })).status).toBe(400);
      expect((await equip(fx.env, fx.token, { waistId: 'acc_wrist_band' })).status).toBe(400);
    } finally {
      fx.close();
    }
  });
});
