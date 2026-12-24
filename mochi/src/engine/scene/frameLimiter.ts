// Frame-rate limiter with fractional carry.
//
// rAF ticks are quantised to the display refresh (6.94 ms at 144 Hz), so a cap
// expressed as "elapsed since last rendered frame >= interval" can only pick an
// integer number of ticks: 60 fps becomes 3 ticks (48 fps) and 120 fps becomes
// 2 ticks (72 fps). This accumulates owed time and subtracts one exact interval
// per rendered frame, so a 2.4-tick average is expressible as 3, 2, 3, 2, ...
// and the cap converges on its target instead of quantising down a tier.
//
// The limiter only decides whether a frame renders. It never changes deltaTime,
// the 60 Hz fixed physics step, scene content, or render quality.

export class FrameLimiter {
  private maxFps = 0;
  private lastLoopTime: number | null = null;
  private debtMs = 0;

  /** 0 or a non-finite value means unlimited. Resetting avoids stale debt on a cap change. */
  public setMaxFps(fps: number): void {
    const cap = Number.isFinite(fps) && fps > 0 ? fps : 0;
    if (cap === this.maxFps) return;
    this.maxFps = cap;
    this.debtMs = 0;
  }

  public getMaxFps(): number {
    return this.maxFps;
  }

  /** Call on start/resume with the current timestamp; renders immediately. */
  public reset(now: number): void {
    this.lastLoopTime = now;
    this.debtMs = this.maxFps > 0 ? 1000 / this.maxFps : 0;
  }

  /** Call while paused so a long pause never becomes a huge owed delta. */
  public pause(now: number): void {
    this.reset(now);
  }

  /** True when this rAF tick may render. Call exactly once per tick. */
  public allow(now: number): boolean {
    const delta = this.lastLoopTime === null ? 0 : Math.max(0, now - this.lastLoopTime);
    this.lastLoopTime = now;
    if (this.maxFps <= 0) {
      this.debtMs = 0;
      return true;
    }
    const interval = 1000 / this.maxFps;
    // A gap longer than one interval means the tab was hidden or the machine
    // cannot keep up: render this frame and start fresh, never catch up.
    if (delta >= interval) {
      this.debtMs = 0;
      return true;
    }
    // Keep the remainder: it is what makes a fractional cap expressible.
    this.debtMs += delta;
    // Browser timestamps can round 8.333 ms down on a 120 Hz display.
    if (this.debtMs < interval - 0.2) return false;
    this.debtMs -= interval;
    return true;
  }
}
