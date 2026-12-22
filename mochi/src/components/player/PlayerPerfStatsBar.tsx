// Compact live performance telemetry HUD (FPS, frame time, draw calls, active graphics quality).

import React from 'react';
import { Activity } from 'lucide-react';
import { useOptionalI18n } from '../../i18n/context';

export interface PlayerPerfSnapshot {
  fps: number;
  browserFps?: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  qualityLevel: number;
  pixelRatio: number;
}

export interface PlayerPerfStatsBarProps {
  visible: boolean;
  stats: PlayerPerfSnapshot;
}

export const PlayerPerfStatsBar: React.FC<PlayerPerfStatsBarProps> = ({ visible, stats }) => {
  const label = useOptionalI18n()?.t.pages.gfxBrowserFps ?? "Browser frames";
  if (!visible) return null;

  const fpsColor =
    stats.fps >= 50 ? 'text-emerald-400' : stats.fps >= 30 ? 'text-amber-300' : 'text-rose-400';

  return (
    <div
      role="status"
      aria-live="off"
      className="mochi-hud-pill absolute top-16 start-3 z-20 inline-flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 rounded-xl text-[11px] font-mono mochi-hud-text-sub pointer-events-none select-none"
    >
      <span className="inline-flex items-center gap-1.5">
        <Activity className="w-3.5 h-3.5 mochi-hud-accent-text" aria-hidden="true" />
        <span className={`font-extrabold tabular-nums ${fpsColor}`}>{Math.round(stats.fps)} FPS</span>
      </span>
      {!!stats.browserFps && <span className="tabular-nums mochi-hud-text-sub">{label} {stats.browserFps}</span>}
      <span className="mochi-hud-text-sub opacity-70" aria-hidden="true">|</span>
      <span className="tabular-nums mochi-hud-text">{stats.frameTimeMs.toFixed(1)} ms</span>
      <span className="mochi-hud-text-sub opacity-70 hidden sm:inline" aria-hidden="true">|</span>
      <span className="hidden sm:inline tabular-nums mochi-hud-text-sub">{stats.drawCalls} draws</span>
      <span className="mochi-hud-text-sub opacity-70" aria-hidden="true">|</span>
      <span className="font-bold mochi-hud-accent-text tabular-nums">
        Q{stats.qualityLevel} ({stats.pixelRatio.toFixed(1)}x)
      </span>
    </div>
  );
};

export default PlayerPerfStatsBar;
