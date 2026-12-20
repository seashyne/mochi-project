// Creator pack publishing: honest sign-in gate, five-language copy, and real
// API endpoints (no sample rows in the UI).

import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../src/i18n/context';
import { EmotePackPublisher } from '../src/components/studio/EmotePackPublisher';
import { emotePacksApi } from '../src/api/emotePacks';
import { defaultApiClient } from '../src/api/client';
import { useAuthStore } from '../src/store/useAuthStore';

type Locale = 'en' | 'th' | 'ja' | 'zh' | 'id';
const SIGN_IN: Record<Locale, string> = {
  en: 'Sign in to publish a pack',
  th: 'เข้าสู่ระบบเพื่อเผยแพร่ชุด',
  ja: 'ログインしてパックを公開',
  zh: '登录后发布动作包',
  id: 'Masuk untuk menerbitkan pak'
};

afterEach(() => {
  vi.restoreAllMocks();
  useAuthStore.setState({ token: null });
});

describe('EmotePackPublisher', () => {
  it('asks creators to sign in instead of inventing emotes', () => {
    useAuthStore.setState({ token: null });
    const html = renderToString(<I18nProvider initialLocale="en"><EmotePackPublisher /></I18nProvider>);
    expect(html).toContain('data-testid="pack-signin"');
    expect(html).toContain(SIGN_IN.en);
    expect(html).not.toContain('pack-emote-');
  });

  it('localizes the gate in all five languages', () => {
    useAuthStore.setState({ token: null });
    for (const locale of Object.keys(SIGN_IN) as Locale[]) {
      const html = renderToString(
        <I18nProvider initialLocale={locale}><EmotePackPublisher /></I18nProvider>
      );
      expect(html, `${locale} pack copy`).toContain(SIGN_IN[locale]);
    }
  });
});

describe('emote packs client', () => {
  it('uses the real registry endpoints for creator emotes and pack publishing', async () => {
    const get = vi.spyOn(defaultApiClient, 'get').mockResolvedValue({
      success: true, emotes: [{ id: 'emote_wave_test', name: 'Wave' }]
    } as never);
    const post = vi.spyOn(defaultApiClient, 'post').mockResolvedValue({
      success: true, pack: { id: 'pack_test', emoteIds: ['emote_wave_test'] }
    } as never);

    expect(await emotePacksApi.myEmotes()).toEqual([{ id: 'emote_wave_test', name: 'Wave' }]);
    expect(get).toHaveBeenCalledWith('/api/v1/avatars/emote-packs/available-emotes');

    const input = { name: 'Starter', description: '', emoteIds: ['emote_wave_test'], price: 10 };
    const pack = await emotePacksApi.publish(input);
    expect(pack.id).toBe('pack_test');
    expect(post).toHaveBeenCalledWith('/api/v1/avatars/emote-packs', input);
  });
});
