// Social state persistence helpers — cleanly starts empty with zero seeded mock conversations

import { PersistedSocial } from './socialTypes';

export const SOCIAL_STORAGE_KEY = 'mochi_social_v1';

export const SOCIAL_GRADIENTS = [
  'from-sky-900 via-slate-900 to-indigo-950',
  'from-emerald-900 via-slate-900 to-teal-950',
  'from-indigo-900 via-slate-900 to-purple-950',
  'from-amber-900 via-slate-900 to-rose-950'
];

export function newSocialId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

function readStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    // Storage access can be blocked in private modes
  }
  return null;
}

export function loadPersistedSocial(): PersistedSocial {
  const fallback: PersistedSocial = {
    friends: [],
    threads: [],
    groups: [],
    offers: [],
    readNoticeIds: [],
    announcements: [],
    isPlusMember: false
  };
  const storage = readStorage();
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(SOCIAL_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedSocial>;
    const rawThreads = Array.isArray(parsed.threads) ? parsed.threads : [];
    // Purge legacy seeded system welcome thread if cached from an earlier build
    const threads = rawThreads.filter((t) => t && t.id !== 'thread_system');
    return {
      friends: Array.isArray(parsed.friends) ? parsed.friends : [],
      threads,
      groups: Array.isArray(parsed.groups) ? parsed.groups : [],
      offers: Array.isArray(parsed.offers) ? parsed.offers : [],
      readNoticeIds: Array.isArray(parsed.readNoticeIds) ? parsed.readNoticeIds : [],
      announcements: Array.isArray(parsed.announcements) ? parsed.announcements : [],
      isPlusMember: Boolean(parsed.isPlusMember)
    };
  } catch {
    return fallback;
  }
}

export function persistSocial(state: PersistedSocial): void {
  const storage = readStorage();
  if (!storage) return;
  try {
    storage.setItem(SOCIAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or privacy errors
  }
}

export function clearPersistedSocial(): void {
  const storage = readStorage();
  if (!storage) return;
  try {
    storage.removeItem(SOCIAL_STORAGE_KEY);
  } catch {
    // Ignore privacy errors
  }
}
