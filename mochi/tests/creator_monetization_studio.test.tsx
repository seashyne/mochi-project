// Tests for Studio Monetization & Creator Analytics UI, Lua snippet generation,
// duration formatting, and Player telemetry tracker throttling.

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { StudioAnalyticsPanel } from '../src/components/studio/StudioAnalyticsPanel';
import { buildLuaSnippet, StudioMonetizationProducts } from '../src/components/studio/StudioMonetizationProducts';
import { formatDuration } from '../src/components/studio/StudioAnalyticsChart';
import { createSessionTelemetryTracker } from '../src/api/telemetry';
import type { GameProduct } from '../src/api/platformM30';

describe('Studio Creator Monetization & Analytics Suite', () => {
  it('generates ready-to-paste MarketplaceService Luau snippets for GamePass and DevProduct', () => {
    const pass: GameProduct = {
      id: 'prod_vip1', gameId: 'g1', creatorId: 'u1', productType: 'gamepass',
      name: 'VIP Wings', description: 'Fly', priceCoins: 150, icon: 'crown',
      active: true, salesCount: 4, createdAt: '2026-12-21T00:00:00Z'
    };
    const dev: GameProduct = {
      ...pass, id: 'prod_coins1', productType: 'devproduct', name: '500 Gems', priceCoins: 50
    };

    const passLua = buildLuaSnippet(pass);
    expect(passLua).toContain('UserOwnsGamePassAsync');
    expect(passLua).toContain('PromptGamePassPurchase');
    expect(passLua).toContain('prod_vip1');

    const devLua = buildLuaSnippet(dev);
    expect(devLua).toContain('PromptProductPurchase');
    expect(devLua).toContain('prod_coins1');
  });

  it('formats playtime durations cleanly', () => {
    expect(formatDuration(0)).toBe('0s');
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(120)).toBe('2m');
    expect(formatDuration(125)).toBe('2m 5s');
  });

  it('renders StudioAnalyticsPanel with 85% share and all three tabs', () => {
    const html = renderToStaticMarkup(
      <StudioAnalyticsPanel gameId="g1" gameSlug="sky-obby" gameTitle="Sky Obby" token="tok" />
    );
    expect(html).toContain('Creator Analytics &amp; Monetization');
    expect(html).toContain('85%');
    expect(html).toContain('Analytics Overview');
    expect(html).toContain('GamePasses &amp; Products');
    expect(html).toContain('Sales &amp; Payouts');
  });

  it('renders Publish First prompt when no published game exists and product manager when present', () => {
    const emptyHtml = renderToStaticMarkup(
      <StudioMonetizationProducts games={[]} selectedGameId={null} token="tok" onOpenPublish={() => {}} />
    );
    expect(emptyHtml).toContain('Publish an Experience First');
    expect(emptyHtml).toContain('Open Publish Manager');

    const readyHtml = renderToStaticMarkup(
      <StudioMonetizationProducts
        games={[{ gameId: 'g1', slug: 'sky-obby', title: 'Sky Obby' }]}
        selectedGameId="g1"
        token="tok"
      />
    );
    expect(readyHtml).toContain('Sky Obby');
    expect(readyHtml).toContain('Create Pass / Product');
    expect(readyHtml).toContain('85% creator share');
  });

  it('throttles FPS telemetry during warmup and reports session_end on flush', () => {
    const fetchSpy = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchSpy);
    const nowSpy = vi.spyOn(Date, 'now');
    nowSpy.mockReturnValue(1_000_000);

    const tracker = createSessionTelemetryTracker('g1', 'u2');
    // During warmup (< 8s) nothing is sent
    tracker.recordFps(60);
    expect(fetchSpy).not.toHaveBeenCalled();

    // After 10s, one FPS sample is emitted
    nowSpy.mockReturnValue(1_010_000);
    tracker.recordFps(58);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Flush session_end sends duration once (idempotent)
    nowSpy.mockReturnValue(1_040_000);
    tracker.flushSessionEnd();
    tracker.flushSessionEnd();
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const lastBody = JSON.parse(String(fetchSpy.mock.calls[1][1].body));
    expect(lastBody).toMatchObject({ gameId: 'g1', kind: 'session_end', payload: { seconds: 40 } });

    nowSpy.mockRestore();
    vi.unstubAllGlobals();
  });
});
