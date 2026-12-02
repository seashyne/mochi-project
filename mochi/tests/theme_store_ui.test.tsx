// Theme System, Theme Store, and Game-Client Lobby UI tests

import { describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nProvider } from '../src/i18n/context';
import { Language } from '../src/i18n/types';
import { THEME_PRESETS, FREE_THEME_IDS, getThemePreset } from '../src/theme/themeCatalog';
import { useThemeStore } from '../src/store/useThemeStore';
import { ThemeStorePage } from '../src/pages/ThemeStorePage';
import { ThemePreviewBanner } from '../src/components/theme/ThemePreviewBanner';
import { ThemeBuyModal } from '../src/components/theme/ThemeBuyModal';
import { DashboardHome } from '../src/components/DashboardHome';
import { deduplicateGames } from '../src/components/home/gameThumbHelpers';
import { INITIAL_GAMES } from '../src/api/catalogDefaults';

function renderLocale(locale: Language, node: React.ReactNode): string {
  return renderToStaticMarkup(<I18nProvider initialLocale={locale}>{node}</I18nProvider>);
}

describe('Mochi Theme System & Theme Store', () => {
  beforeEach(() => {
    useThemeStore.setState({
      theme: 'dark',
      activePresetId: 'theme_obsidian_dark',
      previewPresetId: null,
      ownedPresetIds: [...FREE_THEME_IDS]
    });
  });

  it('defines 8 unique themes with free starters and valid color palettes', () => {
    expect(THEME_PRESETS.length).toBe(8);
    expect(new Set(THEME_PRESETS.map((p) => p.id)).size).toBe(8);
    expect(FREE_THEME_IDS).toContain('theme_obsidian_dark');
    expect(FREE_THEME_IDS).toContain('theme_quartz_light');
    for (const preset of THEME_PRESETS) {
      expect(preset.palette.bg).toMatch(/^#/);
      expect(preset.palette.accent).toMatch(/^#/);
    }
  });

  it('supports live preview, stopPreview rollback, preset selection, and ownership sync', () => {
    const store = useThemeStore.getState();
    store.startPreview('theme_nordic_frost');
    expect(useThemeStore.getState().previewPresetId).toBe('theme_nordic_frost');
    expect(useThemeStore.getState().theme).toBe('light');
    expect(useThemeStore.getState().activePresetId).toBe('theme_obsidian_dark');

    useThemeStore.getState().stopPreview();
    expect(useThemeStore.getState().previewPresetId).toBeNull();
    expect(useThemeStore.getState().theme).toBe('dark');

    useThemeStore.getState().syncOwnedThemes(['theme_sakura_mochi', 'hat_cyber_beanie']);
    expect(useThemeStore.getState().ownedPresetIds).toContain('theme_sakura_mochi');
    expect(useThemeStore.getState().ownedPresetIds).not.toContain('hat_cyber_beanie' as never);

    useThemeStore.getState().selectPreset('theme_sakura_mochi');
    expect(useThemeStore.getState().activePresetId).toBe('theme_sakura_mochi');
    expect(useThemeStore.getState().theme).toBe('dark');

    // Logging out or switching to an account without the paid theme resets to default dark/light preset
    useThemeStore.getState().syncOwnedThemes([]);
    expect(useThemeStore.getState().activePresetId).toBe('theme_obsidian_dark');
    expect(useThemeStore.getState().ownedPresetIds).toEqual([...FREE_THEME_IDS]);
  });

  it('renders ThemeStorePage with live miniature previews, swatches, and Thai/EN copy', () => {
    const thHtml = renderLocale('th', <ThemeStorePage />);
    expect(thHtml).toContain('ร้านค้าธีม');
    expect(thHtml).toContain('Obsidian Dark');
    expect(thHtml).toContain('Sakura Mochi');
    expect(thHtml).toContain('Cyber Neon');
    expect(thHtml).toContain('Royal Gold');
    expect(thHtml).toContain('ทดลองใช้');
    expect(thHtml).toContain('ซื้อธีม');
    expect(thHtml).toContain('mochi-theme-swatch');

    const enHtml = renderLocale('en', <ThemeStorePage />);
    expect(enHtml).toContain('Theme Store');
    expect(enHtml).toContain('Preview');
    expect(enHtml).toContain('Buy Theme');
  });

  it('renders ThemePreviewBanner only while previewing and ThemeBuyModal with balance math', () => {
    expect(renderLocale('th', <ThemePreviewBanner />)).toBe('');

    useThemeStore.getState().startPreview('theme_cyber_neon');
    expect(useThemeStore.getState().previewPresetId).toBe('theme_cyber_neon');
    const bannerHtml = renderLocale(
      'th',
      <ThemePreviewBanner previewPresetId="theme_cyber_neon" onOpenThemeStore={() => {}} />
    );
    expect(bannerHtml).toContain('Cyber Neon');
    expect(bannerHtml).toContain('ปิดตัวอย่าง');

    const modalHtml = renderLocale(
      'th',
      <ThemeBuyModal
        preset={getThemePreset('theme_royal_gold')}
        price={95}
        balance={60}
        isPurchasing={false}
        error={null}
        onClose={() => {}}
        onConfirm={() => {}}
      />
    );
    expect(modalHtml).toContain('<dialog');
    expect(modalHtml).toContain('Royal Gold');
    expect(modalHtml).toContain('Mochi Coins ไม่เพียงพอ');
  });

  it('deduplicates repeated games and removes technical badges and website footer after login', () => {
    const duplicateList = [
      ...INITIAL_GAMES,
      { ...INITIAL_GAMES[0], id: 'dup_obby_low', title: 'My Cyber Obby', playCount: 1 },
      { ...INITIAL_GAMES[0], id: 'dup_obby_high', title: 'My Cyber Obby', playCount: 12 }
    ];
    const deduped = deduplicateGames(duplicateList);
    expect(deduped.filter((g) => g.title === 'My Cyber Obby').length).toBe(1);
    expect(deduped.find((g) => g.title === 'My Cyber Obby')?.id).toBe('dup_obby_high');

    const html = renderLocale(
      'th',
      <DashboardHome games={duplicateList} onPlayGame={() => {}} onNavigateTab={() => {}} />
    );
    expect(html).not.toContain('WEB 3D MULTIPLAYER PLATFORM');
    expect(html).not.toContain('MOCHI // DISCOVER');
    expect(html).not.toContain('// 3D');
    expect(html).not.toContain('v1.0.0');
    expect(html).not.toContain('No friends online yet');
    expect(html).toContain('Cyber Drift 3D');
    expect(html).toContain('เพื่อนที่กำลังออนไลน์');
    expect(html).toContain('แนะนำสำหรับคุณ');

    const root = path.resolve(__dirname, '..');
    const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
    expect(appSrc).toContain('{!isAppShell && <Footer');
    const buyModalSrc = fs.readFileSync(path.join(root, 'src/components/theme/ThemeBuyModal.tsx'), 'utf8');
    expect(buyModalSrc).toContain('attachDialogLightDismiss');
    const settingsSrc = fs.readFileSync(path.join(root, 'src/components/settings/SettingsAppearanceSection.tsx'), 'utf8');
    expect(settingsSrc).not.toMatch(/var\(--[a-z-]+\)\/[0-9]/);
  });
});
