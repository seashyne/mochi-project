// Client SDK for Community Group Detail, Developer Role Management, and Shared Group Studio Worlds.
import { defaultApiClient } from './client';
import { getStoredToken } from './auth';
import type { StudioProjectDraft } from './studioDrafts';

export type GroupRole = 'owner' | 'developer' | 'member';

export interface GroupMemberDetail {
  userId: string;
  username: string;
  displayName: string | null;
  numericId: number;
  avatarUrl: string | null;
  role: GroupRole;
  joinedAt: string;
  presence: 'online' | 'in_game' | 'studio' | 'offline';
}

export interface GroupPublishedGame {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  thumbnailUrl: string | null;
  playCount: number;
  genre?: string;
  creatorName?: string;
}

export interface GroupDetailRecord {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  membersCount: number;
  joined: boolean;
  myRole: GroupRole | null;
  createdAt: string;
  members: GroupMemberDetail[];
  projects: StudioProjectDraft[];
  games: GroupPublishedGame[];
}

function authHeaders(token?: string | null): Record<string, string> {
  const effective = token || defaultApiClient.getToken() || getStoredToken();
  return effective ? { Authorization: `Bearer ${effective}` } : {};
}

export const groupStudioApi = {
  async getGroupDetail(groupId: string, token?: string | null): Promise<GroupDetailRecord> {
    const res = await defaultApiClient.get<{ group: GroupDetailRecord }>(
      `/api/v1/social/groups/${encodeURIComponent(groupId)}`,
      { headers: authHeaders(token) }
    );
    return res.group;
  },

  async setMemberRole(
    groupId: string,
    userId: string,
    role: 'developer' | 'member',
    token?: string | null
  ): Promise<void> {
    await defaultApiClient.patch(
      `/api/v1/social/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(userId)}`,
      { role },
      { headers: authHeaders(token) }
    );
  },

  async removeMember(groupId: string, userId: string, token?: string | null): Promise<void> {
    await defaultApiClient.delete(
      `/api/v1/social/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(userId)}`,
      { headers: authHeaders(token) }
    );
  },

  async createGroupProject(
    groupId: string,
    payload: { title: string; description?: string },
    token?: string | null
  ): Promise<StudioProjectDraft> {
    const res = await defaultApiClient.post<{ draft: StudioProjectDraft }>(
      `/api/v1/social/groups/${encodeURIComponent(groupId)}/projects`,
      payload,
      { headers: authHeaders(token) }
    );
    return res.draft;
  }
};
