// Lightweight rolling performance telemetry for Studio Playtest sessions:
// tracks FPS, frame/physics/script ms, WebGL draw calls, triangles, rigid bodies, and heap MB.

export interface PlaytestPerfStats {
  fps: number;
  frameMs: number;
  physicsMs: number;
  scriptMs: number;
  drawCalls: number;
  triangles: number;
  objectCount: number;
  bodyCount: number;
  activeScripts: number;
  memoryMb: number | null;
  fpsHistory: number[];
}

export class PlaytestProfiler {
  private fps = 60;
  private frameMs = 16.6;
  private physicsMs = 0;
  private scriptMs = 0;
  private drawCalls = 0;
  private triangles = 0;
  private objectCount = 0;
  private bodyCount = 0;
  private activeScripts = 0;
  private history: number[] = [];
  private historyAccum = 0;

  recordFrame(sample: {
    dtSec: number;
    frameMs: number;
    physicsMs: number;
    scriptMs: number;
    drawCalls: number;
    triangles: number;
    objectCount: number;
    bodyCount: number;
    activeScripts: number;
  }): void {
    const instFps = sample.dtSec > 0.0005 ? Math.min(240, 1 / sample.dtSec) : 60;
    const alpha = 0.15;
    this.fps = this.fps * (1 - alpha) + instFps * alpha;
    this.frameMs = this.frameMs * (1 - alpha) + sample.frameMs * alpha;
    this.physicsMs = this.physicsMs * (1 - alpha) + sample.physicsMs * alpha;
    this.scriptMs = this.scriptMs * (1 - alpha) + sample.scriptMs * alpha;
    this.drawCalls = sample.drawCalls;
    this.triangles = sample.triangles;
    this.objectCount = sample.objectCount;
    this.bodyCount = sample.bodyCount;
    this.activeScripts = sample.activeScripts;

    this.historyAccum += sample.dtSec;
    if (this.historyAccum >= 0.2) {
      this.historyAccum = 0;
      this.history.push(Math.round(this.fps));
      if (this.history.length > 24) this.history.shift();
    }
  }

  snapshot(): PlaytestPerfStats {
    const perfMem = (
      typeof performance !== 'undefined'
        ? (performance as unknown as { memory?: { usedJSHeapSize?: number } }).memory
        : undefined
    );
    const memoryMb =
      typeof perfMem?.usedJSHeapSize === 'number'
        ? Number((perfMem.usedJSHeapSize / (1024 * 1024)).toFixed(1))
        : null;
    return {
      fps: Math.round(this.fps),
      frameMs: Number(this.frameMs.toFixed(2)),
      physicsMs: Number(this.physicsMs.toFixed(2)),
      scriptMs: Number(this.scriptMs.toFixed(2)),
      drawCalls: this.drawCalls,
      triangles: this.triangles,
      objectCount: this.objectCount,
      bodyCount: this.bodyCount,
      activeScripts: this.activeScripts,
      memoryMb,
      fpsHistory: [...this.history]
    };
  }

  reset(): void {
    this.fps = 60;
    this.frameMs = 16.6;
    this.physicsMs = 0;
    this.scriptMs = 0;
    this.drawCalls = 0;
    this.triangles = 0;
    this.history = [];
    this.historyAccum = 0;
  }
}
