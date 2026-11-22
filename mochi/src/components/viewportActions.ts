import { RuntimeEngine } from '../engine/runtimeEngine';

export const handleTogglePause = (
  engine: RuntimeEngine | null,
  isPaused: boolean,
  setIsPaused: (paused: boolean) => void
) => {
  if (!engine) return;
  if (isPaused) {
    engine.resume();
    setIsPaused(false);
  } else {
    engine.pause();
    setIsPaused(true);
  }
};

export const handleRestart = (
  engine: RuntimeEngine | null,
  setIsPaused: (paused: boolean) => void
) => {
  engine?.restart();
  setIsPaused(false);
};

export const handleToggleFullscreen = (container: HTMLDivElement | null) => {
  if (!container) return;
  if (!document.fullscreenElement) {
    container.requestFullscreen().catch((err) => console.error(err));
  } else {
    document.exitFullscreen().catch((err) => console.error(err));
  }
};
