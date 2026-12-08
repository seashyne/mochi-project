// Social graph data types shared by the store, pages, and cloud sync

export type SocialPresence = 'online' | 'in_game' | 'studio' | 'offline';
export type SocialTier = 'bronze' | 'silver' | 'gold' | 'cyber';

export interface SocialFriend {
  id: string;
  name: string;
  username?: string;
  numericId?: number;
  avatarUrl?: string | null;
  presence: SocialPresence;
  currentGameId?: string | null;
  currentGameTitle?: string | null;
  currentShard?: number | null;
  tier: SocialTier;
  innerGradient: string;
  addedAt: string;
}

export interface SocialAnnouncement {
  id: string;
  tag: string;
  title: string;
  body: string;
  date: string;
  isRead?: boolean;
}

export interface ChatMessage {
  id: string;
  authorId?: string;
  author: string;
  body: string;
  at: string;
  self: boolean;
}

export interface ChatThread {
  id: string;
  peerId?: string;
  name: string;
  username?: string;
  numericId?: number;
  messages: ChatMessage[];
  unread: number;
}

export interface SocialGroup {
  id: string;
  name: string;
  description: string;
  members: number;
  joined: boolean;
  ownerId?: string | null;
  myRole?: 'owner' | 'developer' | 'member' | null;
}

export type TradeStatus = 'open' | 'completed' | 'cancelled';

export interface TradeOffer {
  id: string;
  itemId: string;
  itemName: string;
  slot?: string;
  senderId?: string;
  senderName?: string;
  recipientId?: string;
  recipientName?: string;
  toName: string;
  note: string;
  status: TradeStatus;
  isIncoming?: boolean;
  at: string;
}

export const EMPTY_ANNOUNCEMENTS: SocialAnnouncement[] = [];

export interface PersistedSocial {
  friends: SocialFriend[];
  threads: ChatThread[];
  groups: SocialGroup[];
  offers: TradeOffer[];
  readNoticeIds: string[];
  announcements: SocialAnnouncement[];
  isPlusMember: boolean;
}
