// Tests for redesigned LanguageSwitcher, tabbed AvatarWorkbench, Starter Presets,
// and post-signup AvatarWelcomeModal onboarding flow.

import { describe, expect, it } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nProvider } from '../src/i18n/context';
import { SUPPORTED_LANGUAGES } from '../src/i18n/types';
import { LanguageSwitcher } from '../src/components/LanguageSwitcher';
import { AvatarStarterPresets } from '../src/components/avatar/AvatarStarterPresets';
import { AVATAR_STARTER_PRESETS } from '../src/components/avatar/avatarStarterPresets';
import { AvatarWorkbench } from '../src/components/avatar/AvatarWorkbench';
import { AvatarWelcomeModal } from '../src/components/avatar/AvatarWelcomeModal';
import { markAvatarOnboardingDone, shouldPromptAvatarSetup } from '../src/components/avatar/avatarOnboarding';
import { NavbarAccountPopover } from '../src/components/NavbarAccountPopover';
import type { UserProfile } from '../src/api/types';

const SAMPLE_USER: UserProfile = {
  id: 'usr_1',
  username: 'seashyne',
  displayName: 'seashyne',
  numericId: 10002,
  email: 'player@tonnam.online',
  coins: 0,
  role: 'player',
  createdAt: '2026-11-01T00:00:00.000Z'
};

describe('Language & Avatar Post-Login UX Redesign', () => {
  it('renders LanguageSwitcher with semantic tokens and native active label', () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLocale="th">
        <LanguageSwitcher />
      </I18nProvider>
    );
    expect(html).toContain('>ไทย<');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).not.toContain('text-slate-');
    expect(html).not.toContain('text-indigo-');
  });

  it('renders NavbarAccountPopover with readable native language selector and Avatar shortcut', () => {
    const html = renderToStaticMarkup(
      <I18nProvider initialLocale="th">
        <NavbarAccountPopover
          id="acct-menu"
          user={SAMPLE_USER}
          isOpen
          triggerRef={{ current: null }}
          onClose={() => {}}
          onOpenProfile={() => {}}
          onNavigateTab={() => {}}
        />
      </I18nProvider>
    );
    expect(html).toContain('>ไทย<');
    expect(html).toContain('อวาตาร์');
    expect(html).toContain('aria-expanded="false"');
  });

  it('renders AvatarStarterPresets and accessible tabbed AvatarWorkbench', () => {
    const presetHtml = renderToStaticMarkup(
      <I18nProvider initialLocale="en">
        <AvatarStarterPresets colors={AVATAR_STARTER_PRESETS[0].colors} onSelect={() => {}} />
      </I18nProvider>
    );
    expect(presetHtml).toContain('data-testid="avatar-preset-cobalt"');
    expect(presetHtml).toContain('aria-pressed="true"');
    expect(presetHtml).toContain('Cobalt Striker');

    const wbHtml = renderToStaticMarkup(
      <I18nProvider initialLocale="en">
        <AvatarWorkbench active />
      </I18nProvider>
    );
    expect(wbHtml).toContain('role="tablist"');
    expect(wbHtml).toContain('role="tab"');
    expect(wbHtml).toContain('role="tabpanel"');
    expect(wbHtml).toContain('data-testid="avatar-starter-presets"');
    expect(wbHtml).toContain('data-testid="avatar-color-controls"');
    expect(wbHtml).not.toContain('border-dashed');
  });

  it('renders AvatarWelcomeModal cleanly across all 5 locales and gates trigger to signup', () => {
    for (const { code } of SUPPORTED_LANGUAGES) {
      const html = renderToStaticMarkup(
        <I18nProvider initialLocale={code}>
          <AvatarWelcomeModal
            isOpen
            userId="usr_new"
            onClose={() => {}}
            onOpenFullStudio={() => {}}
          />
        </I18nProvider>
      );
      expect(html).toContain('data-testid="avatar-welcome-modal"');
      expect(html).toContain('role="dialog"');
      expect(html).toContain('data-testid="avatar-preset-classic"');
    }

    const prevWindow = globalThis.window;
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => { store.set(k, v); }
        }
      }
    });
    try {
      expect(shouldPromptAvatarSetup(null, 'signup')).toBe(false);
      expect(shouldPromptAvatarSetup('usr_1', 'signin')).toBe(false);
      expect(shouldPromptAvatarSetup('usr_1', 'qr')).toBe(false);
      expect(shouldPromptAvatarSetup('usr_1', 'verify_otp')).toBe(false);
      expect(shouldPromptAvatarSetup('usr_1', 'signup')).toBe(true);
      markAvatarOnboardingDone('usr_1');
      expect(shouldPromptAvatarSetup('usr_1', 'signup')).toBe(false);
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWindow });
      }
    }
  });
});
