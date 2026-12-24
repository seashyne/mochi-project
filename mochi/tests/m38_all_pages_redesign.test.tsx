// Tests for Mochi All-Pages UX/UI Redesign:
// Slim Roblox-style Topbar + Account Popover, 7-item Portal Rail + More disclosure,
// Friends Online Carousel, unobstructed Game Cards, Full-Page Avatar route, and Commerce Tabs.

import { describe, expect, it } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nProvider } from '../src/i18n/context';
import { SUPPORTED_LANGUAGES, type Language } from '../src/i18n/types';
import { MochiNavbar } from '../src/components/MochiNavbar';
import { Sidebar } from '../src/components/Sidebar';
import { DashboardHome } from '../src/components/DashboardHome';
import { HomeFriendsCarousel } from '../src/components/home/HomeFriendsCarousel';
import { CommerceTabsBar } from '../src/components/shop/CommerceTabsBar';
import { AvatarPage } from '../src/pages/AvatarPage';
import { resolveGameThumbnail } from '../src/components/home/gameThumbHelpers';
import { getNavTabFromPathname, resolveNavPath } from '../src/routes/studioRouting';
import { INITIAL_GAMES } from './catalogFixtures';
import type { UserProfile } from '../src/api/types';

const ROOT = path.resolve(__dirname, '..');

const SAMPLE_USER: UserProfile = {
  id: 'usr_1',
  username: 'seashyne',
  displayName: 'seashyne',
  numericId: 10002,
  email: 'player@tonnam.online',
  coins: 100,
  role: 'player',
  createdAt: '2026-11-01T00:00:00.000Z'
};

function renderLocale(locale: Language, node: React.ReactNode): string {
  return renderToStaticMarkup(<I18nProvider initialLocale={locale}>{node}</I18nProvider>);
}

describe('All-Pages UX/UI Redesign Architecture', () => {
  it('renders MochiNavbar with aria-current and compact Account Menu trigger without duplicate right buttons', () => {
    const html = renderLocale(
      'th',
      <MochiNavbar
        user={SAMPLE_USER}
        activeTab="home"
        onOpenAuth={() => {}}
        onOpenProfile={() => {}}
        onToggleSidebar={() => {}}
        onNavigateTab={() => {}}
      />
    );
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('เมนูบัญชี');
    expect(html).toContain('seashyne');
    expect(html).toContain('100');
    expect(html).toContain('BETA');
    expect(html).not.toContain('BATA');
    expect(html).not.toContain('มาร์เก็ตเพลส');
    expect(html).not.toContain('สร้างสรรค์');
    expect(html).not.toContain('Switch to light mode');
  });

  it('renders slim 7-item Portal Sidebar without duplicate profile card and collapses secondary links into More', () => {
    const portalHtml = renderLocale(
      'th',
      <Sidebar
        user={SAMPLE_USER}
        isOpen
        activeSection="home"
        onSelectSection={() => {}}
        onOpenProfile={() => {}}
        onLogout={() => {}}
      />
    );
    expect(portalHtml).toContain('mochi-sidebar-portal');
    expect(portalHtml).toContain('เพิ่มเติม');
    expect(portalHtml).not.toContain('#10002');
    expect(portalHtml).not.toContain('การแลกเปลี่ยน');

    const expandedMoreHtml = renderLocale(
      'th',
      <Sidebar
        user={SAMPLE_USER}
        isOpen
        activeSection="trade"
        onSelectSection={() => {}}
        onOpenProfile={() => {}}
        onLogout={() => {}}
      />
    );
    expect(expandedMoreHtml).toContain('การแลกเปลี่ยน');
    expect(expandedMoreHtml).toContain('aria-current="page"');

    const collapsedRailHtml = renderLocale(
      'th',
      <Sidebar
        user={SAMPLE_USER}
        isOpen={false}
        collapsible
        activeSection="friends"
        onSelectSection={() => {}}
        onOpenProfile={() => {}}
        onLogout={() => {}}
      />
    );
    expect(collapsedRailHtml).toContain('mochi-sidebar-portal-collapsed');
    expect(collapsedRailHtml).toContain('aria-current="page"');
  });

  it('renders HomeFriendsCarousel, focused Spotlight Hero, and distinct cover paths per world category', () => {
    const carouselHtml = renderLocale(
      'th',
      <HomeFriendsCarousel
        friends={[
          {
            id: 'f1',
            name: 'Kana_TH',
            presence: 'in_game',
            currentGameTitle: 'Cyber Drift 3D',
            currentGameId: 'game_arena_03',
            currentShard: 2,
            tier: 'gold',
            innerGradient: 'from-violet-600 to-indigo-600',
            addedAt: '2026-01-01T00:00:00Z'
          }
        ]}
        onFollowFriend={() => {}}
        onOpenFriends={() => {}}
      />
    );
    expect(carouselHtml).toContain('เพื่อนที่กำลังออนไลน์');
    expect(carouselHtml).toContain('Kana_TH');
    expect(carouselHtml).toContain('จอยเกม');

    const homeHtml = renderLocale(
      'th',
      <DashboardHome
        games={INITIAL_GAMES}
        onPlayGame={() => {}}
        onInspectGame={() => {}}
        onNavigateTab={() => {}}
      />
    );
    expect(homeHtml).toContain('เล่นเลย');
    expect(homeHtml).toContain('แนะนำสำหรับคุณ');

    expect(resolveGameThumbnail(INITIAL_GAMES[0])).toBeNull();
    expect(resolveGameThumbnail(INITIAL_GAMES[1])).toBeNull();
    expect(resolveGameThumbnail(INITIAL_GAMES[2])).toBeNull();
    expect(
      resolveGameThumbnail({ ...INITIAL_GAMES[0], thumbnailUrl: 'https://assets.tonnam.online/covers/real.jpg' })
    ).toBe('https://assets.tonnam.online/covers/real.jpg');
  });

  it('wires full-page /avatar route, unified CommerceTabsBar, and 5-locale copy under 300 lines', () => {
    expect(resolveNavPath('avatar')).toBe('/avatar');
    expect(getNavTabFromPathname('/avatar')).toBe('avatar');

    const avatarHtml = renderLocale('en', <AvatarPage />);
    expect(avatarHtml).toContain('data-testid="avatar-page"');
    expect(avatarHtml).toContain('Full-screen 3D avatar customizer');

    for (const { code } of SUPPORTED_LANGUAGES) {
      const bar = renderLocale(code, <CommerceTabsBar active="shop" onNavigateTab={() => {}} />);
      expect(bar).toContain('aria-current="page"');
    }

    const ownedFiles = [
      'src/components/NavbarAccountPopover.tsx',
      'src/components/MochiNavbar.tsx',
      'src/components/sidebarSections.ts',
      'src/components/Sidebar.tsx',
      'src/components/home/HomeFriendsCarousel.tsx',
      'src/components/home/GameCard3D.tsx',
      'src/components/DashboardHome.tsx',
      'src/components/avatar/AvatarWorkbench.tsx',
      'src/components/avatar/AvatarEditorModal.tsx',
      'src/pages/AvatarPage.tsx',
      'src/components/shop/CommerceTabsBar.tsx',
      'src/components/shop/ShopPage.tsx',
      'src/pages/ThemeStorePage.tsx',
      'src/pages/MochiPlusPage.tsx'
    ];
    for (const rel of ownedFiles) {
      const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split('\n').length;
      expect(lines, `${rel} exceeded 300 lines (${lines})`).toBeLessThanOrEqual(300);
    }
  });
});
