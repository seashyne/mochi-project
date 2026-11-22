// Cloud D1 client for live user presence, community groups, announcements, and Mochi Plus.

import { defaultApiClient } from './client';
import type { SocialPresence } from '../store/socialTypes';

export interface CloudGroup {
  id: string;
  name: string;
  description: string;
  members: number;
  joined: boolean;
  ownerId: string;
  createdAt: string;
}

export interface CloudAnnouncement {
  id: string;
  tag: string;
  title: string;
  body: string;
  date: string;
  isRead: boolean;
}

export interface CloudPlusMembership {
  active: boolean;
  tier: string;
  startedAt: string | null;
}

function authHeader(token?: string | null): RequestInit | undefined {
  return token ? { headers: { Authorization: `Bearer ${token}` } } : undefined;
}

export const communitySocialApi = {
  async sendPresence(
    payload: { status: SocialPresence; gameId?: string | null; shard?: number | null },
    token: string
  ): Promise<void> {
    await defaultApiClient.post('/api/v1/social/presence', payload, authHeader(token));
  },

  async listGroups(token?: string | null): Promise<CloudGroup[]> {
    const res = await defaultApiClient.get<{ groups: CloudGroup[] }>(
      '/api/v1/social/groups',
      authHeader(token)
    );
    return res.groups || [];
  },

  async createGroup(
    payload: { name: string; description?: string },
    token: string
  ): Promise<CloudGroup> {
    const res = await defaultApiClient.post<{ group: CloudGroup }>(
      '/api/v1/social/groups',
      payload,
      authHeader(token)
    );
    return res.group;
  },

  async toggleGroup(groupId: string, token: string): Promise<{ joined: boolean; members: number }> {
    return defaultApiClient.post(
      `/api/v1/social/groups/${encodeURIComponent(groupId)}/toggle`,
      {},
      authHeader(token)
    );
  },

  async listAnnouncements(token?: string | null): Promise<CloudAnnouncement[]> {
    const res = await defaultApiClient.get<{ announcements: CloudAnnouncement[] }>(
      '/api/v1/social/announcements',
      authHeader(token)
    );
    return res.announcements || [];
  },

  async markAnnouncementsRead(ids: string[], token: string): Promise<void> {
    await defaultApiClient.post('/api/v1/social/announcements/read', { ids }, authHeader(token));
  },

  async getPlusStatus(token: string): Promise<CloudPlusMembership> {
    const res = await defaultApiClient.get<{ membership: CloudPlusMembership }>(
      '/api/v1/social/plus',
      authHeader(token)
    );
    return res.membership;
  },

  async setPlusStatus(active: boolean, token: string): Promise<CloudPlusMembership> {
    const res = await defaultApiClient.post<{ membership: CloudPlusMembership }>(
      '/api/v1/social/plus',
      { active },
      authHeader(token)
    );
    return res.membership;
  }
};
