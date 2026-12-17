// M-D marketplace route tests. The DB fake stores rows per table and applies
// the statements these routes issue, so listing, buying and granting behave
// like the real D1 sequence including the wallet debit.

import { describe, it, expect } from 'vitest';
import { Hono } from 'hono';
import { marketplaceRouter } from '../src/routes/marketplace';
import { signToken } from '../src/middleware/auth';
import type { MochiEnv, AppVariables } from '../src/types/env';

type Row = Record<string, unknown>;

function makeDb(seed: {
  files?: Array<Row>;
  users?: Array<Row>;
  wallets?: Array<Row>;
  versions?: Array<Row>;
} = {}) {
  const state = {
    files: seed.files ?? [],
    users: seed.users ?? [],
    wallets: seed.wallets ?? [],
    versions: seed.versions ?? [],
    listings: [] as Array<Row>,
    purchases: [] as Array<Row>,
    grants: [] as Array<Row>,
    ledger: [] as Array<Row>
  };
  const fake = {
    prepare(sql: string) {
      const binds: unknown[] = [];
      const stmt: Record<string, unknown> = {};
      stmt.bind = (...args: unknown[]) => {
        binds.push(...args);
        return stmt;
      };
      stmt.first = async () => {
        apply(sql, binds);
        return rows(sql, binds)[0] ?? null;
      };
      stmt.all = async () => {
        apply(sql, binds);
        return { results: rows(sql, binds) };
      };
      stmt.run = async () => {
        const changes = apply(sql, binds);
        return { meta: { changes } };
      };
      return stmt;
    }
  };

  function apply(sql: string, binds: unknown[]): number {
    if (/INSERT OR IGNORE INTO wallets/.test(sql)) {
      if (!state.wallets.some((w) => w.user_id === binds[0])) {
        state.wallets.push({ user_id: binds[0], balance: 0, updated_at: binds[1] });
        return 1;
      }
      return 0;
    }
    if (/INSERT INTO marketplace_listings/.test(sql)) {
      state.listings.push({
        id: binds[0], file_id: binds[1], seller_id: binds[2], title: binds[3],
        description: binds[4], tags: binds[5], kind: binds[6], license: binds[7],
        price_coins: binds[8], pinned_version_id: binds[9], status: binds[10],
        review_note: binds[11], uses_count: 0, created_at: binds[12], updated_at: binds[12]
      });
      return 1;
    }
    if (/INSERT INTO marketplace_purchases/.test(sql)) {
      state.purchases.push({
        id: binds[0], listing_id: binds[1], buyer_id: binds[2], seller_id: binds[3],
        price_coins: binds[4], version_id: binds[5], created_at: binds[6]
      });
      return 1;
    }
    if (/INSERT INTO asset_access_grants/.test(sql)) {
      state.grants.push({
        id: binds[0], file_id: binds[1], owner_id: binds[2], grantee_type: binds[3],
        grantee_id: binds[4], permission: binds[5], token_hash: binds[6], label: binds[7],
        expires_at: binds[8], created_at: binds[9]
      });
      return 1;
    }
    if (/UPDATE marketplace_listings SET status/.test(sql)) {
      const row = state.listings.find((l) => l.id === binds[2] && l.seller_id === binds[3]);
      if (row) {
        row.status = binds[0];
        row.updated_at = binds[1];
        return 1;
      }
      return 0;
    }
    if (/UPDATE marketplace_listings SET uses_count/.test(sql)) {
      const row = state.listings.find((l) => l.id === binds[0]);
      if (row) {
        row.uses_count = Number(row.uses_count) + 1;
        return 1;
      }
      return 0;
    }
    if (/UPDATE wallets SET balance/.test(sql)) {
      const w = state.wallets.find((row) => row.user_id === binds[2]);
      if (w) {
        w.balance = binds[0];
        w.updated_at = binds[1];
        return 1;
      }
      return 0;
    }
    if (/UPDATE users SET coins/.test(sql)) {
      const u = state.users.find((row) => row.id === binds[2]);
      if (u) {
        u.coins = binds[0];
        return 1;
      }
      return 0;
    }
    if (/INSERT INTO coin_ledger/.test(sql)) {
      state.ledger.push({
        id: binds[0], user_id: binds[1], delta: binds[2], balance_after: binds[3],
        reason: binds[4], ref_id: binds[5], created_at: binds[6]
      });
      return 1;
    }
    return 0;
  }

  function rows(sql: string, binds: unknown[]): Array<Row> {
    if (/SELECT \* FROM marketplace_listings WHERE id = \?/.test(sql)) {
      return state.listings.filter((l) => l.id === binds[0]);
    }
    if (/SELECT \* FROM marketplace_listings WHERE file_id = \? AND seller_id = \?/.test(sql)) {
      return state.listings.filter((l) => l.file_id === binds[0] && l.seller_id === binds[1]);
    }
    if (/SELECT \* FROM marketplace_listings/.test(sql)) {
      return state.listings.filter((l) => l.status === 'active');
    }
    if (/SELECT \* FROM asset_files WHERE id = \?/.test(sql)) {
      return state.files.filter((f) => f.id === binds[0]);
    }
    if (/SELECT \* FROM asset_versions WHERE file_id = \? ORDER BY version DESC LIMIT 1/.test(sql)) {
      return state.versions.filter((v) => v.file_id === binds[0]).slice(-1);
    }
    if (/SELECT coins FROM users WHERE id = \?/.test(sql)) {
      return state.users.filter((u) => u.id === binds[0]).map((u) => ({ coins: u.coins ?? 0 }));
    }
    if (/SELECT \* FROM wallets WHERE user_id = \?/.test(sql)) {
      return state.wallets.filter((w) => w.user_id === binds[0]).map((w) => ({ balance: w.balance }));
    }
    if (/SELECT \* FROM marketplace_purchases WHERE listing_id = \? AND buyer_id = \?/.test(sql)) {
      return state.purchases.filter((p) => p.listing_id === binds[0] && p.buyer_id === binds[1]);
    }
    return [];
  }

  return { db: fake as unknown as D1Database, state };
}

