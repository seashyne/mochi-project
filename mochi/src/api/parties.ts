// Client SDK for Mochi Party Codes (/api/v1/parties):
// Lets a host generate a short-lived code pinned to their live game & shard,
// and lets friends resolve that code to drop into the exact same room instance.

import { resolveDefaultApiUrl } from './client';

export interface PartySessionInfo {
  code: string;
  gameId: string;
  roomId: string;
  shard: number;
  expiresAt: string;
}

export const partiesApi = {
  async create(gameId: string, token: string, roomId?: string): Promise<PartySessionInfo> {
    const base = resolveDefaultApiUrl();
    const res = await fetch(`${base}/api/v1/parties`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ gameId, ...(roomId ? { roomId } : {}) })
    });
    const data = (await res.json().catch(() => ({}))) as PartySessionInfo & { error?: string };
    if (!res.ok) throw new Error(data.error || 'Could not create party code');
    return data;
  },

  async resolve(rawCode: string): Promise<PartySessionInfo> {
    const clean = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!clean) throw new Error('Enter a party code');
    const base = resolveDefaultApiUrl();
    const res = await fetch(`${base}/api/v1/parties/${encodeURIComponent(clean)}`);
    const data = (await res.json().catch(() => ({}))) as PartySessionInfo & { error?: string };
    if (!res.ok) throw new Error(data.error || 'Party code not found or expired');
    return data;
  }
};
