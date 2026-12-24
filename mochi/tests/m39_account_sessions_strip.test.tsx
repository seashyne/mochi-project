// M39: AccountSessionsStrip with a signed-in account and multiple devices (stores mocked for SSR).
import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const authState = {
  user: {
    id: 'u1', numericId: 10001, username: 'alice', email: 'a@x.dev',
    displayName: 'Alice', role: 'creator', avatarUrl: null
  },
  token: 'tok'
};
const sessionsState = {
  currentSessionId: 's1',
  revokeSession: async () => true,
  sessions: [
    { id: 's1', userId: 'u1', deviceLabel: 'Chrome on Windows', surface: 'player', ipHint: '10.80.136.*',
      createdAt: '', lastSeenAt: '', online: true, isCurrent: true },
    { id: 's2', userId: 'u1', deviceLabel: 'Mochi Studio on Linux', surface: 'studio', ipHint: '203.0.113.*',
      createdAt: '', lastSeenAt: '', online: false, isCurrent: false }
  ]
};

vi.mock('../src/store/useAuthStore', () => ({
  useAuthStore: (sel?: (s: typeof authState) => unknown) => (sel ? sel(authState) : authState)
}));
vi.mock('../src/store/useAccountSessionsStore', () => ({
  useAccountSessionsStore: (sel?: (s: typeof sessionsState) => unknown) => (sel ? sel(sessionsState) : sessionsState)
}));

import { I18nProvider } from '../src/i18n/context';
import { AccountSessionsStrip } from '../src/components/common/AccountSessionsStrip';

describe('M39 AccountSessionsStrip (signed in)', () => {
  it('lists every device on the account and offers sign-out only for other devices', () => {
    const html = renderToString(<I18nProvider initialLocale="en"><AccountSessionsStrip /></I18nProvider>);
    expect(html).toContain('data-testid="account-sessions-strip"');
    expect(html).toContain('Chrome on Windows');
    expect(html).toContain('Mochi Studio on Linux');
    expect(html).toContain('Sign out: Mochi Studio on Linux');
    expect(html).not.toContain('Sign out: Chrome on Windows');
    expect(html).toContain('This device');
  });

  it('uses studio-* tokens in the Studio tone', () => {
    const html = renderToString(<I18nProvider initialLocale="en"><AccountSessionsStrip compact tone="studio" /></I18nProvider>);
    expect(html).toContain('bg-studio-panel');
    expect(html).toContain('Signed-In Devices');
  });
});
