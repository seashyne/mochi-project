// Integration tests for cloud D1 social routes: friends, direct messages, and trade offers

import { describe, expect, it, beforeEach } from 'vitest';
import { app } from '../src/index';
import type { MochiEnv } from '../src/types/env';
import { signToken } from '../src/middleware/auth';

interface MemUser {
  id: string; numeric_id: number; username: string; email: string; password_hash: string;
  display_name: string | null; role: string; is_banned: number; is_verified: number;
  created_at: string; updated_at: string;
}

function createSocialDb(): D1Database {
  const users: MemUser[] = [
    { id: 'u_alice', numeric_id: 10001, username: 'alice', email: 'alice@example.com', password_hash: 'hash', display_name: 'Alice', role: 'creator', is_banned: 0, is_verified: 1, created_at: '2026-11-20T00:00:00.000Z', updated_at: '2026-11-20T00:00:00.000Z' },
    { id: 'u_bob', numeric_id: 10002, username: 'bob', email: 'bob@example.com', password_hash: 'hash', display_name: 'Bob Builder', role: 'user', is_banned: 0, is_verified: 1, created_at: '2026-11-20T00:00:00.000Z', updated_at: '2026-11-20T00:00:00.000Z' }
  ];
  const friendships: Array<{ user_id: string; friend_id: string; created_at: string }> = [];
  const dms: Array<{ id: string; sender_id: string; recipient_id: string; body: string; is_read: number; created_at: string }> = [];
  const shopItems = [{ id: 'hat_crown', name: 'Royal Crown', slot: 'hat' }];
  const inventory: Array<{ user_id: string; item_id: string; acquired_at: string; price_paid: number }> = [
    { user_id: 'u_alice', item_id: 'hat_crown', acquired_at: '2026-11-20T00:00:00.000Z', price_paid: 120 }
  ];
  const trades: Array<{ id: string; sender_id: string; recipient_id: string; item_id: string; item_name: string; note: string | null; status: string; created_at: string; updated_at: string }> = [];

  const exec = (sql: string, args: unknown[]) => {
    const q = sql.replace(/\s+/g, ' ').trim();
    if (q.startsWith('SELECT * FROM users WHERE numeric_id =')) {
      return { results: users.filter((u) => u.numeric_id === Number(args[0])) };
    }
    if (q.startsWith('SELECT * FROM users WHERE id =')) {
      return { results: users.filter((u) => u.id === args[0]) };
    }
    if (q.startsWith('SELECT * FROM users WHERE LOWER(username) =') || q.startsWith('SELECT * FROM users WHERE username =')) {
      return { results: users.filter((u) => u.username.toLowerCase() === String(args[0]).toLowerCase()) };
    }
    if (q.includes('FROM users u') && q.includes('AS is_friend')) {
      const viewerId = String(args[0]);
      const term = String(args[2]).replace(/%/g, '').toLowerCase();
      return {
        results: users
          .filter((u) => u.id !== viewerId && (u.username.toLowerCase().includes(term) || (u.display_name || '').toLowerCase().includes(term) || String(u.numeric_id).includes(term)))
          .map((u) => ({
            id: u.id,
            username: u.username,
            display_name: u.display_name,
            avatar_url: null,
            numeric_id: u.numeric_id,
            role: u.role,
            is_friend: friendships.some((f) => f.user_id === viewerId && f.friend_id === u.id) ? 1 : 0
          }))
      };
    }
    if (q.includes('FROM friendships f')) {
      const uid = args[0];
      const rows = friendships
        .filter((f) => f.user_id === uid)
        .map((f) => {
          const u = users.find((x) => x.id === f.friend_id)!;
          return { id: u.id, username: u.username, display_name: u.display_name, numeric_id: u.numeric_id, role: u.role, created_at: f.created_at };
        });
      return { results: rows };
    }
    if (q.startsWith('INSERT OR IGNORE INTO friendships')) {
      if (!friendships.some((f) => f.user_id === args[0] && f.friend_id === args[1])) {
        friendships.push({ user_id: String(args[0]), friend_id: String(args[1]), created_at: String(args[2]) });
      }
      return { results: [] };
    }
    if (q.startsWith('DELETE FROM friendships')) {
      for (let i = friendships.length - 1; i >= 0; i--) {
        if (friendships[i].user_id === args[0] && friendships[i].friend_id === args[1]) friendships.splice(i, 1);
      }
      return { results: [] };
    }
    if (q.includes('FROM direct_messages dm')) {
      const uid = args[0];
      const rows = dms
        .filter((m) => m.sender_id === uid || m.recipient_id === uid)
        .map((m) => {
          const s = users.find((u) => u.id === m.sender_id)!;
          const r = users.find((u) => u.id === m.recipient_id)!;
          return {
            ...m,
            sender_username: s.username,
            sender_display: s.display_name,
            sender_numeric: s.numeric_id,
            recipient_username: r.username,
            recipient_display: r.display_name,
            recipient_numeric: r.numeric_id
          };
        });
      return { results: rows };
    }
    if (q.startsWith('INSERT INTO direct_messages')) {
      dms.push({ id: String(args[0]), sender_id: String(args[1]), recipient_id: String(args[2]), body: String(args[3]), is_read: 0, created_at: String(args[4]) });
      return { results: [] };
    }
    if (q.startsWith('UPDATE direct_messages SET is_read = 1')) {
      dms.forEach((m) => {
        if (m.recipient_id === args[0] && m.sender_id === args[1]) m.is_read = 1;
      });
      return { results: [] };
    }
    if (q.includes('FROM inventory i JOIN shop_items s')) {
      const owned = inventory.find((x) => x.user_id === args[0] && x.item_id === args[1]);
      const item = owned ? shopItems.find((s) => s.id === owned.item_id) : undefined;
      return { results: owned && item ? [{ item_id: item.id, name: item.name, slot: item.slot }] : [] };
    }
    if (q.startsWith('SELECT 1 FROM inventory WHERE user_id =')) {
      return { results: inventory.some((x) => x.user_id === args[0] && x.item_id === args[1]) ? [{ 1: 1 }] : [] };
    }
    if (q.startsWith('INSERT INTO trade_offers')) {
      trades.push({
        id: String(args[0]), sender_id: String(args[1]), recipient_id: String(args[2]), item_id: String(args[3]),
        item_name: String(args[4]), note: args[5] ? String(args[5]) : null, status: 'open',
        created_at: String(args[6]), updated_at: String(args[7])
      });
      return { results: [] };
    }
    if (q.startsWith('SELECT id, sender_id, recipient_id, item_id, status FROM trade_offers')) {
      return { results: trades.filter((t) => t.id === args[0]) };
    }
    if (q.includes('FROM trade_offers t')) {
      const uid = args[0];
      return {
        results: trades
          .filter((t) => t.sender_id === uid || t.recipient_id === uid)
          .map((t) => ({
            ...t,
            item_slot: shopItems.find((s) => s.id === t.item_id)?.slot || '',
            sender_name: users.find((u) => u.id === t.sender_id)?.display_name || 'Alice',
            recipient_name: users.find((u) => u.id === t.recipient_id)?.display_name || 'Bob'
          }))
      };
    }
    if (q.startsWith('DELETE FROM inventory')) {
      const idx = inventory.findIndex((x) => x.user_id === args[0] && x.item_id === args[1]);
      if (idx >= 0) inventory.splice(idx, 1);
      return { results: [] };
    }
    if (q.startsWith('INSERT OR IGNORE INTO inventory')) {
      if (!inventory.some((x) => x.user_id === args[0] && x.item_id === args[1])) {
        inventory.push({ user_id: String(args[0]), item_id: String(args[1]), acquired_at: String(args[2]), price_paid: 0 });
      }
      return { results: [] };
    }
    if (q.startsWith("UPDATE trade_offers SET status = 'completed'")) {
      const t = trades.find((x) => x.id === args[1]);
      if (t) t.status = 'completed';
      return { results: [] };
    }
    return { results: [] };
  };

  const prep = (sql: string, bound: unknown[] = []) => ({
    bind: (...next: unknown[]) => prep(sql, next),
    all: async () => exec(sql, bound),
    first: async () => exec(sql, bound).results[0] ?? null,
    run: async () => { exec(sql, bound); return { success: true }; },
    _sql: sql,
    _args: bound
  });

  return {
    prepare: (sql: string) => prep(sql),
    batch: async (stmts: Array<{ _sql: string; _args: unknown[] }>) => {
      stmts.forEach((s) => exec(s._sql, s._args));
      return [];
    }
  } as unknown as D1Database;
}

