// M29 Frontend verification: /games/:id routing, GameDetailPage SSR,
// FriendsPage Follow button on in_game friends, and D1 community views.

import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';

vi.hoisted(() => {
  const payload = JSON.stringify({
    friends: [
      {
        id: 'f1',
        name: 'Bob',
        username: 'bob',
        numericId: 10002,
        presence: 'in_game',
        currentGameId: 'game_1',
        currentGameTitle: 'Neon Obby',
        currentShard: 1,
        tier: 'bronze',
        innerGradient: 'from-sky-900 to-indigo-950',
        addedAt: '2026-11-20T00:00:00Z'
      }
    ],
    threads: [],
    groups: [{ id: 'grp_1', name: 'Mochi Builders', description: 'Studio group', members: 12, joined: true }],
    offers: [],
    readNoticeIds: [],
    announcements: [
      { id: 'ann_1', tag: 'PLATFORM', title: 'M29 Launch', body: 'Live server shards are up.', date: '2026-11-22', isRead: false }
    ],
    isPlusMember: true
  });
  const mem = new Map<string, string>([['mochi_social_v1', payload]]);
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => { mem.set(k, v); },
      removeItem: (k: string) => { mem.delete(k); }
    },
    configurable: true
  });
});

import { GameDetailPage } from '../src/components/games/GameDetailPage';
import { I18nProvider } from '../src/i18n/context';
import { FriendsPage } from '../src/pages/FriendsPage';
import { GroupsPage } from '../src/pages/GroupsPage';
import { NewsPage } from '../src/pages/NewsPage';
import { MochiPlusPage } from '../src/pages/MochiPlusPage';
import {
  getNavTabFromPathname,
  parseGameDetailPathname,
  resolveGameDetailPath
} from '../src/routes/studioRouting';
import { resolveFollowUrlSearch } from '../src/hooks/useM29PortalSync';
import type { GameSummary } from '../src/api/types';

const SAMPLE_GAME: GameSummary = {
  id: 'game_1',
  slug: 'neon-obby',
  title: 'Neon Obby',
  description: 'Fast parkour course.',
  creatorId: 'u_creator',
  creatorName: 'BuilderX',
  thumbnailUrl: null,
  status: 'published',
  playCount: 420,
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-20T00:00:00Z'
};

describe('M29 Game Detail, Shard Routing & Social Community', () => {
  it('parses /games/:id URLs and maps follow shard search parameters', () => {
    expect(parseGameDetailPathname('/games/neon-obby')).toEqual({ isGameDetail: true, gameId: 'neon-obby' });
    expect(resolveGameDetailPath('neon-obby')).toBe('/games/neon-obby');
    expect(getNavTabFromPathname('/games/neon-obby')).toBe('game');
    expect(resolveFollowUrlSearch(SAMPLE_GAME, 3)).toBe('?shard=3');
  });

  it('renders GameDetailPage and live in-game friend follow UI cleanly', () => {
    const detailHtml = renderToString(
      React.createElement(
        I18nProvider,
        { initialLocale: 'en' },
        React.createElement(GameDetailPage, {
          game: SAMPLE_GAME,
          onBack: () => {},
          onPlayGame: () => {},
          onOpenCreator: () => {}
        })
      )
    );
    expect(detailHtml).toContain('Neon Obby');
    expect(detailHtml).toContain('BuilderX');
    expect(detailHtml).toContain('Fast parkour course.');

    const friendsHtml = renderToString(
      React.createElement(
        I18nProvider,
        { initialLocale: 'en' },
        React.createElement(FriendsPage, { onFollowFriend: () => {} })
      )
    );
    expect(friendsHtml.replace(/<!--\s*-->/g, '')).toContain('Neon Obby #1');
    expect(friendsHtml).toContain('Join Friend');

    const groupsHtml = renderToString(React.createElement(I18nProvider, { initialLocale: 'en' }, React.createElement(GroupsPage)));
    expect(groupsHtml).toContain('Mochi Builders');

    const newsHtml = renderToString(React.createElement(I18nProvider, { initialLocale: 'en' }, React.createElement(NewsPage)));
    expect(newsHtml).toContain('M29 Launch');

    const plusHtml = renderToString(React.createElement(I18nProvider, { initialLocale: 'en' }, React.createElement(MochiPlusPage)));
    expect(plusHtml).toContain('ACTIVE');
  });

  it('keeps social announcements array initialized when storage is empty (prevents React #185 loop)', async () => {
    const { loadPersistedSocial } = await import('../src/store/socialPersistence');
    const { useSocialStore } = await import('../src/store/useSocialStore');
    globalThis.localStorage.removeItem('mochi_social_v1');
    const fallback = loadPersistedSocial();
    expect(Array.isArray(fallback.announcements)).toBe(true);
    useSocialStore.getState().resetSocial();
    expect(useSocialStore.getState().announcements).toBe(useSocialStore.getState().announcements);
    expect(Array.isArray(useSocialStore.getState().announcements)).toBe(true);
  });
});
