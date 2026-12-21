// Horizontal Friends Online carousel for DashboardHome with 1-click Join triggers.

import React from 'react';
import { Gamepad2, Hammer, UserPlus } from 'lucide-react';
import { useI18n } from '../../i18n/context';
import type { SocialFriend } from '../../store/useSocialStore';
import { UserAvatar } from '../common/UserAvatar';

export interface HomeFriendsCarouselProps {
  friends: SocialFriend[];
  onFollowFriend?: (gameId: string, shard?: number | null, accessCode?: string) => void;
  onOpenFriends?: () => void;
}

export const HomeFriendsCarousel: React.FC<HomeFriendsCarouselProps> = ({
  friends,
  onFollowFriend,
  onOpenFriends
}) => {
  const { t } = useI18n();
  const p = t.pages;

  const sorted = [...friends].sort((a, b) => {
    const score = (x: SocialFriend) => (x.presence === 'in_game' ? 3 : x.presence === 'studio' ? 2 : x.presence === 'online' ? 1 : 0);
    return score(b) - score(a);
  });
  const onlineCount = friends.filter((f) => f.presence !== 'offline').length;

  return (
    <section aria-label={p.homeFriendsOnlineTitle} className="portal-friends space-y-2.5" data-empty={!sorted.length}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-extrabold text-[color:var(--mochi-text)]">
            {p.homeFriendsOnlineTitle}
          </h2>
          <span className="px-2 py-0.5 rounded-full bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] text-[11px] font-bold text-[color:var(--mochi-text-sub)] tabular-nums">
            {onlineCount}
          </span>
        </div>
        {onOpenFriends && (
          <button
            type="button"
            onClick={onOpenFriends}
            className="text-xs font-bold text-[color:var(--mochi-blue)] hover:underline transition-colors"
          >
            {t.nav.friends}
          </button>
        )}
      </div>

      <div className="portal-contacts flex items-stretch gap-3 overflow-x-auto pb-1.5">
        {onOpenFriends && (
          <button
            type="button"
            onClick={onOpenFriends}
            className="shrink-0 w-24 p-2.5 rounded-2xl border border-[color:var(--mochi-border-light)] bg-[var(--mochi-card)] hover:bg-[var(--mochi-card-hover)] hover:border-[color:var(--mochi-blue)] flex flex-col items-center justify-center gap-1.5 transition-colors text-center"
          >
            <span className="w-11 h-11 rounded-full bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] flex items-center justify-center text-[color:var(--mochi-blue)]">
              <UserPlus className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="text-[11px] font-bold text-[color:var(--mochi-text-sub)] truncate w-full">
              {p.homeAddFriendShort}
            </span>
          </button>
        )}

        {sorted.slice(0, 12).map((friend) => {
          const isInGame = friend.presence === 'in_game' && Boolean(friend.currentGameId);
          const isStudio = friend.presence === 'studio';
          const isOnline = friend.presence !== 'offline';
          const statusText = isInGame
            ? friend.currentGameTitle || p.friendInGame
            : isStudio
              ? p.friendStudio
              : isOnline
                ? p.friendOnline
                : p.friendOffline;

          return (
            <button
              key={friend.id}
              type="button"
              onClick={() => {
                if (isInGame && friend.currentGameId && onFollowFriend) {
                  onFollowFriend(friend.currentGameId, friend.currentShard ?? null);
                } else {
                  onOpenFriends?.();
                }
              }}
              className="shrink-0 w-28 p-2.5 rounded-2xl border border-[color:var(--mochi-border)] bg-[var(--mochi-card)] hover:bg-[var(--mochi-card-hover)] hover:border-[color:var(--mochi-blue)] flex flex-col items-center gap-1.5 text-center transition-mochi-ui duration-fast ease-mochi-out group"
            >
              <UserAvatar
                name={friend.name}
                avatarUrl={friend.avatarUrl}
                size="md"
                online={isOnline}
              />
              <div className="text-xs font-bold text-[color:var(--mochi-text)] truncate w-full">
                {friend.name}
              </div>
              {isInGame && friend.currentGameId && onFollowFriend ? (
                <div className="w-full space-y-1">
                  <div className="text-[10px] font-medium text-[color:var(--mochi-text-sub)] truncate w-full">
                    {friend.currentGameTitle || p.friendInGame}
                    {typeof friend.currentShard === 'number' ? ` #${friend.currentShard}` : ''}
                  </div>
                  <span className="inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 dark:text-emerald-300 text-[10px] font-bold max-w-full truncate">
                    <Gamepad2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{p.homeJoinFriend}</span>
                  </span>
                </div>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] text-[color:var(--mochi-text-muted)] truncate w-full justify-center">
                  {isStudio && <Hammer className="w-2.5 h-2.5 text-sky-400 shrink-0" aria-hidden="true" />}
                  <span className="truncate">{statusText}</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
};