describe('Cloud Social & Trade Routes', () => {
  let env: MochiEnv;
  let aliceToken: string;
  let bobToken: string;

  beforeEach(async () => {
    const secret = 'social-routes-test-secret-key-32-bytes';
    env = {
      DB: createSocialDb(),
      ASSETS: {} as R2Bucket,
      GAME_ROOM: {} as DurableObjectNamespace,
      STUDIO_DRAFT: {} as DurableObjectNamespace,
      JWT_SECRET: secret
    };
    aliceToken = await signToken({ id: 'u_alice', username: 'alice', email: 'alice@example.com', role: 'creator' }, secret);
    bobToken = await signToken({ id: 'u_bob', username: 'bob', email: 'bob@example.com', role: 'user' }, secret);
  });

  it('adds real friends by #numericId or @username and rejects unknown users', async () => {
    const missing = await app.request('/api/v1/social/friends', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aliceToken}` },
      body: JSON.stringify({ identifier: 'nobody_here' })
    }, env);
    expect(missing.status).toBe(404);

    const add = await app.request('/api/v1/social/friends', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aliceToken}` },
      body: JSON.stringify({ identifier: '#10002' })
    }, env);
    expect(add.status).toBe(201);

    const list = await app.request('/api/v1/social/friends', {
      headers: { Authorization: `Bearer ${aliceToken}` }
    }, env);
    const data = (await list.json()) as { friends: Array<{ username: string }> };
    expect(data.friends.map((f) => f.username)).toEqual(['bob']);

    // Mutual friendship: Bob also immediately sees Alice
    const bobList = await app.request('/api/v1/social/friends', {
      headers: { Authorization: `Bearer ${bobToken}` }
    }, env);
    const bobFriends = (await bobList.json()) as { friends: Array<{ username: string }> };
    expect(bobFriends.friends.map((f) => f.username)).toEqual(['alice']);

    // Live player search marks existing friend as isFriend=true
    const searchRes = await app.request('/api/v1/social/search?q=bo', {
      headers: { Authorization: `Bearer ${aliceToken}` }
    }, env);
    expect(searchRes.status).toBe(200);
    const searchData = (await searchRes.json()) as { players: Array<{ username: string; isFriend: boolean }> };
    expect(searchData.players).toEqual([expect.objectContaining({ username: 'bob', isFriend: true })]);
  });

  it('starts empty message threads with zero fake seeds and supports real DM exchange', async () => {
    const emptyList = await app.request('/api/v1/social/messages', {
      headers: { Authorization: `Bearer ${aliceToken}` }
    }, env);
    const emptyData = (await emptyList.json()) as { threads: unknown[] };
    expect(emptyData.threads).toEqual([]);

    const sendRes = await app.request('/api/v1/social/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aliceToken}` },
      body: JSON.stringify({ identifier: '@bob', body: 'Hello Bob!' })
    }, env);
    expect(sendRes.status).toBe(201);

    const bobInbox = await app.request('/api/v1/social/messages', {
      headers: { Authorization: `Bearer ${bobToken}` }
    }, env);
    const bobData = (await bobInbox.json()) as { threads: Array<{ name: string; unread: number; messages: Array<{ body: string }> }> };
    expect(bobData.threads).toHaveLength(1);
    expect(bobData.threads[0].unread).toBe(1);
    expect(bobData.threads[0].messages[0].body).toBe('Hello Bob!');
  });

  it('creates and completes real D1 inventory trade offers cleanly', async () => {
    const createRes = await app.request('/api/v1/social/trades', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aliceToken}` },
      body: JSON.stringify({ itemId: 'hat_crown', recipientIdentifier: 'bob', note: 'Gift crown' })
    }, env);
    expect(createRes.status).toBe(201);
    const { offer } = (await createRes.json()) as { offer: { id: string } };

    const acceptRes = await app.request(`/api/v1/social/trades/${offer.id}/accept`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${bobToken}` }
    }, env);
    expect(acceptRes.status).toBe(200);

    // Offering same item again fails since sender no longer owns it
    const retryRes = await app.request('/api/v1/social/trades', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${aliceToken}` },
      body: JSON.stringify({ itemId: 'hat_crown', recipientIdentifier: 'bob' })
    }, env);
    expect(retryRes.status).toBe(400);
  });
});
