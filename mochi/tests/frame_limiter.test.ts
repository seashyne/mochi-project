// Frame limiter must converge on the requested cap instead of quantising to rAF ticks.

import { describe, it, expect } from 'vitest';
import { FrameLimiter } from '../src/engine/scene/frameLimiter';

const TICK_144HZ = 1000 / 144;
const DURATION_MS = 10_000;

/** Counts rendered frames over ten seconds of simulated 144 Hz rAF ticks. */
function framesOverTenSeconds(cap: number): number {
  const limiter = new FrameLimiter();
  limiter.setMaxFps(cap);
  limiter.reset(0);
  let rendered = 0;
  for (let t = TICK_144HZ; t <= DURATION_MS; t += TICK_144HZ) {
    if (limiter.allow(t)) rendered += 1;
  }
  return rendered;
}

describe('FrameLimiter', () => {
  it('hits 30, 60 and 120 fps on a 144 Hz display within one frame', () => {
    for (const cap of [30, 60, 120]) {
      expect(Math.abs(framesOverTenSeconds(cap) / 10 - cap)).toBeLessThanOrEqual(1);
    }
  });

  it('leaves unlimited mode untouched', () => {
    const limiter = new FrameLimiter();
    limiter.setMaxFps(0);
    limiter.reset(0);
    let rendered = 0;
    for (let t = TICK_144HZ; t <= 1000; t += TICK_144HZ) {
      if (limiter.allow(t)) rendered += 1;
    }
    // 1439 ticks fit in one second at 6.94 ms spacing; every tick renders.
    expect(rendered).toBeGreaterThanOrEqual(143);
  });

  it('treats non-finite and negative caps as unlimited', () => {
    for (const cap of [Number.NaN, Number.POSITIVE_INFINITY, -60]) {
      const limiter = new FrameLimiter();
      limiter.setMaxFps(cap);
      expect(limiter.getMaxFps()).toBe(0);
    }
  });

  it('clears stale debt when the cap changes', () => {
    const limiter = new FrameLimiter();
    limiter.setMaxFps(30);
    limiter.reset(0);
    limiter.allow(TICK_144HZ * 4);
    limiter.setMaxFps(120);
    expect(limiter.allow(TICK_144HZ * 5)).toBe(false);
    expect(limiter.allow(TICK_144HZ * 6)).toBe(true);
  });

  it('does not burst-render after a long pause', () => {
    const limiter = new FrameLimiter();
    limiter.setMaxFps(60);
    limiter.reset(0);
    expect(limiter.allow(10_000)).toBe(true);
    expect(limiter.allow(10_000 + TICK_144HZ)).toBe(false);
  });
});
