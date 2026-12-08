// Cloud-backed social graph store: real D1 friendships, direct messages, trades, groups, and announcements.

import { create } from 'zustand';
import { authApi } from '../api/auth';
import { communitySocialApi } from '../api/communitySocial';
import { socialApi, type CloudFriend, type CloudTradeOffer } from '../api/social';
import { fetchCommunitySnapshot } from './socialCommunityActions';
import { ChatThread, EMPTY_ANNOUNCEMENTS, PersistedSocial, SocialFriend, SocialTier, TradeOffer, TradeStatus } from './socialTypes';
import { clearPersistedSocial, loadPersistedSocial, newSocialId, nowIso, persistSocial, SOCIAL_GRADIENTS } from './socialPersistence';

export type { ChatMessage, ChatThread, SocialFriend, SocialGroup, SocialPresence, SocialTier, TradeOffer, TradeStatus } from './socialTypes';

export interface SocialState extends PersistedSocial {
  isSyncing: boolean;
  syncFromCloud: (token?: string | null) => Promise<void>;
  syncCommunityPublic: (token?: string | null) => Promise<void>;
  clearCloudSession: () => void;
  addCloudFriend: (identifier: string, token: string) => Promise<{ ok: boolean; error?: string }>;
  removeCloudFriend: (id: string, token?: string | null) => Promise<void>;
  openPeerConversation: (identifier: string) => Promise<{ id: string | null; error?: string }>;
  sendCloudMessage: (threadId: string, body: string, token: string) => Promise<boolean>;
  markThreadReadCloud: (threadId: string, token?: string | null) => Promise<void>;
  createCloudOffer: (payload: { itemId: string; recipientIdentifier: string; note?: string }, token: string) => Promise<{ ok: boolean; error?: string }>;
  acceptCloudOffer: (id: string, token: string) => Promise<{ ok: boolean; error?: string }>;
  cancelCloudOffer: (id: string, token: string) => Promise<void>;
  createCloudGroup: (name: string, description: string, token?: string | null) => Promise<void>;
  toggleCloudGroup: (id: string, token?: string | null) => Promise<void>;
  markCloudNoticeRead: (id: string, token?: string | null) => Promise<void>;
  markAllCloudNoticesRead: (ids: string[], token?: string | null) => Promise<void>;
  setCloudPlusMember: (value: boolean, token?: string | null) => Promise<void>;
  addFriend: (name: string) => boolean;
  removeFriend: (id: string) => void;
  ensureThread: (nameOrId: string) => string;
  sendMessage: (threadId: string, body: string) => void;
  markThreadRead: (threadId: string) => void;
  createGroup: (name: string, description: string) => void;
  toggleGroup: (id: string) => void;
  createOffer: (itemId: string, itemName: string, toName: string, note: string) => void;
  setOfferStatus: (id: string, status: TradeStatus) => void;
  markNoticeRead: (id: string) => void;
  markAllNoticesRead: (ids: string[]) => void;
  setPlusMember: (value: boolean) => void;
  resetSocial: () => void;
}

function tierFor(role: string, key: string): { tier: SocialTier; innerGradient: string } {
  const index = key.length % SOCIAL_GRADIENTS.length;
  const tier: SocialTier = role === 'admin' ? 'gold' : role === 'creator' ? 'cyber' : index === 1 ? 'silver' : 'bronze';
  return { tier, innerGradient: SOCIAL_GRADIENTS[index] };
}

function mapFriend(f: CloudFriend): SocialFriend {
  const style = tierFor(f.role, f.username);
  return {
    id: f.id, name: f.displayName || f.username, username: f.username, numericId: f.numericId, avatarUrl: f.avatarUrl ?? null,
    presence: f.presence ?? 'online',
    currentGameId: f.currentGameId ?? null,
    currentGameTitle: f.currentGameTitle ?? null,
    currentShard: f.currentShard ?? null,
    tier: style.tier, innerGradient: style.innerGradient, addedAt: f.addedAt
  };
}

function mapOffer(o: CloudTradeOffer): TradeOffer {
  return {
    id: o.id, itemId: o.itemId, itemName: o.itemName, slot: o.slot, senderId: o.senderId, senderName: o.senderName,
    recipientId: o.recipientId, recipientName: o.recipientName, toName: o.isIncoming ? o.senderName : o.recipientName,
    note: o.note, status: o.status, isIncoming: o.isIncoming, at: o.at
  };
}

function toPersisted(state: SocialState): PersistedSocial {
  return {
    friends: state.friends, threads: state.threads, groups: state.groups,
    offers: state.offers, readNoticeIds: state.readNoticeIds,
    announcements: state.announcements ?? EMPTY_ANNOUNCEMENTS,
    isPlusMember: state.isPlusMember
  };
}

const initial = loadPersistedSocial();

