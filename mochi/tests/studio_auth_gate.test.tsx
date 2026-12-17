// Studio sign-in gate: the standalone Studio app follows the Player portal
// agreement — an unauthenticated visitor sees the gate and must sign in with
// the shared account session before the hub or editor mounts.

import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '../src/i18n/context';
import { StudioAuthGate } from '../src/components/studio/StudioAuthGate';
import { en } from '../src/i18n/locales/en';
import { th } from '../src/i18n/locales/th';
import { ja } from '../src/i18n/locales/ja';
import { zh } from '../src/i18n/locales/zh';
import { id } from '../src/i18n/locales/id';

const renderGate = (): string =>
  renderToString(
    <I18nProvider initialLocale="en">
      <StudioAuthGate onOpenSignIn={vi.fn()} onOpenSignUp={vi.fn()} />
    </I18nProvider>
  );

describe('StudioAuthGate', () => {
  it('renders the gate with sign-in and sign-up actions', () => {
    const html = renderGate();
    expect(html).toContain('data-testid="studio-auth-gate"');
    expect(html).toContain('data-testid="studio-auth-signin-btn"');
    expect(html).toContain('data-testid="studio-auth-signup-btn"');
    expect(html).toContain('Sign in to use Mochi Studio');
    expect(html).toContain('Same login as the Mochi web portal');
  });

  it('does not render the workbench hub', () => {
    expect(renderGate()).not.toContain('data-testid="studio-hub-landing"');
  });

  it('exists in all five locales', () => {
    for (const dict of [en, th, ja, zh, id]) {
      expect(dict.studio.authGateTitle).toBeTruthy();
      expect(dict.studio.authGateSubtitle).toBeTruthy();
      expect(dict.studio.authGateSignIn).toBeTruthy();
      expect(dict.studio.authGateSignUp).toBeTruthy();
      expect(dict.studio.authGateNote).toBeTruthy();
    }
  });
});
