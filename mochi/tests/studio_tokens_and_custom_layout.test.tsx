// Tests for Mochi Studio CSS Design Token System, size-aware container queries,
// customizable workspace layout presets, saved custom layouts, and customizer dialog.

import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import fs from 'node:fs';
import path from 'node:path';
import { I18nProvider } from '../src/i18n/context';
import {
  DEFAULT_STUDIO_UI_TOKENS,
  STUDIO_SURFACE_THEMES,
  sanitizeStudioUiTokens,
  useStudioUiTokens
} from '../src/store/useStudioUiTokens';
import { StudioThemePicker } from '../src/components/studio/StudioThemePicker';
import {
  WORKSPACE_PRESETS,
  isValidLayoutTree,
  saveCustomLayout,
  loadCustomLayouts,
  deleteCustomLayout
} from '../src/components/studio/layout/layoutPresets';
import { StudioWorkspaceCustomizer } from '../src/components/studio/shell/StudioWorkspaceCustomizer';
import { WorkspaceTokenTab } from '../src/components/studio/shell/WorkspaceTokenTab';
import { THEME_BOOT_PLACEHOLDER, buildThemeBootScript } from '../src/theme/themeBoot';

const ROOT = path.resolve(__dirname, '..');

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear: () => map.clear(),
    getItem: (k) => map.get(k) ?? null,
    key: (i) => Array.from(map.keys())[i] ?? null,
    removeItem: (k) => { map.delete(k); },
    setItem: (k, v) => { map.set(k, v); }
  };
}

