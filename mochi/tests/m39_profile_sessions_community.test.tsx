// M39: profile photo avatar, multi-device account sessions strip, community groups UI.
import React from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { I18nProvider } from '../src/i18n/context';
import { UserAvatar } from '../src/components/common/UserAvatar';
import { AccountSessionsStrip } from '../src/components/common/AccountSessionsStrip';
import { StudioHub } from '../src/components/studio/StudioHub';
import { StudioHubAccountSection } from '../src/components/studio/StudioHubAccountSection';
import { StudioHubWorkspaceSwitcher } from '../src/components/studio/StudioHubWorkspaceSwitcher';
import { useAuthStore } from '../src/store/useAuthStore';
import { useAccountSessionsStore } from '../src/store/useAccountSessionsStore';
import { detectClientDeviceLabel } from '../src/api/profileSessions';
import { en } from '../src/i18n/locales/en';
import { th } from '../src/i18n/locales/th';
import { ja } from '../src/i18n/locales/ja';
import { zh } from '../src/i18n/locales/zh';
import { id } from '../src/i18n/locales/id';

const fakeUser = {
  id: 'u1', numericId: 10001, username: 'alice', email: 'a@x.dev',
  displayName: 'Alice', role: 'creator', avatarUrl: 'https://assets.tonnam.online/avatars/u1/a.webp'
};

afterEach(() => {
  useAuthStore.setState({ user: null, token: null });
  useAccountSessionsStore.getState().clear();
});

describe('M39 profile photos, account sessions and community', () => {
  it('UserAvatar shows uploaded photo, or falls back to the 3D avatar snapshot', () => {
    const photo = renderToString(<UserAvatar name="Alice" avatarUrl={fakeUser.avatarUrl} online />);
    expect(photo).toContain(fakeUser.avatarUrl);
    expect(photo).toContain('alt="Alice"');
    expect(photo).toContain('bg-emerald-500');

    const fallback = renderToString(<UserAvatar name="Bob" />);
    expect(fallback).toContain('data:image/svg+xml');
    expect(fallback).toContain('alt="Bob"');
  });

  it('AccountSessionsStrip renders nothing for signed-out visitors (SSR initial state)', () => {
    const html = renderToString(<I18nProvider initialLocale="en"><AccountSessionsStrip /></I18nProvider>);
    expect(html).toBe('');
  });

  it('StudioHub sidebar exposes Workspace Switcher, Community Groups, and Account & Settings', () => {
    const html = renderToString(<I18nProvider initialLocale="en"><StudioHub /></I18nProvider>);
    expect(html).toContain('data-testid="studio-workspace-switcher-btn"');
    expect(html).toContain('data-testid="hub-nav-community"');
    expect(html).toContain('data-testid="hub-nav-account"');
    expect(html).toContain('Community Groups');
    expect(html).toContain('Account &amp; Settings');
  });

  it('StudioHubAccountSection renders appearance settings, signup, and switch account actions', () => {
    const html = renderToString(
      <I18nProvider initialLocale="en">
        <StudioHubAccountSection
          theme="dark"
          presetName="Obsidian Dark"
          onToggleTheme={() => {}}
          onOpenAuthMode={() => {}}
          onSignOut={() => {}}
          onBackToPortal={() => {}}
        />
      </I18nProvider>
    );
    expect(html).toContain('data-testid="studio-hub-account-section"');
    expect(html).toContain('data-testid="studio-account-signup-btn"');
    expect(html).toContain('data-testid="studio-account-switch-btn"');
  });

  it('StudioHubWorkspaceSwitcher shows active community group context when selected', () => {
    const html = renderToString(
      <I18nProvider initialLocale="en">
        <StudioHubWorkspaceSwitcher
          username="seashyne"
          displayName="Seashyne"
          groups={[{ id: 'g1', name: 'Mochi Builders', description: '', members: 5, joined: true }]}
          activeGroupId="g1"
          onSelectGroup={() => {}}
          onOpenCommunity={() => {}}
          onOpenAccount={() => {}}
        />
      </I18nProvider>
    );
    expect(html).toContain('Mochi Builders');
    expect(html).toContain('5 members');
  });

  it('device label detection returns a readable non-empty label', () => {
    expect(detectClientDeviceLabel().length).toBeGreaterThan(0);
  });

  it('new M39 copy exists in all five locales', () => {
    for (const dict of [en, th, ja, zh, id]) {
      expect(dict.pages.activeDevicesTitle).toBeTruthy();
      expect(dict.pages.profilePhotoUploadBtn).toBeTruthy();
      expect(dict.pages.groupCreateProjectBtn).toBeTruthy();
      expect(dict.team.communityNavLabel).toBeTruthy();
      expect(dict.team.activeDevicesHeader).toBeTruthy();
    }
  });
});
