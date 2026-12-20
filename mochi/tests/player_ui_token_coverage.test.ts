// Player/Studio UX guards: no hardcoded hex colour utilities, Studio motion
// tokens are the only timing source, HUD touch targets resolve outside the
// player shell, and the portal sidebar collapses to a drawer on phones.

import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  MOBILE_NAV_QUERY,
  isMobileNavViewport
} from '../src/hooks/useResponsiveSidebar';

const ROOT = path.resolve(__dirname, '..');

function read(relative: string): string {
  return fs.readFileSync(path.join(ROOT, relative), 'utf8');
}

function collectSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectSourceFiles(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const HEX_UTILITY =
  /(?:bg|text|border|from|to|via|ring|fill|stroke|shadow|divide|outline|decoration|accent|caret)-\[#[0-9a-fA-F]{3,8}\]/;

const AD_HOC_MOTION =
  /\btransition-(?:all|colors|transform|opacity|shadow)\b|\bduration-(?:75|100|150|200|300|500)\b|\bease-(?:in|out|in-out|linear)\b/;

// Player chrome allows transition-colors: it is paint-only and the Tailwind
// DEFAULT duration/easing point at the motion tokens, so it is token-timed.
// Everything else (transition-all, numeric durations, raw easings) is banned.
const PLAYER_AD_HOC_MOTION =
  /\btransition-(?:all|transform|opacity|shadow)\b|\bduration-(?:75|100|150|200|300|500)\b|\bease-(?:in|out|in-out|linear)\b/;

const originalWindow = (globalThis as { window?: unknown }).window;

afterEach(() => {
  (globalThis as { window?: unknown }).window = originalWindow;
});

describe('Player and portal token coverage', () => {
  it('uses no hardcoded hex colour utilities anywhere in src', () => {
    const offenders: string[] = [];
    for (const file of collectSourceFiles(path.join(ROOT, 'src'))) {
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, index) => {
        if (HEX_UTILITY.test(line)) {
          offenders.push(`${path.relative(ROOT, file)}:${index + 1}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });
});

describe('Studio motion tokens', () => {
  it('uses no ad-hoc transition, duration or easing utilities in Studio code', () => {
    const roots = [
      path.join(ROOT, 'src', 'components', 'studio'),
      path.join(ROOT, 'src', 'pages', 'studio'),
      path.join(ROOT, 'apps', 'studio')
    ];
    const files = roots.flatMap((dir) => collectSourceFiles(dir));
    const page = path.join(ROOT, 'src', 'pages', 'StudioPage.tsx');
    if (fs.existsSync(page)) files.push(page);

    const offenders: string[] = [];
    for (const file of files) {
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, index) => {
        if (AD_HOC_MOTION.test(line)) {
          offenders.push(`${path.relative(ROOT, file)}:${index + 1}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });

  it('Studio components actually consume the motion utilities', () => {
    const hub = read('src/components/studio/StudioHubTemplates.tsx');
    expect(hub).toContain('transition-studio-transform');
    expect(hub).toContain('duration-fast');
    expect(hub).toContain('ease-studio-out');
    expect(hub).toContain('studio-stagger');
    expect(read('src/components/studio/shell/StudioMenuBarDropdowns.tsx')).toContain(
      'animate-studio-pop-in'
    );
    expect(read('src/components/studio/shell/StudioRibbon.tsx')).toContain(
      'animate-studio-fade-in'
    );
  });
});

describe('Player motion tokens', () => {
  const PLAYER_MOTION = read('src/styles/player-motion.css');

  it('defines the shared timing scale and loads it in the Player entry', () => {
    for (const token of [
      '--mochi-dur-fast:',
      '--mochi-dur-base:',
      '--mochi-dur-slow:',
      '--mochi-ease-out:',
      '--mochi-ease-in:',
      '--mochi-ease-in-out:'
    ]) {
      expect(PLAYER_MOTION).toContain(token);
    }
    expect(read('src/apps/player/main.tsx')).toContain('styles/player-motion.css');
  });

  it('keeps the Player and Studio timing scales in step', () => {
    const studio = read('src/styles/studio-motion.css');
    const values = (css: string) => ({
      fast: /--(?:mochi|studio)-dur-fast:\s*(\d+)ms/.exec(css)?.[1],
      base: /--(?:mochi|studio)-dur-base:\s*(\d+)ms/.exec(css)?.[1],
      slow: /--(?:mochi|studio)-dur-slow:\s*(\d+)ms/.exec(css)?.[1]
    });
    expect(values(PLAYER_MOTION)).toEqual(values(studio));
  });

  it('animates only transform and opacity in Player keyframes', () => {
    const blocks = PLAYER_MOTION.match(/@keyframes mochi-[\w-]+\s*\{[\s\S]*?\n\}/g) ?? [];
    expect(blocks.length).toBe(3);
    const layout = /\b(width|height|top|left|right|bottom|margin|padding|box-shadow|background|color)\s*:/;
    for (const block of blocks) expect(block).not.toMatch(layout);
  });

  it('uses no ad-hoc transition, duration or easing utilities in Player surfaces', () => {
    const files = collectSourceFiles(path.join(ROOT, 'src'))
      .filter((file) => !file.includes(`${path.sep}studio${path.sep}`))
      .filter((file) => !file.endsWith(`StudioPage.tsx`) && !file.endsWith(`OutfitStudioPage.tsx`));
    const offenders: string[] = [];
    for (const file of files) {
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, index) => {
        if (PLAYER_AD_HOC_MOTION.test(line)) offenders.push(`${path.relative(ROOT, file)}:${index + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });

  it('uses the motion utilities on portal and HUD surfaces', () => {
    expect(read('src/components/home/GameCard3D.tsx')).toContain('transition-mochi-ui');
    expect(read('src/components/runtime/GameHud.tsx')).toContain('animate-mochi-rise-in');
    expect(read('src/components/player/GameLaunchOverlay.tsx')).toContain('transition-studio-transform');
  });
});

describe('Player touch target scope', () => {
  it('declares --player-target-size on :root so buttons outside the shell keep it', () => {
    const tokens = read('src/styles/player-tokens.css');
    const rootBlock = tokens.slice(0, tokens.indexOf('html.light'));
    expect(rootBlock).toContain('--player-target-size: 32px;');
    expect(tokens).toMatch(/@media \(pointer: coarse\)\s*\{\s*:root\s*\{\s*--player-target-size: 44px;/);
  });

  it('does not scope the target size to the player shell', () => {
    const fullscreen = read('src/styles/player-fullscreen.css');
    const shellBlock = fullscreen.slice(
      fullscreen.indexOf('.mochi-player-shell'),
      fullscreen.indexOf('.mochi-player-topbar')
    );
    expect(shellBlock).not.toContain('--player-target-size');
  });
});

describe('Responsive portal sidebar', () => {
  it('turns the portal rail into a fixed drawer below the md breakpoint', () => {
    const css = read('src/styles/player-fullscreen.css');
    const mediaBlock = css.slice(css.indexOf('@media (max-width: 767px)'));
    expect(mediaBlock).toContain('.mochi-sidebar-portal');
    expect(mediaBlock).toContain('position: fixed');
    expect(mediaBlock).toContain('z-index: 50');
  });

  it('defaults closed on phones and wires the drawer into App and Sidebar', () => {
    expect(read('src/App.tsx')).toContain('useResponsiveSidebar()');
    const sidebar = read('src/components/Sidebar.tsx');
    expect(sidebar).toContain('isMobileNavViewport');
    expect(sidebar).toContain('md:hidden');
  });

  it('detects the mobile viewport through matchMedia with an SSR-safe fallback', () => {
    expect(MOBILE_NAV_QUERY).toBe('(max-width: 767px)');
    delete (globalThis as { window?: unknown }).window;
    expect(isMobileNavViewport()).toBe(false);

    (globalThis as { window?: unknown }).window = {
      matchMedia: (query: string) => ({ matches: query === MOBILE_NAV_QUERY })
    };
    expect(isMobileNavViewport()).toBe(true);

    (globalThis as { window?: unknown }).window = {
      matchMedia: () => ({ matches: false })
    };
    expect(isMobileNavViewport()).toBe(false);
  });
});
