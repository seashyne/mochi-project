// Live player search, active community discovery, personal Friend Tag copy, live presence badges,
// click-to-profile navigation, and 1-click Add Friend / Join actions.

import React, { useEffect, useState } from 'react';
import {
  AlertCircle, Check, Copy, Hash, Loader2, Play, Search, UserCheck, UserPlus, UserRound
} from 'lucide-react';
import { socialApi, type CloudPlayerSearchResult } from '../../api/social';
import { AvatarFrame } from '../common/AvatarFrame';
import { PresenceBadge } from '../common/PresenceBadge';
import { buildAvatarSnapshotSvg } from '../../engine/avatar/avatarSnapshot';
import { useI18n } from '../../i18n/context';
import { useAuthStore } from '../../store/useAuthStore';
import { useSocialStore, type SocialPresence } from '../../store/useSocialStore';

export interface FriendSearchPanelProps {
  onOpenProfile?: (identifier: string) => void;
  onFollowFriend?: (gameId: string, shard?: number | null) => void;
}

export const FriendSearchPanel: React.FC<FriendSearchPanelProps> = ({ onOpenProfile, onFollowFriend }) => {
  const { t } = useI18n();
  const p = t.pages;
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const friends = useSocialStore((s) => s.friends);
  const addCloudFriend = useSocialStore((s) => s.addCloudFriend);
  const addLocalFriend = useSocialStore((s) => s.addFriend);

  const [identifier, setIdentifier] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const [results, setResults] = useState<CloudPlayerSearchResult[]>([]);
  const [discovered, setDiscovered] = useState<CloudPlayerSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [copiedSelf, setCopiedSelf] = useState(false);

  const friendIds = new Set(friends.map((f) => f.id));

  const presenceLabel = (status: SocialPresence): string => {
    if (status === 'in_game') return p.friendInGame;
    if (status === 'studio') return p.friendStudio;
    if (status === 'offline') return p.friendOffline;
    return p.friendOnline;
  };

  // Load live online/active players for discovery when logged in
  useEffect(() => {
    if (!token) { setDiscovered([]); return; }
    let cancelled = false;
    const loadDiscover = () => {
      void socialApi.discoverPlayers(token, 6).then((list) => {
        if (!cancelled) setDiscovered(list);
      }).catch(() => {});
    };
    loadDiscover();
    const timer = window.setInterval(loadDiscover, 20_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [token]);

  useEffect(() => {
    const clean = identifier.trim();
    if (!token || clean.length < 1) {
      setResults([]);
      setIsSearching(false);
      return;
    }
    let cancelled = false;
    setIsSearching(true);
    const timer = window.setTimeout(() => {
      void socialApi
        .searchPlayers(clean, token)
        .then((list) => { if (!cancelled) setResults(list); })
        .catch(() => { if (!cancelled) setResults([]); })
        .finally(() => { if (!cancelled) setIsSearching(false); });
    }, 200);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [identifier, token]);

  const handleSubmit = async (event: React.FormEvent) => {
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
    if (res.ok) {
      setIdentifier('');
      setResults([]);
    } else {
      setAddError(res.error?.toLowerCase().includes('not found') ? p.friendNotFound : (res.error || p.friendNotFound));
    }
  };

  const handleQuickAdd = async (player: CloudPlayerSearchResult) => {
    if (!token || addingId) return;
    setAddError(null);
    setAddingId(player.id);
    const res = await addCloudFriend(player.username || String(player.numericId), token);
    setAddingId(null);
    if (res.ok) {
      setResults((prev) => prev.map((r) => (r.id === player.id ? { ...r, isFriend: true } : r)));
      setDiscovered((prev) => prev.map((r) => (r.id === player.id ? { ...r, isFriend: true } : r)));
    } else {
      setAddError(res.error || p.friendNotFound);
    }
  };

  const copyMyTag = () => {
    if (!user || typeof navigator === 'undefined' || !navigator.clipboard) return;
    const tag = user.numericId ? `@${user.username} (#${user.numericId})` : `@${user.username}`;
    void navigator.clipboard.writeText(tag);
    setCopiedSelf(true);
    window.setTimeout(() => setCopiedSelf(false), 1800);
  };

  const renderPlayerRow = (player: CloudPlayerSearchResult) => {
    const alreadyFriend = player.isFriend || friendIds.has(player.id);
    const label = player.displayName || player.username;
    const status: SocialPresence = player.presence ?? 'offline';
    return (
      <div key={player.id} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5">
        <button
          type="button"
          onClick={() => onOpenProfile?.(player.username || String(player.numericId))}
          className="flex items-center gap-3 min-w-0 flex-1 text-start group"
        >
          <AvatarFrame
            initials={label.slice(0, 2)}
            tier={player.role === 'admin' ? 'gold' : player.role === 'creator' ? 'cyber' : 'bronze'}
            size="sm"
            status={status}
            statusTitle={presenceLabel(status)}
            snapshotUrl={player.avatarUrl || buildAvatarSnapshotSvg(label)}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="text-xs font-bold text-[color:var(--mochi-text)] group-hover:text-[color:var(--mochi-blue)] truncate">
                {label}
              </p>
              <PresenceBadge status={status} label={presenceLabel(status)} size="sm" />
              {status === 'in_game' && player.currentGameTitle && (
                <span className="text-[11px] font-semibold text-emerald-500 truncate max-w-[160px]">
                  {player.currentGameTitle}{typeof player.currentShard === 'number' ? ` #${player.currentShard}` : ''}
                </span>
              )}
            </div>
            <p className="text-[11px] font-mono text-[color:var(--mochi-text-sub)] truncate">
              @{player.username} · #{player.numericId}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenProfile && (
            <button
              type="button"
              onClick={() => onOpenProfile(player.username || String(player.numericId))}
              className="mochi-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold"
              title={p.openProfile}
            >
              <UserRound className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{p.navProfile}</span>
            </button>
          )}
          {onFollowFriend && status === 'in_game' && player.currentGameId && (
            <button
              type="button"
              onClick={() => onFollowFriend(player.currentGameId!, player.currentShard)}
              className="mochi-btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-emerald-500"
            >
              <Play className="w-3 h-3 fill-current" />
              <span>{p.friendFollowJoin}</span>
            </button>
          )}
          {alreadyFriend ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-500/15 text-emerald-500">
              <UserCheck className="w-3.5 h-3.5" />
              <span>{p.friendsTitle}</span>
            </span>
          ) : (
            <button
              type="button"
              disabled={addingId === player.id}
              onClick={() => void handleQuickAdd(player)}
              className="mochi-btn-primary inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold"
            >
              {addingId === player.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
              <span>{p.add}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  const showingSearch = identifier.trim().length > 0;
  const listToRender = showingSearch ? results : discovered.filter((d) => !friendIds.has(d.id) && !d.isFriend);

  return (
    <form onSubmit={handleSubmit} className="mochi-panel space-y-3">
      {user && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[color:var(--mochi-border)]">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[color:var(--mochi-text-sub)]">
            <span className="font-semibold text-[color:var(--mochi-text)]">{p.you}:</span>
            <span className="font-mono text-[color:var(--mochi-text)]">@{user.username}</span>
            {user.numericId && (
              <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-[color:var(--mochi-blue-soft)] text-[color:var(--mochi-blue)] font-mono font-bold">
                <Hash className="w-3 h-3" aria-hidden="true" />
                {user.numericId}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={copyMyTag}
            className="mochi-btn-secondary inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold"
          >
            {copiedSelf ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedSelf ? t.player.inviteCopied : `@${user.username}`}</span>
          </button>
        </div>
      )}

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
          {isSearching && (
            <Loader2 className="w-4 h-4 animate-spin text-[color:var(--mochi-text-muted)] absolute end-3.5 top-1/2 -translate-y-1/2" />
          )}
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

      {listToRender.length > 0 && (
        <div className="rounded-xl border border-[color:var(--mochi-border)] bg-[color:var(--mochi-surface-2)] divide-y divide-[color:var(--mochi-border)] overflow-hidden">
          {listToRender.map(renderPlayerRow)}
        </div>
      )}

      <p className="text-xs text-[color:var(--mochi-text-sub)]">{p.friendsHint}</p>
      {addError && (
        <p role="alert" className="text-xs text-rose-400 flex items-center gap-1.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{addError}</span>
        </p>
      )}
    </form>
  );
};
