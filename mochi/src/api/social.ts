// Cloud social & trade API client backed by Mochi D1 tables

import { defaultApiClient } from './client';
import type { ChatMessage, SocialPresence, TradeStatus } from '../store/socialTypes';

export interface CloudPlayerSearchResult {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl?: string | null;
  numericId: number;
  role: string;
  isFriend: boolean;
  presence?: SocialPresence;
  currentGameId?: string | null;
  currentGameTitle?: string | null;
  currentShard?: number | null;
}

export interface CloudFriend {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl?: string | null;
  numericId: number;
  role: string;
  addedAt: string;
  presence?: SocialPresence;
  currentGameId?: string | null;
  currentGameTitle?: string | null;
  currentShard?: number | null;
}

export interface CloudThread {
  id: string;
  peerId: string;
  name: string;
  username: string;
  numericId: number;
  unread: number;
  messages: ChatMessage[];
}

export interface CloudTradeOffer {
  id: string;
  itemId: string;
  itemName: string;
  slot?: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  recipientName: string;
  note: string;
  status: TradeStatus;
  isIncoming: boolean;
  at: string;
}

function authHeader(token?: string): RequestInit | undefined {
  return token ? { headers: { Authorization: `Bearer ${token}` } } : undefined;
}

export const socialApi = {
  async searchPlayers(query: string, token?: string): Promise<CloudPlayerSearchResult[]> {
    const clean = query.trim();
    if (!clean) return [];
    const res = await defaultApiClient.get<{ players: CloudPlayerSearchResult[] }>(
      `/api/v1/social/search?q=${encodeURIComponent(clean)}`,
      authHeader(token)
    );
    return res.players || [];
  },

  async discoverPlayers(token?: string, limit = 8): Promise<CloudPlayerSearchResult[]> {
    const res = await defaultApiClient.get<{ players: CloudPlayerSearchResult[] }>(
      `/api/v1/social/search?discover=1&limit=${limit}`,
      authHeader(token)
    );
    return res.players || [];
  },

  async listFriends(token?: string): Promise<CloudFriend[]> {
    const res = await defaultApiClient.get<{ friends: CloudFriend[] }>('/api/v1/social/friends', authHeader(token));
    return res.friends || [];
  },

  async addFriend(identifier: string, token?: string): Promise<CloudFriend> {
    const res = await defaultApiClient.post<{ friend: CloudFriend }>(
      '/api/v1/social/friends',
      { identifier },
      authHeader(token)
    );
    return res.friend;
  },

  async removeFriend(friendId: string, token?: string): Promise<void> {
    await defaultApiClient.delete(`/api/v1/social/friends/${encodeURIComponent(friendId)}`, authHeader(token));
  },

  async listMessages(token?: string): Promise<CloudThread[]> {
    const res = await defaultApiClient.get<{ threads: CloudThread[] }>('/api/v1/social/messages', authHeader(token));
    return res.threads || [];
  },

  async sendMessage(
    payload: { identifier?: string; recipientId?: string; body: string },
    token?: string
  ): Promise<{
    message: ChatMessage;
    peer: { id: string; name: string; username: string; numericId: number };
  }> {
    return defaultApiClient.post('/api/v1/social/messages', payload, authHeader(token));
  },

  async markMessagesRead(peerId: string, token?: string): Promise<void> {
    await defaultApiClient.post(`/api/v1/social/messages/${encodeURIComponent(peerId)}/read`, {}, authHeader(token));
  },

  async listTrades(token?: string): Promise<CloudTradeOffer[]> {
    const res = await defaultApiClient.get<{ offers: CloudTradeOffer[] }>('/api/v1/social/trades', authHeader(token));
    return res.offers || [];
  },

  async createTradeOffer(
    payload: { itemId: string; recipientIdentifier: string; note?: string },
    token?: string
  ): Promise<CloudTradeOffer> {
    const res = await defaultApiClient.post<{ offer: CloudTradeOffer }>('/api/v1/social/trades', payload, authHeader(token));
    return res.offer;
  },

  async acceptTradeOffer(id: string, token?: string): Promise<void> {
    await defaultApiClient.post(`/api/v1/social/trades/${encodeURIComponent(id)}/accept`, {}, authHeader(token));
  },

  async cancelTradeOffer(id: string, token?: string): Promise<void> {
    await defaultApiClient.post(`/api/v1/social/trades/${encodeURIComponent(id)}/cancel`, {}, authHeader(token));
  }
};
