// M37 Unified UX/UI Theme System tests: System OS preference, Studio Preset RGB bridging,
// Cross-app HTML FOUC / CSS entrypoints, Contrast, and Settings/Studio UI parity.

import { describe, expect, it, beforeEach } from 'vitest';
import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nProvider } from '../src/i18n/context';
import { SUPPORTED_LANGUAGES, type Language } from '../src/i18n/types';
import { FREE_THEME_IDS, THEME_PRESETS } from '../src/theme/themeCatalog';
import { THEME_BOOT_PLACEHOLDER, buildThemeBootScript } from '../src/theme/themeBoot';
import { useThemeStore, getSystemColorScheme } from '../src/store/useThemeStore';
import { SettingsAppearanceSection } from '../src/components/settings/SettingsAppearanceSection';
import { StudioSettingsMenu } from '../src/components/studio/shell/StudioSettingsMenu';
import { StudioHub } from '../src/components/studio/StudioHub';

const ROOT = path.resolve(__dirname, '..');

function renderLocale(locale: Language, node: React.ReactNode): string {
  return renderToStaticMarkup(<I18nProvider initialLocale={locale}>{node}</I18nProvider>);
}

describe('M37 Unified UX/UI Theme Architecture', () => {
  beforeEach(() => {
    useThemeStore.setState({
      theme: 'dark',
      preference: 'dark',
      activePresetId: 'theme_obsidian_dark',
      previewPresetId: null,
      ownedPresetIds: [...FREE_THEME_IDS]
    });
  });

  it('supports tri-state preference (system | dark | light) while keeping theme scheme in sync', () => {
    expect(getSystemColorScheme()).toMatch(/^(dark|light)$/);

    useThemeStore.getState().setThemePreference('light');
    expect(useThemeStore.getState().preference).toBe('light');
    expect(useThemeStore.getState().theme).toBe('light');
    expect(useThemeStore.getState().activePresetId).toBe('theme_quartz_light');

    useThemeStore.getState().setThemePreference('system');
    expect(useThemeStore.getState().preference).toBe('system');
    expect(useThemeStore.getState().theme).toBe(getSystemColorScheme());

    useThemeStore.getState().selectPreset('theme_sakura_mochi');
    expect(useThemeStore.getState().activePresetId).toBe('theme_sakura_mochi');
    expect(useThemeStore.getState().theme).toBe('dark');
  });

  it('bridges all 6 custom theme packs onto --studio-*-rgb tokens with accessibility fallbacks', () => {
    const studioPresets = fs.readFileSync(path.join(ROOT, 'src/styles/studio-presets.css'), 'utf8');
    const themePresets = fs.readFileSync(path.join(ROOT, 'src/styles/theme-presets.css'), 'utf8');
    const customPresets = THEME_PRESETS.filter((p) => p.price > 0);
    expect(customPresets).toHaveLength(6);

    for (const preset of customPresets) {
      expect(themePresets).toContain(`[data-mochi-theme='${preset.id}']`);
      expect(studioPresets).toContain(`[data-mochi-theme='${preset.id}']`);
    }
    expect(studioPresets).toContain('--studio-bg-rgb');
    expect(studioPresets).toContain('--studio-accent-rgb');
    expect(studioPresets).toContain('--studio-on-accent-rgb: 24 18 5');
    expect(studioPresets).toContain('@media (prefers-contrast: more)');
    expect(studioPresets).toContain('@media (forced-colors: active)');

    expect(themePresets).toContain("meta[name='color-scheme'][content='dark']");
    expect(themePresets).toContain("meta[name='color-scheme'][content='light']");
  });

  it('wires theme-presets.css, studio-presets.css, and FOUC prevention into both Player and Studio apps', () => {
    const playerHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const studioHtml = fs.readFileSync(path.join(ROOT, 'apps/studio/index.html'), 'utf8');
    const playerMain = fs.readFileSync(path.join(ROOT, 'src/apps/player/main.tsx'), 'utf8');
    const studioMain = fs.readFileSync(path.join(ROOT, 'apps/studio/main.tsx'), 'utf8');

    for (const html of [playerHtml, studioHtml]) {
      expect(html).toContain('<meta name="color-scheme" content="light dark" />');
      expect(html).toContain(THEME_BOOT_PLACEHOLDER);
    }
    // The boot script is generated from themeCatalog so a new light pack never
    // needs an HTML edit; the placeholder is replaced by the Vite themeBoot plugin.
    const boot = buildThemeBootScript();
    expect(boot).toContain('mochi_theme_preset_v1');
    expect(boot).toContain('prefers-color-scheme: light');
    for (const preset of THEME_PRESETS.filter((p) => p.scheme === 'light')) {
      expect(boot).toContain(`${preset.id}: 1`);
    }
    expect(playerMain).toContain('theme-presets.css');
    expect(studioMain).toContain('theme-presets.css');
    expect(studioMain).toContain('studio-presets.css');
  });

  it('renders Dark/Light/System controls in SettingsAppearanceSection across all 5 locales', () => {
    for (const { code } of SUPPORTED_LANGUAGES) {
      const html = renderLocale(code, <SettingsAppearanceSection mode="preferences" />);
      expect(html).toContain('aria-pressed=');
    }
    const thHtml = renderLocale('th', <SettingsAppearanceSection mode="preferences" />);
    expect(thHtml).toContain('ตามระบบ');
    const enHtml = renderLocale('en', <SettingsAppearanceSection mode="preferences" />);
    expect(enHtml).toContain('System');
  });

  it('exposes tri-state mode and owned Theme Pack swatches in StudioSettingsMenu and StudioHub using studio tokens', () => {
    useThemeStore.getState().syncOwnedThemes(['theme_cyber_neon']);
    expect(useThemeStore.getState().ownedPresetIds).toContain('theme_cyber_neon');
    const menuHtml = renderLocale(
      'en',
      <StudioSettingsMenu
        onClose={() => {}}
        panels={{ toolbox: true, explorer: true, properties: true, output: true }}
        onTogglePanel={() => {}}
        onResetPanels={() => {}}
        ownedPresetIds={[...FREE_THEME_IDS, 'theme_cyber_neon']}
      />
    );
    expect(menuHtml).toContain('Theme Pack');
    expect(menuHtml).toContain('Obsidian Dark');
    expect(menuHtml).toContain('Quartz Light');
    expect(menuHtml).toContain('Cyber Neon');
    expect(menuHtml).toContain('System');
    expect(menuHtml).toContain('bg-studio-panel');
    expect(menuHtml).not.toMatch(/bg-(slate|gray|zinc|neutral)-/);

    const hubHtml = renderLocale('en', <StudioHub />);
    expect(hubHtml).toContain('studio-hub-theme-toggle');
    expect(hubHtml).toContain('Obsidian Dark');
  });
});
