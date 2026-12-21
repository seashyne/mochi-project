// Public player profile action bar: live Online/In-Game status pill, 1-click Join,
// Add/Remove Friend toggle, and direct Message shortcut.

import React, { useState } from 'react';
import { Loader2, MessageSquare, Play, UserCheck, UserMinus, UserPlus } from 'lucide-react';
import type { UserProfile } from '../../api/types';
import { PresenceBadge } from '../common/PresenceBadge';
import { useI18n } from '../../i18n/context';
import { useAuthStore } from '../../store/useAuthStore';
import { useSocialStore, type SocialPresence } from '../../store/useSocialStore';

export interface ExternalProfileActionsProps {
  profile: UserProfile;
  onFollowFriend?: (gameId: string, shard?: number | null) => void;
  onOpenMessages?: (identifier: string) => void;
}

export const ExternalProfileActions: React.FC<ExternalProfileActionsProps> = ({
  profile,
  onFollowFriend,
  onOpenMessages
}) => {
  const { t } = useI18n();
  const p = t.pages;
  const token = useAuthStore((s) => s.token);
  const friends = useSocialStore((s) => s.friends);
  const addCloudFriend = useSocialStore((s) => s.addCloudFriend);
  const removeCloudFriend = useSocialStore((s) => s.removeCloudFriend);
  const [busy, setBusy] = useState(false);

  const isFriend = friends.some(
    (f) => f.id === profile.id || (f.username && f.username.toLowerCase() === profile.username.toLowerCase())
  );
  const status: SocialPresence = profile.presence ?? 'offline';
  const statusLabel =
    status === 'in_game'
      ? p.friendInGame
      : status === 'studio'
        ? p.friendStudio
        : status === 'offline'
          ? p.friendOffline
          : p.friendOnline;

  const handleToggleFriend = async () => {
    if (!token || busy) return;
    setBusy(true);
    if (isFriend) {
      await removeCloudFriend(profile.id, token);
    } else {
      await addCloudFriend(profile.username || String(profile.numericId), token);
    }
    setBusy(false);
  };

  return (
    <div className="mochi-card-soft flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <PresenceBadge status={status} label={statusLabel} size="md" />
        {status === 'in_game' && profile.currentGameTitle && (
          <span className="text-xs font-bold text-emerald-500">
            {profile.currentGameTitle}
            {typeof profile.currentShard === 'number' ? ` #${profile.currentShard}` : ''}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {onFollowFriend && status === 'in_game' && profile.currentGameId && (
          <button
            type="button"
            onClick={() => onFollowFriend(profile.currentGameId!, profile.currentShard)}
            className="mochi-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{p.friendFollowJoin}</span>
          </button>
        )}

        {token && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleToggleFriend()}
            className={
              isFriend
                ? 'mochi-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-emerald-500'
                : 'mochi-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold'
            }
          >
            {busy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : isFriend ? (
              <UserCheck className="w-3.5 h-3.5" />
            ) : (
              <UserPlus className="w-3.5 h-3.5" />
            )}
            <span>{isFriend ? p.friendsTitle : p.add}</span>
            {isFriend && <UserMinus className="w-3 h-3 opacity-60" />}
          </button>
        )}

        {onOpenMessages && (
          <button
            type="button"
            onClick={() => onOpenMessages(profile.id)}
            className="mochi-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{p.messageFriend}</span>
          </button>
        )}
      </div>
    </div>
  );
};
