// Live Playtest Performance Profiler HUD (F3): FPS sparkline, frame/physics/script ms,
// WebGL draw calls, triangles, RigidBody count, active scripts, and JS heap MB.

import React, { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import type { PlaytestPerfStats } from '../../engine/runtime/playtestProfiler';

export interface StudioPlaytestProfilerProps {
  getStats: () => PlaytestPerfStats | null;
}

export const StudioPlaytestProfiler: React.FC<StudioPlaytestProfilerProps> = ({ getStats }) => {
  const [stats, setStats] = useState<PlaytestPerfStats | null>(() => getStats());

  useEffect(() => {
    const refresh = () => setStats(getStats());
    refresh();
    const id = setInterval(refresh, 250);
    return () => clearInterval(id);
  }, [getStats]);

  if (!stats) return null;

  const fpsTone =
    stats.fps >= 50 ? 'text-studio-success' : stats.fps >= 30 ? 'text-studio-warning' : 'text-studio-danger';

  return (
    <div
      data-testid="playtest-profiler-hud"
      className="absolute top-11 start-2 z-20 w-56 rounded-lg bg-studio-panel/92 border border-studio-border p-2.5 text-[10px] font-mono text-studio-text shadow-xl backdrop-blur-md space-y-2 pointer-events-none"
    >
      <div className="flex items-center justify-between border-b border-studio-border pb-1">
        <span className="flex items-center gap-1 font-bold uppercase tracking-wider text-studio-muted">
          <Activity className="w-3 h-3 text-studio-accent" />
          Profiler (F3)
        </span>
        <span className={`font-bold text-xs ${fpsTone}`}>{stats.fps} FPS</span>
      </div>

      {stats.fpsHistory.length > 0 && (
        <div className="flex items-end gap-[2px] h-7 bg-studio-bg/80 rounded p-1 border border-studio-border/60">
          {stats.fpsHistory.map((v, i) => {
            const pct = Math.max(10, Math.min(100, Math.round((v / 60) * 100)));
            const barColor = v >= 50 ? 'bg-studio-success' : v >= 30 ? 'bg-studio-warning' : 'bg-studio-danger';
            return <span key={i} style={{ height: `${pct}%` }} className={`flex-1 rounded-t-[1px] ${barColor}`} />;
          })}
        </div>
      )}

      <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px]">
        <div className="flex justify-between"><span className="text-studio-muted">Frame</span><span>{stats.frameMs} ms</span></div>
        <div className="flex justify-between"><span className="text-studio-muted">Physics</span><span>{stats.physicsMs} ms</span></div>
        <div className="flex justify-between"><span className="text-studio-muted">Scripts</span><span>{stats.scriptMs} ms</span></div>
        <div className="flex justify-between"><span className="text-studio-muted">Draws</span><span>{stats.drawCalls}</span></div>
        <div className="flex justify-between"><span className="text-studio-muted">Tris</span><span>{stats.triangles}</span></div>
        <div className="flex justify-between"><span className="text-studio-muted">Bodies</span><span>{stats.bodyCount}</span></div>
        <div className="flex justify-between"><span className="text-studio-muted">Objects</span><span>{stats.objectCount}</span></div>
        <div className="flex justify-between"><span className="text-studio-muted">Luau</span><span>{stats.activeScripts}</span></div>
      </div>

      {stats.memoryMb !== null && (
        <div className="flex justify-between pt-1 border-t border-studio-border/60 text-studio-muted">
          <span>JS Heap</span>
          <span className="text-studio-text">{stats.memoryMb} MB</span>
        </div>
      )}
    </div>
  );
};
