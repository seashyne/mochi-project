// Cloud D1 action implementations for Groups, Announcements, and Mochi Plus inside useSocialStore.

import { communitySocialApi } from '../api/communitySocial';
import type { SocialAnnouncement, SocialGroup } from './socialTypes';

export async function fetchCommunitySnapshot(token?: string | null): Promise<{
  groups: SocialGroup[];
  announcements: SocialAnnouncement[];
  readNoticeIds: string[];
  isPlusMember?: boolean;
}> {
  const [groups, announcements] = await Promise.all([
    communitySocialApi.listGroups(token).catch(() => []),
    communitySocialApi.listAnnouncements(token).catch(() => [])
  ]);

  let isPlusMember: boolean | undefined;
  if (token) {
    try {
      const plus = await communitySocialApi.getPlusStatus(token);
      isPlusMember = plus.active;
    } catch {
      // Leave unchanged on transient network failure
    }
  }

  return {
    groups: groups.map((g) => ({
      id: g.id,
      name: g.name,
      description: g.description,
      members: g.members,
      joined: g.joined,
      ownerId: g.ownerId
    })),
    announcements,
    readNoticeIds: announcements.filter((a) => a.isRead).map((a) => a.id),
    isPlusMember
  };
}
