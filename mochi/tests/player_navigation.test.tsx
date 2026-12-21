import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nProvider } from '../src/i18n/context';
import { PortalSearch } from '../src/components/PortalSearch';
import { GameCatalog } from '../src/components/GameCatalog';
import { DashboardHome } from '../src/components/DashboardHome';
import { GameCoverEmpty } from '../src/components/home/GameCoverEmpty';
import { InGamePartyInvitePopover } from '../src/components/player/InGamePartyInvitePopover';
import { INITIAL_GAMES } from './catalogFixtures';

const noop = () => {};
const render = (node: React.ReactNode) => renderToStaticMarkup(<I18nProvider initialLocale="th">{node}</I18nProvider>);

describe('Player navigation and discovery', () => {
  it('leaves a single live search box on the catalog route', () => {
    const html = render(<>
      <PortalSearch tab="catalog" />
      <GameCatalog initialSearch="sky" games={INITIAL_GAMES} onPlayGame={noop} />
    </>);
    expect(html.match(/type="search"/g)).toHaveLength(1);
    expect(html).toContain('id="catalog-filter"');
    expect(html).toContain('aria-keyshortcuts="/"');
    expect(html).toContain('Neon Sky Obby');
    expect(html).not.toContain('Starforge Tycoon');
  });

  it('distinguishes an empty catalog from a search with no matches', () => {
    const home = render(<DashboardHome games={[]} onPlayGame={noop} onNavigateTab={noop} />);
    expect(home).toContain('/landing/explorer-wave.webp');
    expect(home).toContain('ยังไม่มีเกมให้เล่นในขณะนี้');
    expect(home).not.toContain('class="portal-pager"');
    expect(home).not.toContain('href="/games/');
    const search = render(<GameCatalog games={INITIAL_GAMES} initialSearch="no-such-title" onPlayGame={noop} />);
    expect(search).toContain('ไม่พบโลก 3 มิติที่ตรงกับการค้นหา');
  });

  it('renders the same local SVG for missing covers without treating the title as markup', () => {
    const cover = () => render(<GameCoverEmpty title="<script>" />);
    expect(cover()).toContain('<svg');
    expect(cover()).toContain('ยังไม่มีภาพปก');
    expect(cover()).toBe(render(<GameCoverEmpty />));
    expect(cover()).toBe(cover());
    expect(cover()).not.toContain('<script>');
    expect(cover()).not.toContain('<img');
  });

  it('translates the invite panel and preserves unknown and zero populations', () => {
    const invite = (count?: number) => render(
      <InGamePartyInvitePopover inviteUrl="https://example.test/play" open shard={4} playerCount={count} onClose={noop} />
    );
    expect(invite()).toContain('ชวนเพื่อนเข้าห้องนี้');
    expect(invite()).toContain('ห้อง #4 · — คนกำลังเล่น');
    expect(invite(0)).toContain('ห้อง #4 · 0 คนกำลังเล่น');
  });
});