const SECRET = 'test-secret-marketplace';

function makeEnv(db: D1Database): MochiEnv {
  return {
    DB: db,
    ENVIRONMENT: 'test',
    ALLOWED_ORIGINS: 'https://tonnam.online',
    API_HOSTNAME: 'api.tonnam.online',
    PUBLIC_ASSETS_URL: 'https://assets.tonnam.online',
    JWT_SECRET: SECRET
  } as unknown as MochiEnv;
}

function makeApp(env: MochiEnv): Hono<{ Bindings: MochiEnv; Variables: AppVariables }> {
  const app = new Hono<{ Bindings: MochiEnv; Variables: AppVariables }>();
  app.route('/api/v1/marketplace', marketplaceRouter);
  return { ...app, request: (path: string, init?: RequestInit) => app.fetch(new Request(`https://x${path}`, init), env) } as unknown as Hono<{ Bindings: MochiEnv; Variables: AppVariables }>;
}

async function authed(app: ReturnType<typeof makeApp>, userId: string, path: string, init: RequestInit = {}): Promise<Response> {
  const token = await signToken(
    { id: userId, username: `u_${userId}`, email: `${userId}@game.tonnam.online`, role: 'creator' },
    SECRET
  );
  return app.request(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...((init.headers as Record<string, string>) ?? {}) }
  });
}
describe('marketplace routes', () => {
  it('lists a clean free file as active immediately', async () => {
    const { db, state } = makeDb({
      files: [{ id: 'fil_1', owner_id: 'usr_s', kind: 'model', name: 'Tree', scan_status: 'clean' }],
      users: [{ id: 'usr_s' }]
    });
    const app = makeApp(makeEnv(db));
    const res = await authed(app, 'usr_s', '/api/v1/marketplace', {
      method: 'POST',
      body: JSON.stringify({ fileId: 'fil_1', title: 'Tree Pack', license: 'cc0' })
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { listing: { status: string; license: string } };
    expect(body.listing.status).toBe('active');
    expect(state.listings).toHaveLength(1);
  });

  it('keeps paid or unscanned listings pending', async () => {
    const { db, state } = makeDb({
      files: [{ id: 'fil_2', owner_id: 'usr_s', kind: 'model', name: 'Car', scan_status: 'clean' }],
      users: [{ id: 'usr_s' }]
    });
    const app = makeApp(makeEnv(db));
    const res = await authed(app, 'usr_s', '/api/v1/marketplace', {
      method: 'POST',
      body: JSON.stringify({ fileId: 'fil_2', license: 'paid', priceCoins: 250 })
    });
    expect(res.status).toBe(201);
    expect(state.listings[0].status).toBe('pending');
  });

  it('refuses a listing for a file you do not own', async () => {
    const { db } = makeDb({
      files: [{ id: 'fil_3', owner_id: 'usr_other', kind: 'image', name: 'x.png', scan_status: 'clean' }]
    });
    const app = makeApp(makeEnv(db));
    const res = await authed(app, 'usr_s', '/api/v1/marketplace', {
      method: 'POST',
      body: JSON.stringify({ fileId: 'fil_3', license: 'cc0' })
    });
    expect(res.status).toBe(404);
  });

  it('buys a free listing and grants read to the buyer', async () => {
    const { db, state } = makeDb({
      files: [{ id: 'fil_4', owner_id: 'usr_s', kind: 'model', name: 'Rock', scan_status: 'clean' }],
      users: [
        { id: 'usr_s' },
        { id: 'usr_b', coins: 100 }
      ]
    });
    const app = makeApp(makeEnv(db));
    await authed(app, 'usr_s', '/api/v1/marketplace', {
      method: 'POST',
      body: JSON.stringify({ fileId: 'fil_4', license: 'mochi-free' })
    });
    const listingId = String(state.listings[0].id);
    const res = await authed(app, 'usr_b', `/api/v1/marketplace/${listingId}/buy`, { method: 'POST' });
    expect(res.status).toBe(201);
    expect(state.purchases).toHaveLength(1);
    expect(state.grants[0]).toMatchObject({ grantee_id: 'usr_b', permission: 'read' });
  });

  it('refuses to buy your own listing', async () => {
    const { db, state } = makeDb({
      files: [{ id: 'fil_5', owner_id: 'usr_s', kind: 'model', name: 'M', scan_status: 'clean' }],
      users: [{ id: 'usr_s' }]
    });
    const app = makeApp(makeEnv(db));
    await authed(app, 'usr_s', '/api/v1/marketplace', {
      method: 'POST',
      body: JSON.stringify({ fileId: 'fil_5', license: 'mochi-free' })
    });
    const listingId = String(state.listings[0].id);
    const res = await authed(app, 'usr_s', `/api/v1/marketplace/${listingId}/buy`, { method: 'POST' });
    expect(res.status).toBe(409);
  });
});
