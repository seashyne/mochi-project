// Friends page backed by real D1 mutual friendships, live player search/discovery, presence sorting,
// click-to-profile navigation, and 1-click Join.

import React, { useEffect, useMemo, useState } from 'react';
import { Hash, MessageSquare, Play, Trash2, UserRound, Users } from 'lucide-react';
import { PageHeader } from '../components/pages/PageHeader';
import { PageEmpty } from '../components/pages/PageEmpty';
import { AvatarFrame } from '../components/common/AvatarFrame';
import { PartyJoinBar } from '../components/home/PartyJoinBar';
import { FriendSearchPanel } from '../components/social/FriendSearchPanel';
import { buildAvatarSnapshotSvg } from '../engine/avatar/avatarSnapshot';
import { PresenceBadge } from '../components/common/PresenceBadge';
import { useI18n } from '../i18n/context';
import { useAuthStore } from '../store/useAuthStore';
import { useSocialStore, SocialPresence } from '../store/useSocialStore';

export interface FriendsPageProps {
  onOpenMessages?: (name: string) => void;
  onFollowFriend?: (gameId: string, shard?: number | null) => void;
  onOpenProfile?: (identifier: string) => void;
}

const PRESENCE_SORT_ORDER: Record<SocialPresence, number> = {
  in_game: 0,
  online: 1,
  studio: 2,
  offline: 3
};

export const FriendsPage: React.FC<FriendsPageProps> = ({
  onOpenMessages,
  onFollowFriend,
  onOpenProfile
}) => {
  const { t } = useI18n();
  const p = t.pages;
  const token = useAuthStore((state) => state.token);
  const friends = useSocialStore((state) => state.friends);
  const syncFromCloud = useSocialStore((state) => state.syncFromCloud);
  const removeCloudFriend = useSocialStore((state) => state.removeCloudFriend);

  const [filterQuery, setFilterQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online'>('all');

  useEffect(() => {
    if (!token) return;
    void syncFromCloud(token);
    const id = window.setInterval(() => {
      void syncFromCloud(token);
    }, 15_000);
    return () => window.clearInterval(id);
  }, [token, syncFromCloud]);

  const presenceLabel = (presence: SocialPresence): string => {
    if (presence === 'in_game') return p.friendInGame;
    if (presence === 'studio') return p.friendStudio;
    if (presence === 'offline') return p.friendOffline;
    return p.friendOnline;
  };

  const onlineCount = useMemo(
    () => friends.filter((f) => f.presence !== 'offline').length,
    [friends]
  );

  const visibleFriends = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    return friends
      .filter((f) => {
        if (statusFilter === 'online' && f.presence === 'offline') return false;
        if (!q) return true;
        return (
          f.name.toLowerCase().includes(q) ||
          (f.username?.toLowerCase().includes(q) ?? false) ||
          String(f.numericId || '').includes(q)
        );
      })
      .sort((a, b) => PRESENCE_SORT_ORDER[a.presence] - PRESENCE_SORT_ORDER[b.presence]);
  }, [friends, filterQuery, statusFilter]);

  return (
    <div className="mochi-page">
      <PageHeader
        title={p.friendsTitle}
        subtitle={p.friendsSubtitle}
        icon={Users}
        badge={
          <div className="flex items-center gap-1.5">
            <span className="mochi-chip tabular-nums">{friends.length}</span>
            {onlineCount > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-500 tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                {onlineCount} {p.friendOnline}
              </span>
            )}
          </div>
        }
      />

      <FriendSearchPanel onOpenProfile={onOpenProfile} onFollowFriend={onFollowFriend} />

      {onFollowFriend && (
        <PartyJoinBar
          onJoinParty={(gameId, shard) => onFollowFriend(gameId, shard)}
          inGameFriendsCount={friends.filter((f) => f.presence === 'in_game').length}
        />
      )}

      {friends.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              data-active={statusFilter === 'all'}
              className="mochi-tab"
            >
              {p.friendsAllFilter} ({friends.length})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('online')}
              data-active={statusFilter === 'online'}
              className="mochi-tab"
            >
              {p.friendsOnlineFilter} ({onlineCount})
            </button>
          </div>
          <input
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder={p.friendNamePlaceholder}
            aria-label={p.friendsTitle}
            className="mochi-input-soft sm:w-64"
          />
        </div>
      )}

      {friends.length === 0 ? (
        <PageEmpty icon={Users} title={p.friendsEmpty} hint={p.friendsHint} />
      ) : visibleFriends.length === 0 ? (
        <PageEmpty icon={Users} title={p.friendsEmpty} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {visibleFriends.map((friend) => {
            const profileTarget = friend.username || String(friend.numericId || friend.id);
            return (
              <div key={friend.id} className="mochi-card-soft flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => onOpenProfile?.(profileTarget)}
                  className="flex items-start gap-3.5 min-w-0 text-start group"
                >
                  <AvatarFrame
                    initials={friend.name.slice(0, 2)}
                    tier={friend.tier}
                    size="md"
                    status={friend.presence}
                    statusTitle={presenceLabel(friend.presence)}
                    innerGradient={friend.innerGradient}
                    snapshotUrl={friend.avatarUrl || buildAvatarSnapshotSvg(friend.name)}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-bold text-[color:var(--mochi-text)] group-hover:text-[color:var(--mochi-blue)] truncate">
                      {friend.name}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono text-[color:var(--mochi-text-sub)]">
                      {friend.username && <span className="truncate">@{friend.username}</span>}
                      {friend.numericId && (
                        <span className="inline-flex items-center gap-0.5 text-[color:var(--mochi-blue)] shrink-0">
                          <Hash className="w-3 h-3" aria-hidden="true" />
                          {friend.numericId}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <PresenceBadge status={friend.presence} label={presenceLabel(friend.presence)} size="sm" />
                      {friend.presence === 'in_game' && friend.currentGameTitle && (
                        <span className="text-[11px] font-semibold text-emerald-500 truncate">
                          {friend.currentGameTitle}{typeof friend.currentShard === 'number' ? ` #${friend.currentShard}` : ''}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-[color:var(--mochi-border)]">
                  {onFollowFriend && friend.presence === 'in_game' && friend.currentGameId && (
                    <button
                      type="button"
                      onClick={() => onFollowFriend(friend.currentGameId!, friend.currentShard)}
                      className="mochi-btn-primary flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold"
                      title={p.friendFollowJoin}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{p.friendFollowJoin}</span>
                    </button>
                  )}
                  {onOpenProfile && (
                    <button
                      type="button"
                      onClick={() => onOpenProfile(profileTarget)}
                      className="mochi-btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold"
                      title={p.openProfile}
                      aria-label={`${p.openProfile} ${friend.name}`}
                    >
                      <UserRound className="w-4 h-4" />
                    </button>
                  )}
                  {onOpenMessages && (
                    <button
                      type="button"
                      onClick={() => onOpenMessages(friend.id)}
                      className="mochi-btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold"
                      title={p.messageFriend}
                      aria-label={`${p.messageFriend} ${friend.name}`}
                    >
                      <MessageSquare className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void removeCloudFriend(friend.id, token)}
                    className="mochi-btn-ghost p-2 rounded-xl text-rose-500 hover:bg-rose-500/10"
                    title={p.remove}
                    aria-label={`${p.remove} ${friend.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default FriendsPage;
