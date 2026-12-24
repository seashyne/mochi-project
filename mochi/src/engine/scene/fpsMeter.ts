// Rolling FPS / frame-time meter with subscriber fan-out.
// Extracted from RuntimeEngine so the loop stays within the SRP line ceiling.

export type FpsCallback = (fps: number, frameTimeMs: number) => void;

const SAMPLE_WINDOW = 30;

export class FpsMeter {
  public fps = 0;
  public frameTimeMs = 0;
  private readonly samples = new Float64Array(SAMPLE_WINDOW);
  private elapsed = 0;
  private count = 0;
  private cursor = 0;
  private readonly callbacks = new Set<FpsCallback>();

  subscribe(callback: FpsCallback): () => void {
    this.callbacks.add(callback);
    return () => {
      this.callbacks.delete(callback);
    };
  }

  clear(): void {
    this.callbacks.clear();
    this.resetSamples();
  }

  resetSamples(): void {
    this.fps = this.frameTimeMs = 0;
    this.samples.fill(0);
    this.elapsed = this.count = this.cursor = 0;
  }

  /** Feeds one frame delta and notifies every subscriber with the smoothed value. */
  sample(deltaSec: number): void {
    if (!(deltaSec > 0) || !Number.isFinite(deltaSec)) return;
    this.elapsed += deltaSec - this.samples[this.cursor];
    this.samples[this.cursor] = deltaSec;
    this.cursor = (this.cursor + 1) % SAMPLE_WINDOW;
    this.count = Math.min(SAMPLE_WINDOW, this.count + 1);
    this.fps = Math.round(this.count / this.elapsed);
    this.frameTimeMs = Math.round(this.elapsed * 10000 / this.count) / 10;

    for (const callback of this.callbacks) {
      callback(this.fps, this.frameTimeMs);
    }
  }
}
