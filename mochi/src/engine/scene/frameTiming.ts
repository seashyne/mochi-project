import { FpsMeter } from './fpsMeter';
import { FrameLimiter } from './frameLimiter';

/** Keeps browser callbacks, fixed-step elapsed time, and render intervals separate. */
export class FrameTiming {
  private readonly limiter = new FrameLimiter();
  private readonly browser = new FpsMeter();
  readonly rendered = new FpsMeter();
  private previousTick = 0;
  private previousRender = 0;

  get browserFps(): number { return this.browser.fps; }

  setMaxFps(value: number): void { this.limiter.setMaxFps(value); }

  reset(now: number): void {
    this.previousTick = this.previousRender = now;
    this.limiter.reset(now);
    this.browser.resetSamples();
    this.rendered.resetSamples();
  }

  begin(now: number): number {
    // The first rAF timestamp may precede performance.now() at start by a few ms.
    const delta = Math.max(0, (now - this.previousTick) / 1000);
    this.previousTick = Math.max(now, this.previousTick);
    if (delta > 0.25) this.browser.resetSamples();
    else this.browser.sample(delta);
    return Math.min(delta, 0.25);
  }

  beginRender(now: number): number | null {
    if (!this.limiter.allow(now)) return null;
    const delta = Math.max(0, (now - this.previousRender) / 1000);
    this.previousRender = Math.max(now, this.previousRender);
    return delta;
  }

  clear(): void {
    this.browser.clear();
    this.rendered.clear();
  }
}