describe('Studio CSS Design Tokens & Customizable Workspace Layout', () => {
  beforeEach(() => {
    useStudioUiTokens.setState({ ...DEFAULT_STUDIO_UI_TOKENS });
  });

  it('defines tiered CSS tokens, native UI adaptation, scrollbar fallback, and container queries', () => {
    const css = fs.readFileSync(path.join(ROOT, 'src/styles/studio-tokens.css'), 'utf8');
    expect(css).toContain('--studio-font-scale');
    expect(css).toContain('--studio-row-h');
    expect(css).toContain('--studio-tab-h');
    expect(css).toContain('--studio-radius-control');
    expect(css).toContain('color-scheme: dark');
    expect(css).toContain('color-scheme: light');
    expect(css).toContain('accent-color: rgb(var(--studio-accent-rgb))');
    expect(css).toContain('scrollbar-color:');
    expect(css).toContain('@supports not (scrollbar-color: auto)');
    expect(css).toContain('container-type: inline-size');
    expect(css).toContain('@container studio-pane');
    expect(css).toContain("data-studio-density='compact'");
    expect(css).toContain("data-studio-font-size='xl'");
    expect(css).toContain("data-studio-accent='emerald'");

    const studioEntry = fs.readFileSync(path.join(ROOT, 'apps/studio/main.tsx'), 'utf8');
    const studioHtml = fs.readFileSync(path.join(ROOT, 'apps/studio/index.html'), 'utf8');
    expect(studioEntry).toContain('studio-tokens.css');
    expect(studioHtml).toContain(THEME_BOOT_PLACEHOLDER);
    expect(buildThemeBootScript({ studio: true })).toContain('mochi_studio_ui_tokens_v1');
  });

  it('sanitizes and updates Studio UI token store cleanly', () => {
    const sanitized = sanitizeStudioUiTokens({
      density: 'invalid' as never,
      fontSize: 'lg',
      radius: 'round',
      accent: 'emerald',
      ribbonMode: 'compact'
    });
    expect(sanitized.density).toBe('default');
    expect(sanitized.fontSize).toBe('lg');
    expect(sanitized.radius).toBe('round');
    expect(sanitized.accent).toBe('emerald');
    expect(sanitized.ribbonMode).toBe('compact');

    useStudioUiTokens.getState().updateTokens({ density: 'comfortable', fontSize: 'xl' });
    expect(useStudioUiTokens.getState().density).toBe('comfortable');
    expect(useStudioUiTokens.getState().fontSize).toBe('xl');

    useStudioUiTokens.getState().resetTokens();
    expect(useStudioUiTokens.getState().density).toBe('default');
    expect(useStudioUiTokens.getState().fontSize).toBe('md');
  });

  it('provides 6 valid workspace layout presets and persists custom saved layouts', () => {
    expect(WORKSPACE_PRESETS).toHaveLength(6);
    for (const preset of WORKSPACE_PRESETS) {
      const tree = preset.createTree();
      expect(isValidLayoutTree(tree)).toBe(true);
    }

    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = { localStorage: createMemoryStorage() };
    try {
      const saved = saveCustomLayout(
        'My Level Layout',
        WORKSPACE_PRESETS[2].createTree(),
        WORKSPACE_PRESETS[2].panels
      );
      expect(saved).toHaveLength(1);
      expect(loadCustomLayouts()[0].name).toBe('My Level Layout');

      const afterDelete = deleteCustomLayout(saved[0].id);
      expect(afterDelete).toHaveLength(0);
    } finally {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  });

  it('renders native light-dismiss StudioWorkspaceCustomizer dialog and token tab in Thai & English', () => {
    const thHtml = renderToStaticMarkup(
      <I18nProvider initialLocale="th">
        <StudioWorkspaceCustomizer
          open
          onClose={() => {}}
          activePresetId="balanced"
          panels={{ toolbox: true, explorer: true, properties: true, output: true }}
          customLayouts={[]}
          onApplyPreset={() => {}}
          onApplyCustomLayout={() => {}}
          onSaveCustomLayout={() => {}}
          onDeleteCustomLayout={() => {}}
          onTogglePanel={() => {}}
          onResetLayout={() => {}}
        />
      </I18nProvider>
    );
    expect(thHtml).toContain('<dialog');
    expect(thHtml).toContain('closedby="any"');
    expect(thHtml).toContain('ปรับแต่งเลย์เอาต์และระบบ Token CSS');
    expect(thHtml).toContain('Balanced Studio');
    expect(thHtml).toContain('Wide 3D Viewport');
    expect(thHtml).toContain('Map &amp; Terrain');
    expect(thHtml).not.toMatch(/bg-(slate|gray|zinc|neutral)-/);

    const tokenHtml = renderToStaticMarkup(
      <I18nProvider initialLocale="en">
        <WorkspaceTokenTab />
      </I18nProvider>
    );
    expect(tokenHtml).toContain('UI Density');
    expect(tokenHtml).toContain('Font Scale');
    expect(tokenHtml).toContain('Corner Radius');
    expect(tokenHtml).toContain('Accent Token');
    expect(tokenHtml).toContain('Ribbon Toolbar');
    expect(tokenHtml).not.toMatch(/bg-(slate|gray|zinc|neutral)-/);
  });

  it('exposes 6 curated Studio surface themes, sanitizes surface tokens, and renders StudioThemePicker cleanly', () => {
    expect(STUDIO_SURFACE_THEMES).toHaveLength(6);
    const presetsCss = fs.readFileSync(path.join(ROOT, 'src/styles/studio-presets.css'), 'utf8');
    for (const skin of STUDIO_SURFACE_THEMES) {
      expect(presetsCss).toContain(`data-studio-surface='${skin.id}'`);
    }

    expect(sanitizeStudioUiTokens({ surface: 'midnight' }).surface).toBe('midnight');
    expect(sanitizeStudioUiTokens({ surface: 'bogus' as never }).surface).toBe('default');
    expect(buildThemeBootScript({ studio: true })).toContain('studioSurface');

    const pickerHtml = renderToStaticMarkup(<StudioThemePicker showControls />);
    expect(pickerHtml).toContain('data-testid="studio-theme-picker"');
    expect(pickerHtml).toContain('Obsidian Pro');
    expect(pickerHtml).toContain('Midnight Deck');
    expect(pickerHtml).toContain('Emerald Pine');
    expect(pickerHtml).toContain('Nordic Frost');
    expect(pickerHtml).not.toMatch(/bg-(slate|gray|zinc|neutral)-/);
  });
});
