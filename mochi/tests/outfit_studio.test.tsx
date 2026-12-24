// Outfit Studio: route wiring, numbered template guide and copy compliance.

import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';

import { OutfitDraftPanel } from '../src/components/avatar/OutfitDraftPanel';
import { I18nProvider } from '../src/i18n/context';
import { bundledCatalog } from '../src/i18n/registry';
import { OUTFIT_STUDIO_PATH, isOutfitStudioPathname } from '../src/routes/outfitRouting';
import { getNavTabFromPathname } from '../src/routes/studioRouting';
import { CLOTHING_SLOTS, CLOTHING_TEMPLATE_SIZE, buildClothingLayout } from '../src/engine/avatar/clothingTemplate';

const ROOT = path.resolve(__dirname, '..');
const OUTFIT_FILES = [
  'src/pages/OutfitStudioPage.tsx',
  'src/pages/AvatarPage.tsx',
  'src/components/avatar/OutfitDraftPanel.tsx',
  'src/api/clothing.ts',
  'src/routes/outfitRouting.ts',
  'src/engine/avatar/clothingTemplate.ts',
  'src/engine/avatar/clothingRenderer.ts',
  'src/engine/avatar/clothingGuide.ts',
  'src/i18n/clothingTypes.ts',
  'src/i18n/locales/enClothing.ts',
  'src/i18n/locales/thClothing.ts',
  'src/i18n/locales/jaClothing.ts',
  'src/i18n/locales/zhClothing.ts',
  'src/i18n/locales/idClothing.ts'
];
const EMOJI_REGEX = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F02F}\u{1F0A0}-\u{1F0FF}]/u;

function render(element: React.ReactElement): string {
  return renderToString(<I18nProvider initialLocale="th">{element}</I18nProvider>);
}

describe('outfit studio routing', () => {
  it('is a refresh-safe sub-view of the avatar tab', () => {
    expect(isOutfitStudioPathname(OUTFIT_STUDIO_PATH)).toBe(true);
    expect(isOutfitStudioPathname('/avatar/outfits/')).toBe(true);
    expect(isOutfitStudioPathname('/avatar')).toBe(false);
    expect(getNavTabFromPathname(OUTFIT_STUDIO_PATH)).toBe('avatar');
    expect(getNavTabFromPathname('/avatar')).toBe('avatar');
  });
});

describe('outfit template guide', () => {
  it.each(CLOTHING_SLOTS.map((slot) => [slot]))('numbers every %s region with a translated legend entry', (slot) => {
    const copy = bundledCatalog('th').clothing;
    const html = render(
      <OutfitDraftPanel slot={slot} artwork={null} error={null} copy={copy} onFile={() => undefined} onDownloadTemplate={() => undefined} />
    );
    expect(html).toContain(`width="${CLOTHING_TEMPLATE_SIZE}"`);
    const regions = buildClothingLayout(slot);
    regions.forEach((region, index) => {
      expect(html).toContain(`${index + 1}</span>`);
      expect(html).toContain(copy[`part${region.part[0].toUpperCase()}${region.part.slice(1)}` as keyof typeof copy]);
    });
    expect(html).toContain(copy.sideFront);
    expect(html).toContain(copy.downloadTemplate);
  });

  it('shows the template size next to the download button', () => {
    const copy = bundledCatalog('en').clothing;
    const html = render(
      <OutfitDraftPanel slot="shirt" artwork={null} error={copy.errorNotSquare} copy={copy} onFile={() => undefined} onDownloadTemplate={() => undefined} />
    );
    expect(html).toContain(`${CLOTHING_TEMPLATE_SIZE} x ${CLOTHING_TEMPLATE_SIZE} PNG`);
    expect(html).toContain(copy.errorNotSquare);
  });
});

describe('outfit studio compliance', () => {
  it('ships no emoji and no raw palette classes in the outfit files', () => {
    for (const relative of OUTFIT_FILES) {
      const source = fs.readFileSync(path.join(ROOT, relative), 'utf8');
      expect(EMOJI_REGEX.test(source), `${relative} contains an emoji`).toBe(false);
      expect(/\b(?:bg|text|border)-\[#[0-9a-fA-F]{3,8}\]/.test(source), `${relative} contains a raw hex class`).toBe(false);
    }
  });
});
