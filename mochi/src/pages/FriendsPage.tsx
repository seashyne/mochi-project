// Friends page backed by real D1 player lookup, segmented presence filters, and clean friend cards

import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Hash, Loader2, MessageSquare, Play, Search, Trash2, UserPlus, Users } from 'lucide-react';
import { PageHeader } from '../components/pages/PageHeader';
import { PageEmpty } from '../components/pages/PageEmpty';
import { AvatarFrame } from '../components/common/AvatarFrame';
import { PartyJoinBar } from '../components/home/PartyJoinBar';
import { buildAvatarSnapshotSvg } from '../engine/avatar/avatarSnapshot';
import { PresenceBadge } from '../components/common/PresenceBadge';
import { useI18n } from '../i18n/context';
import { useAuthStore } from '../store/useAuthStore';
import { useSocialStore, SocialPresence } from '../store/useSocialStore';

export interface FriendsPageProps {
  onOpenMessages?: (name: string) => void;
  onFollowFriend?: (gameId: string, shard?: number | null) => void;
}

export const FriendsPage: React.FC<FriendsPageProps> = ({ onOpenMessages, onFollowFriend }) => {
  const { t } = useI18n();
  const p = t.pages;
  const token = useAuthStore((state) => state.token);
  const friends = useSocialStore((state) => state.friends);
  const syncFromCloud = useSocialStore((state) => state.syncFromCloud);
  const addCloudFriend = useSocialStore((state) => state.addCloudFriend);
  const removeCloudFriend = useSocialStore((state) => state.removeCloudFriend);
  const addLocalFriend = useSocialStore((state) => state.addFriend);

  const [identifier, setIdentifier] = useState('');
  const [filterQuery, setFilterQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'online'>('all');
  const [isAdding, setIsAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  useEffect(() => {
    if (token) void syncFromCloud(token);
  }, [token, syncFromCloud]);

  const presenceLabel = (presence: SocialPresence): string => {
    if (presence === 'in_game') return p.friendInGame;
    if (presence === 'studio') return p.friendStudio;
    if (presence === 'offline') return p.friendOffline;
    return p.friendOnline;
  };

  const handleAdd = async (event: React.FormEvent) => {
    event.preventDefault();
    const clean = identifier.trim();
    if (!clean || isAdding) return;
    setAddError(null);
    if (!token) {
      if (addLocalFriend(clean)) setIdentifier('');
      return;
    }
    setIsAdding(true);
    const res = await addCloudFriend(clean, token);
    setIsAdding(false);
    if (res.ok) setIdentifier('');
    else setAddError(res.error?.toLowerCase().includes('not found') ? p.friendNotFound : (res.error || p.friendNotFound));
  };

  const visibleFriends = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    return friends.filter((f) => {
      if (statusFilter === 'online' && f.presence === 'offline') return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        (f.username?.toLowerCase().includes(q) ?? false) ||
        String(f.numericId || '').includes(q)
      );
    });
  }, [friends, filterQuery, statusFilter]);

  return (
    <div className="mochi-page">
      <PageHeader
        title={p.friendsTitle}
        subtitle={p.friendsSubtitle}
        icon={Users}
        badge={<span className="mochi-chip tabular-nums">{friends.length}</span>}
      />

      {/* Add Friend Panel */}
      <form onSubmit={handleAdd} className="mochi-panel space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[color:var(--mochi-text-muted)] absolute start-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none" />
            <input
              value={identifier}
              onChange={(event) => { setIdentifier(event.target.value); setAddError(null); }}
              placeholder={p.friendNamePlaceholder}
              aria-label={p.friendNamePlaceholder}
              className="mochi-input-soft ps-10"
            />
          </div>
          <button
            type="submit"
            disabled={!identifier.trim() || isAdding}
            className="mochi-btn-primary inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl text-[13px] font-bold disabled:opacity-45 shrink-0"
          >
            {isAdding ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
            <span>{p.add}</span>
          </button>
        </div>
        <p className="text-xs text-[color:var(--mochi-text-sub)]">{p.friendsHint}</p>
        {addError && (
          <p role="alert" className="text-xs text-rose-400 flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{addError}</span>
          </p>
        )}
      </form>

      {onFollowFriend && (
        <PartyJoinBar
          onJoinParty={(gameId, shard) => onFollowFriend(gameId, shard)}
          inGameFriendsCount={friends.filter((f) => f.presence === 'in_game').length}
        />
      )}

      {/* Filter Toolbar (only when friends exist) */}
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
              {p.friendsOnlineFilter}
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

      {/* Friend Cards Grid */}
      {friends.length === 0 ? (
        <PageEmpty icon={Users} title={p.friendsEmpty} hint={p.friendsHint} />
      ) : visibleFriends.length === 0 ? (
        <PageEmpty icon={Users} title={p.friendsEmpty} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {visibleFriends.map((friend) => (
            <div key={friend.id} className="mochi-card-soft flex items-center gap-3.5">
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
                <p className="text-sm font-bold text-[color:var(--mochi-text)] truncate">{friend.name}</p>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[color:var(--mochi-text-sub)]">
                  {friend.username && <span>@{friend.username}</span>}
                  {friend.numericId && (
                    <span className="inline-flex items-center gap-0.5 text-[color:var(--mochi-blue)]">
                      <Hash className="w-3 h-3" aria-hidden="true" />
                      {friend.numericId}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <PresenceBadge status={friend.presence} label={presenceLabel(friend.presence)} size="sm" />
                  {friend.presence === 'in_game' && friend.currentGameTitle && (
                    <span className="text-[11px] font-semibold text-emerald-400 truncate max-w-[140px]">
                      {friend.currentGameTitle}{typeof friend.currentShard === 'number' ? ` #${friend.currentShard}` : ''}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {onFollowFriend && friend.presence === 'in_game' && friend.currentGameId && (
                  <button
                    type="button"
                    onClick={() => onFollowFriend(friend.currentGameId!, friend.currentShard)}
                    className="mochi-btn-primary inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-bold"
                    title={p.friendFollowJoin}
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{p.friendFollowJoin}</span>
                  </button>
                )}
                {onOpenMessages && (
                  <button
                    type="button"
                    onClick={() => onOpenMessages(friend.id)}
                    className="mochi-btn-secondary p-2 rounded-xl"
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
          ))}
        </div>
      )}
    </div>
  );
};

export default FriendsPage