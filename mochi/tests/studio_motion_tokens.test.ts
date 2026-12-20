// Studio motion tokens: verifies that studio-motion.css, tailwind.config.js and
// both app entry points stay in sync, so every surface shares one timing scale.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

const read = (...parts: string[]) => readFileSync(join(__dirname, '..', ...parts), 'utf-8');

const MOTION_CSS = read('src', 'styles', 'studio-motion.css');
const TAILWIND_CONFIG = read('tailwind.config.js');
const STUDIO_MAIN = read('apps', 'studio', 'main.tsx');
const PLAYER_MAIN = read('src', 'apps', 'player', 'main.tsx');

describe('Studio motion tokens', () => {
  it('studio-motion.css defines duration and easing tokens', () => {
    for (const token of [
      '--studio-dur-fast',
      '--studio-dur-base',
      '--studio-dur-slow',
      '--studio-ease-out',
      '--studio-ease-in',
      '--studio-ease-in-out'
    ]) {
      expect(MOTION_CSS).toContain(`${token}:`);
    }
  });

  it('durations stay quick enough for an editor tool', () => {
    const fast = Number(/--studio-dur-fast:\s*(\d+)ms/.exec(MOTION_CSS)?.[1]);
    const base = Number(/--studio-dur-base:\s*(\d+)ms/.exec(MOTION_CSS)?.[1]);
    const slow = Number(/--studio-dur-slow:\s*(\d+)ms/.exec(MOTION_CSS)?.[1]);

    expect(fast).toBeGreaterThan(0);
    expect(fast).toBeLessThanOrEqual(base);
    expect(base).toBeLessThanOrEqual(slow);
    expect(slow).toBeLessThanOrEqual(300);
  });

  it('enter keyframes animate only transform and opacity', () => {
    const keyframeBlocks = MOTION_CSS.match(/@keyframes studio-[\w-]+\s*\{[\s\S]*?\n\}/g) ?? [];
    expect(keyframeBlocks.length).toBe(3);

    // Layout properties re-run layout next to the WebGL canvas and drop frames.
    const layoutProperty = /\b(width|height|top|left|right|bottom|margin|padding|box-shadow|background|color)\s*:/;
    for (const block of keyframeBlocks) {
      expect(block).not.toMatch(layoutProperty);
    }
  });

  it('tailwind.config.js maps utilities onto the motion tokens', () => {
    expect(TAILWIND_CONFIG).toContain("'studio-transform': 'transform, opacity'");
    expect(TAILWIND_CONFIG).toContain('var(--studio-dur-fast)');
    expect(TAILWIND_CONFIG).toContain('var(--studio-dur-base)');
    expect(TAILWIND_CONFIG).toContain('var(--studio-dur-slow)');
    expect(TAILWIND_CONFIG).toContain('var(--studio-ease-out)');
    expect(TAILWIND_CONFIG).toContain('var(--studio-ease-in)');
    expect(TAILWIND_CONFIG).toContain("'studio-rise-in':");
    expect(TAILWIND_CONFIG).toContain("'studio-pop-in':");
  });

  it('stagger clears its delays under reduced motion', () => {
    expect(MOTION_CSS).toContain('@media (prefers-reduced-motion: reduce)');
    expect(MOTION_CSS).toContain('animation-delay: 0ms !important');
  });

  it('Studio loads the motion tokens and the Player stays free of Studio CSS', () => {
    expect(STUDIO_MAIN).toContain('styles/studio-motion.css');
    expect(PLAYER_MAIN).not.toContain('studio-motion.css');
    expect(PLAYER_MAIN).not.toContain('studio-theme.css');
    expect(PLAYER_MAIN).not.toContain('studio-presets.css');
    expect(PLAYER_MAIN).not.toContain('studio-tokens.css');
  });
});
