import { afterEach, describe, expect, it, vi } from 'vitest';
import { RuntimeEngine } from '../src/engine/runtimeEngine';
import { applyGameSettingsToSession } from '../src/components/player/applyGameSettings';
import { sanitizeGameSettings } from '../src/store/useGameSettingsStore';

function runEngine() {
  vi.spyOn(performance, 'now').mockReturnValue(0);
  let next: FrameRequestCallback | undefined;
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { next = callback; return 1; });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  const engine = new RuntimeEngine();
  const input = vi.fn();
  const physics = vi.fn();
  const render = vi.fn();
  engine.onBeforePhysics(physics);
  engine.onBeforeRender(render);
  engine.start(input);
  return {
    engine, input, physics, render,
    setTarget(targetFps: number) {
      applyGameSettingsToSession(sanitizeGameSettings({ targetFps }), {
        engine, followCamera: null, runtime: null, canvas: null
      });
    },
    tick(now: number) { next?.(now); }
  };
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('live FPS settings', () => {
  it('changes the render rate while leaving controls and physics running', () => {
    const run = runEngine();
    try {
      run.setTarget(30);
      // A render can be skipped while input remains responsive at display cadence.
      for (let i = 1; i <= 240; i++) run.tick(Math.floor(i * 10000 / 120) / 10);
      expect(run.input).toHaveBeenCalledTimes(240);
      expect(run.physics.mock.calls.length).toBeGreaterThanOrEqual(119);
      expect(run.render.mock.calls.length).toBeGreaterThanOrEqual(59);
      expect(run.engine.getState().fps).toBe(30);
      expect(run.engine.getBrowserFrameRate()).toBe(120);
      run.setTarget(120);
      run.render.mockClear();
      for (let i = 241; i <= 480; i++) run.tick(Math.floor(i * 10000 / 120) / 10);
      expect(run.render.mock.calls.length).toBeGreaterThanOrEqual(239);
      expect(run.engine.getState().fps).toBe(120);
    } finally { run.engine.destroy(); }
  });

  it('reports the measured 60 FPS when the browser only provides 60 frames', () => {
    const run = runEngine();
    try {
      run.setTarget(120);
      for (let i = 1; i <= 120; i++) run.tick(i * 1000 / 60);
      expect(run.engine.getState().fps).toBe(60);
      expect(run.engine.getBrowserFrameRate()).toBe(60);
      expect(run.render).toHaveBeenCalledTimes(120);
    } finally { run.engine.destroy(); }
  });

  it('drops the paused gap while preserving the input reader on resume', () => {
    const run = runEngine();
    try {
      run.tick(17);
      run.engine.pause();
      run.tick(10000);
      vi.spyOn(performance, 'now').mockReturnValue(10000);
      run.engine.resume();
      run.tick(10017);
      expect(run.input).toHaveBeenCalledTimes(2);
      expect(run.physics).toHaveBeenCalledTimes(2);
    } finally { run.engine.destroy(); }
  });
});
