// Game discovery UI tests: cover thumbnails, semantic article cards, spotlight hero, and Thai/EN filters

import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { I18nProvider } from '../src/i18n/context';
import { Language } from '../src/i18n/types';
import { DashboardHome } from '../src/components/DashboardHome';
import { GameCatalog } from '../src/components/GameCatalog';
import { PlayerTotal } from '../src/components/games/PlayingNow';
import { GameProfileStats } from '../src/components/games/GameProfileStats';
import { GameCard3D } from '../src/components/home/GameCard3D';
import { INITIAL_GAMES } from './catalogFixtures';

function renderLocale(locale: Language, node: React.ReactNode): string {
  return renderToString(<I18nProvider initialLocale={locale}>{node}</I18nProvider>);
}

describe('Game Discovery & Selection UI', () => {
  it('renders semantic <article> card with 3D cover image and accessible button trigger', () => {
    const html = renderLocale(
      'en',
      <GameCard3D game={INITIAL_GAMES[0]} index={0} tag="PARKOUR // 3D" onPlay={() => {}} />
    );
    expect(html).toContain('<article class="mochi-game-card');
    expect(html).toContain('game-cover-empty');
    expect(html).not.toContain('/landing/thumb-');
    expect(html).toContain('mochi-game-card-trigger');
    expect(html).toContain('Neon Sky Obby');
    expect(html).toContain('Play Now');
  });

  it('renders DashboardHome spotlight card, cover thumbnails, and Thai genre filters', () => {
    const html = renderLocale(
      'th',
      <DashboardHome games={INITIAL_GAMES} onPlayGame={() => {}} onNavigateTab={() => {}} />
    );
    expect(html).toContain('เกมแนะนำวันนี้');
    expect(html).toContain('Cyber Drift 3D');
    expect(html).toContain('game-cover-empty');
    expect(html).not.toContain('/landing/thumb-');
    expect(html).toContain('ทั้งหมด');
    expect(html).toContain('ปาร์กูร์');
    expect(html).toContain('ไทคูน');
    expect(html).toContain('อารีนา');
    expect(html).toContain('aria-pressed="true"');
  });

  it('renders GameCatalog with localized filter pills, search, sort selector, and artwork cards', () => {
    const html = renderLocale(
      'th',
      <GameCatalog games={INITIAL_GAMES} onPlayGame={() => {}} />
    );
    expect(html).toContain('3 เวิลด์');
    expect(html).toContain('แนะนำ');
    expect(html).toContain('<article class="mochi-game-card');
    expect(html).toContain('game-cover-empty');
  });
});

describe('Published game profiles', () => {
  const game = { ...INITIAL_GAMES[0], playCount: 923432, maxPlayers: 32, creatorName: 'ValleyWorks' };

  it('keeps profile and play actions distinct and never substitutes visits for online players', () => {
    const html = renderLocale('en', <GameCard3D game={game} onInspect={() => {}} onPlay={() => {}} />);
    expect(html).toContain(`href="/games/${game.id}"`);
    expect(html).toContain(`aria-label="Details · ${game.title}"`);
    expect(html).toContain(`aria-label="Play Now · ${game.title}"`);
    expect(html).toContain('playing now');
    expect(html).toContain('—');
    expect(html).not.toContain('923');
    const stats = renderLocale('en', <GameProfileStats game={game} />);
    expect(stats).toContain('923,432');
    expect(stats).toContain('32');
    expect(renderLocale('en', <PlayerTotal count={0} />)).toContain('>0<');
    expect(renderLocale('th', <PlayerTotal count={18} />)).toContain('คนกำลังเล่น');
  });

  it('finds published games by creator name', () => {
    const html = renderLocale('en', <GameCatalog games={[game]} onPlayGame={() => {}} initialSearch="valleyworks" />);
    expect(html).toContain(game.title);
  });
});
