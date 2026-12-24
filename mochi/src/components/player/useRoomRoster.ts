// Subscribes to RealtimeRoomClient presence events and tracks real peers in the active map instance.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { buildRoomInviteUrl, RealtimeRoomClient } from '../../api/rooms';
import { communitySocialApi } from '../../api/communitySocial';
import type { PlayerPresence, RoomEvent } from '../../api/types';
import { useAuthStore } from '../../store/useAuthStore';

export interface RoomServerMeta {
  authority?: string;
  tickRate?: number;
  region?: string;
  colliders?: number;
}

export interface RoomRosterState {
  peers: PlayerPresence[];
  selfId: string | null;
  shard: number | null;
  inviteUrl: string;
  serverMeta: RoomServerMeta | null;
  mutedPeerIds: Set<string>;
  speakingPeerIds: Set<string>;
  toggleMutePeer: (peerId: string) => void;
}

export function mergeRosterWithSelf(
  peers: PlayerPresence[],
  selfId: string | null,
  localUser: { id: string; username: string; displayName?: string | null } | null
): PlayerPresence[] {
  const byId = new Map<string, PlayerPresence>();
  const activeSelfId = selfId;
  for (const peer of peers) {
    if (peer?.id && peer.username) {
      const display =
        peer.id === activeSelfId && localUser ? localUser.displayName || localUser.username : peer.username;
      byId.set(peer.id, { ...peer, username: display });
    }
  }
  if (localUser && activeSelfId === localUser.id && !byId.has(activeSelfId)) {
    byId.set(activeSelfId, {
      id: activeSelfId,
      username: localUser.displayName || localUser.username,
      joinedAt: Date.now()
    });
  }
  return Array.from(byId.values()).sort((a, b) => {
    if (a.id === activeSelfId) return -1;
    if (b.id === activeSelfId) return 1;
    return a.username.localeCompare(b.username);
  });
}

export function useRoomRoster(roomClient: RealtimeRoomClient | null): RoomRosterState {
  const localUser = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const [rawPeers, setRawPeers] = useState<PlayerPresence[]>([]);
  const [selfId, setSelfId] = useState<string | null>(null);
  const [shard, setShard] = useState<number | null>(null);
  const [serverMeta, setServerMeta] = useState<RoomServerMeta | null>(null);
  const [mutedPeerIds, setMutedPeerIds] = useState<Set<string>>(() => new Set());
  const [speakingPeerIds, setSpeakingPeerIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const reset = () => {
      setRawPeers([]);
      setSelfId(null);
      setShard(null);
      setServerMeta(null);
      setSpeakingPeerIds(new Set());
    };
    reset();
    if (!roomClient) return;

    const handleEvent = (event: RoomEvent) => {
      if (event.type === 'room_state') {
        const data = event.data as {
          playerId?: string;
          players?: PlayerPresence[];
          shard?: number;
          authority?: string;
          tickRate?: number;
          region?: string;
          colliders?: number;
        } | undefined;
        if (!data?.playerId || !Array.isArray(data.players)) return;
        setSelfId(data.playerId);
        if (typeof data?.shard === 'number') setShard(data.shard);
        setRawPeers(data.players);
        if (data?.authority || typeof data?.tickRate === 'number' || data?.region) {
          setServerMeta({
            authority: data.authority,
            tickRate: data.tickRate,
            region: data.region,
            colliders: data.colliders
          });
        }
      } else if (event.type === 'player_joined') {
        const peer = event.data as PlayerPresence | undefined;
        if (!peer?.id) return;
        setRawPeers((prev) => {
          const rest = prev.filter((p) => p.id !== peer.id);
          return [...rest, peer];
        });
      } else if (event.type === 'leaderstats') {
        const data = event.data as { playerId?: string; stats?: Record<string, number | string> } | undefined;
        const targetId = data?.playerId ?? event.senderId;
        if (!targetId || !data?.stats) return;
        setRawPeers((prev) =>
          prev.map((p) => (p.id === targetId ? { ...p, stats: { ...(p.stats ?? {}), ...data.stats } } : p))
        );
      } else if (event.type === 'voice_state') {
        const data = event.data as { playerId?: string; muted?: boolean; speaking?: boolean; enabled?: boolean } | undefined;
        const targetId = data?.playerId ?? event.senderId;
        if (!targetId) return;
        setRawPeers((prev) =>
          prev.map((p) =>
            p.id === targetId ? { ...p, voiceMuted: Boolean(data?.muted), voiceActive: Boolean(data?.enabled) } : p
          )
        );
        setSpeakingPeerIds((prev) => {
          const has = prev.has(targetId);
          const shouldSpeak = Boolean(data?.speaking) && !data?.muted;
          if (has === shouldSpeak) return prev;
          const next = new Set(prev);
          if (shouldSpeak) next.add(targetId);
          else next.delete(targetId);
          return next;
        });
      } else if (event.type === 'player_left') {
        const leftId = (event.data as { playerId?: string } | undefined)?.playerId ?? event.senderId;
        if (!leftId) return;
        setRawPeers((prev) => prev.filter((p) => p.id !== leftId));
        setSpeakingPeerIds((prev) => {
          if (!prev.has(leftId)) return prev;
          const next = new Set(prev);
          next.delete(leftId);
          return next;
        });
      }
    };

    const unsubscribe = roomClient.subscribe(handleEvent);
    const stopWatching = roomClient.onDisconnected(reset);
    return () => { unsubscribe(); stopWatching(); };
  }, [roomClient]);

  // Publish live in_game presence with the resolved room shard so friends can 1-click Join the exact instance
  useEffect(() => {
    if (!roomClient || !token || shard === null) return;
    const baseRoom = roomClient.roomId.split('#')[0].replace(/^room_/, '');
    if (!baseRoom) return;
    const report = () => {
      void communitySocialApi
        .sendPresence({ status: 'in_game', gameId: baseRoom, shard }, token)
        .catch(() => {});
    };
    report();
    const timer = window.setInterval(report, 25_000);
    return () => window.clearInterval(timer);
  }, [roomClient, token, shard]);

  const toggleMutePeer = useCallback((peerId: string) => {
    setMutedPeerIds((prev) => {
      const next = new Set(prev);
      if (next.has(peerId)) next.delete(peerId);
      else next.add(peerId);
      return next;
    });
  }, []);

  const peers = useMemo(
    () => selfId ? mergeRosterWithSelf(rawPeers, selfId, localUser) : [],
    [rawPeers, selfId, localUser]
  );

  const inviteUrl = useMemo(() => buildRoomInviteUrl(shard), [shard]);

  return { peers, selfId, shard, inviteUrl, serverMeta, mutedPeerIds, speakingPeerIds, toggleMutePeer };
}
