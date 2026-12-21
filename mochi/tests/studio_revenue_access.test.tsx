import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { StudioRevenueChart } from '../src/components/studio/StudioAnalyticsChart';

it('exposes daily gross and net revenue without requiring a mouse', () => {
  const series = [
    { date: '2026-12-01', grossCoins: 0, creatorPayout: 0, salesCount: 0 },
    { date: '2026-12-02', grossCoins: 10, creatorPayout: 7, salesCount: 1 }
  ];
  const html = renderToStaticMarkup(<StudioRevenueChart series={series} sharePercent={70} />);
  expect(html.match(/<button/g)).toHaveLength(2);
  expect(html).toContain('aria-label="2026-12-01 · 0 MC / 0 MC"');
  expect(html).toContain('aria-label="2026-12-02 · 10 MC / 7 MC"');
  expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
});