export const useSocialStore = create<SocialState>((set, get) => {
  const commit = (patch: Partial<SocialState>) => {
    set(patch);
    persistSocial(toPersisted(get()));
  };

  return {
    ...initial,
    isSyncing: false,

    syncFromCloud: async (token) => {
      if (!token) return;
      set({ isSyncing: true });
      try {
        const [friends, threads, offers, comm] = await Promise.all([
          socialApi.listFriends(token),
          socialApi.listMessages(token),
          socialApi.listTrades(token),
          fetchCommunitySnapshot(token)
        ]);
        commit({
          friends: friends.map(mapFriend), threads, offers: offers.map(mapOffer),
          groups: comm.groups, announcements: comm.announcements,
          readNoticeIds: Array.from(new Set([...get().readNoticeIds, ...comm.readNoticeIds])),
          ...(comm.isPlusMember !== undefined ? { isPlusMember: comm.isPlusMember } : {})
        });
      } catch {
        // Retain current state when API is temporarily unreachable
      } finally {
        set({ isSyncing: false });
      }
    },

    syncCommunityPublic: async (token) => {
      try {
        const comm = await fetchCommunitySnapshot(token);
        commit({
          ...(comm.groups.length > 0 ? { groups: comm.groups } : {}),
          ...(comm.announcements.length > 0 ? { announcements: comm.announcements } : {}),
          ...(comm.readNoticeIds.length > 0 ? { readNoticeIds: Array.from(new Set([...get().readNoticeIds, ...comm.readNoticeIds])) } : {}),
          ...(comm.isPlusMember !== undefined ? { isPlusMember: comm.isPlusMember } : {})
        });
      } catch { /* ignore */ }
    },

    clearCloudSession: () => {
      clearPersistedSocial();
      set({ friends: [], threads: [], offers: [], isSyncing: false });
    },

    addCloudFriend: async (identifier, token) => {
      try {
        const added = await socialApi.addFriend(identifier, token);
        const mapped = mapFriend(added);
        commit({ friends: [mapped, ...get().friends.filter((f) => f.id !== mapped.id)] });
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Failed to add friend' };
      }
    },

    removeCloudFriend: async (id, token) => {
      commit({ friends: get().friends.filter((f) => f.id !== id) });
      if (token) {
        try { await socialApi.removeFriend(id, token); } catch { /* Best effort */ }
      }
    },

    openPeerConversation: async (identifier) => {
      const clean = identifier.trim().replace(/^[@#]/, '');
      if (!clean) return { id: null };
      const existing = get().threads.find(
        (t) => t.id === clean || t.peerId === clean || t.username?.toLowerCase() === clean.toLowerCase() || t.name.toLowerCase() === clean.toLowerCase()
      );
      if (existing) return { id: existing.id };
      const fromFriend = get().friends.find(
        (f) => f.id === clean || f.username?.toLowerCase() === clean.toLowerCase() || String(f.numericId || '') === clean
      );
      if (fromFriend) {
        const next: ChatThread = {
          id: fromFriend.id, peerId: fromFriend.id, name: fromFriend.name,
          username: fromFriend.username, numericId: fromFriend.numericId, messages: [], unread: 0
        };
        commit({ threads: [next, ...get().threads] });
        return { id: next.id };
      }
      try {
        const res = await authApi.getProfile(clean);
        const u = res.user;
        const next: ChatThread = {
          id: u.id, peerId: u.id, name: u.displayName || u.username,
          username: u.username, numericId: u.numericId, messages: [], unread: 0
        };
        commit({ threads: [next, ...get().threads.filter((t) => t.id !== next.id)] });
        return { id: next.id };
      } catch (err) {
        return { id: null, error: err instanceof Error ? err.message : 'Player not found' };
      }
    },

    sendCloudMessage: async (threadId, body, token) => {
      const clean = body.trim();
      if (!clean) return false;
      const thread = get().threads.find((t) => t.id === threadId);
      const targetKey = thread?.peerId || thread?.username || thread?.name || threadId;
      try {
        const res = await socialApi.sendMessage(
          thread?.peerId ? { recipientId: thread.peerId, body: clean } : { identifier: targetKey, body: clean },
          token
        );
        const updated = get().threads.some((t) => t.id === threadId || t.id === res.peer.id)
          ? get().threads.map((t) =>
              t.id === threadId || t.id === res.peer.id
                ? { ...t, id: res.peer.id, peerId: res.peer.id, name: res.peer.name, username: res.peer.username, numericId: res.peer.numericId, messages: [...t.messages, res.message] }
                : t
            )
          : [{ id: res.peer.id, peerId: res.peer.id, name: res.peer.name, username: res.peer.username, numericId: res.peer.numericId, unread: 0, messages: [res.message] }, ...get().threads];
        commit({ threads: updated });
        return true;
      } catch {
        return false;
      }
    },

    markThreadReadCloud: async (threadId, token) => {
      commit({ threads: get().threads.map((t) => (t.id === threadId ? { ...t, unread: 0 } : t)) });
      if (token) {
        try { await socialApi.markMessagesRead(threadId, token); } catch { /* ignore */ }
      }
    },

    createCloudOffer: async (payload, token) => {
      try {
        const created = await socialApi.createTradeOffer(payload, token);
        commit({ offers: [mapOffer(created), ...get().offers] });
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Trade offer failed' };
      }
    },

    acceptCloudOffer: async (id, token) => {
      try {
        await socialApi.acceptTradeOffer(id, token);
        commit({ offers: get().offers.map((o) => (o.id === id ? { ...o, status: 'completed' } : o)) });
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'Accept failed' };
      }
    },

    cancelCloudOffer: async (id, token) => {
      try {
        await socialApi.cancelTradeOffer(id, token);
        commit({ offers: get().offers.map((o) => (o.id === id ? { ...o, status: 'cancelled' } : o)) });
      } catch { /* ignore */ }
    },

    addFriend: (name) => {
      const clean = name.trim();
      if (!clean || get().friends.some((f) => f.name.toLowerCase() === clean.toLowerCase())) return false;
      const style = tierFor('user', clean);
      commit({ friends: [{ id: newSocialId('friend'), name: clean, presence: 'online', ...style, addedAt: nowIso() }, ...get().friends] });
      return true;
    },
    removeFriend: (id) => commit({ friends: get().friends.filter((f) => f.id !== id) }),
    ensureThread: (nameOrId) => {
      const clean = nameOrId.trim();
      const existing = get().threads.find((t) => t.id === clean || t.peerId === clean || t.name.toLowerCase() === clean.toLowerCase());
      if (existing) return existing.id;
      const friend = get().friends.find((f) => f.id === clean || f.name.toLowerCase() === clean.toLowerCase() || f.username?.toLowerCase() === clean.toLowerCase());
      const id = friend?.id || newSocialId('thread');
      commit({ threads: [{ id, peerId: friend?.id, name: friend?.name || clean || 'Chat', username: friend?.username, numericId: friend?.numericId, messages: [], unread: 0 }, ...get().threads] });
      return id;
    },
    sendMessage: (threadId, body) => { const clean = body.trim(); if (clean) commit({ threads: get().threads.map((t) => (t.id === threadId ? { ...t, messages: [...t.messages, { id: newSocialId('msg'), author: 'You', body: clean, at: nowIso(), self: true }] } : t)) }); },
    markThreadRead: (threadId) => commit({ threads: get().threads.map((t) => (t.id === threadId ? { ...t, unread: 0 } : t)) }),
    createGroup: (name, description) => { if (name.trim()) commit({ groups: [{ id: newSocialId('group'), name: name.trim(), description: description.trim(), members: 1, joined: true }, ...get().groups] }); },
    toggleGroup: (id) => commit({ groups: get().groups.map((g) => (g.id === id ? { ...g, joined: !g.joined, members: Math.max(0, g.members + (g.joined ? -1 : 1)) } : g)) }),
    createCloudGroup: async (name, description, token) => {
      if (!name.trim()) return;
      if (!token) { get().createGroup(name, description); return; }
      try {
        const g = await communitySocialApi.createGroup({ name, description }, token);
        commit({ groups: [{ id: g.id, name: g.name, description: g.description, members: g.members, joined: g.joined }, ...get().groups] });
      } catch { get().createGroup(name, description); }
    },
    toggleCloudGroup: async (id, token) => {
      get().toggleGroup(id);
      if (token) {
        const res = await communitySocialApi.toggleGroup(id, token).catch(() => null);
        if (res) commit({ groups: get().groups.map((g) => (g.id === id ? { ...g, joined: res.joined, members: res.members } : g)) });
      }
    },
    markCloudNoticeRead: async (id, token) => {
      get().markNoticeRead(id);
      if (token) await communitySocialApi.markAnnouncementsRead([id], token).catch(() => {});
    },
    markAllCloudNoticesRead: async (ids, token) => {
      get().markAllNoticesRead(ids);
      if (token && ids.length > 0) await communitySocialApi.markAnnouncementsRead(ids, token).catch(() => {});
    },
    setCloudPlusMember: async (value, token) => {
      get().setPlusMember(value);
      if (token) {
        const res = await communitySocialApi.setPlusStatus(value, token).catch(() => null);
        if (res) commit({ isPlusMember: res.active });
      }
    },
    createOffer: (itemId, itemName, toName, note) => commit({ offers: [{ id: newSocialId('offer'), itemId, itemName, toName, note: note.trim(), status: 'open', at: nowIso() }, ...get().offers] }),
    setOfferStatus: (id, status) => commit({ offers: get().offers.map((o) => (o.id === id ? { ...o, status } : o)) }),
    markNoticeRead: (id) => { if (!get().readNoticeIds.includes(id)) commit({ readNoticeIds: [...get().readNoticeIds, id] }); },
    markAllNoticesRead: (ids) => commit({ readNoticeIds: Array.from(new Set([...get().readNoticeIds, ...ids])) }),
    setPlusMember: (value) => commit({ isPlusMember: value }),
    resetSocial: () => { clearPersistedSocial(); set({ ...loadPersistedSocial() }); }
  };
});
