// Theme boot script: the pre-paint script is generated from themeCatalog and
// injected into both app documents by the Vite themeBoot plugin, so adding a
// light Theme Pack never requires editing index.html.

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_DARK_THEME_ID,
  DEFAULT_LIGHT_THEME_ID,
  THEME_PRESETS
} from '../src/theme/themeCatalog';
import {
  THEME_BOOT_PLACEHOLDER,
  buildThemeBootScript,
  injectThemeBoot,
  lightPresetMap
} from '../src/theme/themeBoot';

const ROOT = path.resolve(__dirname, '..');
const read = (...parts: string[]) => fs.readFileSync(path.join(ROOT, ...parts), 'utf8');

function runBoot(script: string, store: Record<string, string>, systemLight = false) {
  const classes = new Set<string>();
  const root = {
    dataset: {} as Record<string, string>,
    classList: {
      toggle(name: string, on: boolean) {
        if (on) classes.add(name);
        else classes.delete(name);
      }
    },
    style: {} as Record<string, string>
  };
  const meta = {
    attrs: {} as Record<string, string>,
    setAttribute(key: string, value: string) {
      this.attrs[key] = value;
    }
  };
  const localStorage = { getItem: (key: string) => (key in store ? store[key] : null) };
  const window = {
    matchMedia: (query: string) => ({
      matches: query.includes('light') ? systemLight : false
    })
  };
  const document = { documentElement: root, querySelector: () => meta };
  const body = script.replace(/^<script>\s*/, '').replace(/\s*<\/script>$/, '');
  new Function('window', 'document', 'localStorage', body)(window, document, localStorage);
  return { root, classes, meta };
}

describe('Theme boot script generation', () => {
  it('derives the light preset list from the theme catalog', () => {
    const lightIds = THEME_PRESETS.filter((p) => p.scheme === 'light').map((p) => p.id);
    expect(lightIds.length).toBeGreaterThan(0);
    for (const id of lightIds) {
      expect(lightPresetMap()).toContain(`${id}: 1`);
      expect(buildThemeBootScript()).toContain(`${id}: 1`);
    }
    expect(buildThemeBootScript()).toContain(`'${DEFAULT_LIGHT_THEME_ID}'`);
    expect(buildThemeBootScript()).toContain(`'${DEFAULT_DARK_THEME_ID}'`);
  });

  it('both documents use the placeholder instead of a hardcoded preset list', () => {
    for (const parts of [['index.html'], ['apps', 'studio', 'index.html']]) {
      const html = read(...parts);
      expect(html).toContain(THEME_BOOT_PLACEHOLDER);
      expect(html).not.toContain('lightPresets');
      expect(html).not.toContain('theme_nordic_frost');
    }
  });

  it('both Vite configs register the themeBoot plugin with the right variant', () => {
    expect(read('vite.player.config.ts')).toContain('themeBoot(false)');
    expect(read('vite.studio.config.ts')).toContain('themeBoot(true)');
  });

  it('injectThemeBoot replaces the placeholder and leaves other HTML untouched', () => {
    const html = `<head>${THEME_BOOT_PLACEHOLDER}</head>`;
    const injected = injectThemeBoot(html, { studio: true });
    expect(injected).not.toContain(THEME_BOOT_PLACEHOLDER);
    expect(injected).toContain('mochi_theme_preset_v1');
    expect(injected).toContain('mochi_studio_ui_tokens_v1');
    expect(injectThemeBoot('<head></head>')).toBe('<head></head>');
  });

  it('resolves light and dark presets before first paint', () => {
    const script = buildThemeBootScript();

    const lightPreset = runBoot(script, { mochi_theme_preset_v1: 'theme_quartz_light' });
    expect(lightPreset.root.dataset.mochiTheme).toBe('theme_quartz_light');
    expect(lightPreset.classes.has('light')).toBe(true);
    expect(lightPreset.root.style.colorScheme).toBe('light');

    const darkPreset = runBoot(script, { mochi_theme_preset_v1: 'theme_sakura_mochi' });
    expect(darkPreset.root.dataset.mochiTheme).toBe('theme_sakura_mochi');
    expect(darkPreset.classes.has('dark')).toBe(true);

    const systemLight = runBoot(script, {}, true);
    expect(systemLight.root.dataset.mochiTheme).toBe(DEFAULT_LIGHT_THEME_ID);
    expect(systemLight.classes.has('light')).toBe(true);

    const forcedDark = runBoot(script, { mochi_theme: 'dark' }, true);
    expect(forcedDark.root.dataset.mochiTheme).toBe(DEFAULT_DARK_THEME_ID);
    expect(forcedDark.classes.has('dark')).toBe(true);
  });

  it('applies Studio workspace tokens only in the Studio variant', () => {
    const tokens = JSON.stringify({ density: 'comfortable', accent: 'emerald' });
    const store = { mochi_studio_ui_tokens_v1: tokens };

    const studio = runBoot(buildThemeBootScript({ studio: true }), store);
    expect(studio.root.dataset.studioDensity).toBe('comfortable');
    expect(studio.root.dataset.studioAccent).toBe('emerald');

    const player = runBoot(buildThemeBootScript(), store);
    expect(player.root.dataset.studioDensity).toBeUndefined();
    expect(player.root.dataset.studioAccent).toBeUndefined();
  });
});
