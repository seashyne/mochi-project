// In-viewport play mode: runs the real runtime (physics + Lua + audio) on the
// editor canvas slot, with a play badge and stop / restart / mute controls.
//
// Session messages are forwarded to the editor Output dock so play logs land in
// the same console the creator already watches.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, Play, RotateCcw, Square, Volume2, VolumeX, Loader2, LocateFixed } from 'lucide-react';
import { GameState, PlaytestRuntime, SessionConsole } from '../../engine/runtime';
import type { EnvironmentState } from '../../engine/environment/environmentTypes';
import type { ExperienceSettings } from '../../engine/studio/experienceSettings';
import type { StudioObject } from '../../engine/studio/types';
import { useGameSettingsStore } from '../../store/useGameSettingsStore';
import { LuaOverlays } from '../player/LuaOverlays';
import { GameHud } from '../runtime/GameHud';
import { StudioMultiPlaytest } from './StudioMultiPlaytest';
import { StudioPlaytestProfiler } from './StudioPlaytestProfiler';

export type PlaytestLogLevel = 'info' | 'warn' | 'error';

export interface StudioPlaytestStageProps {
  objects: StudioObject[];
  title: string;
  environment?: EnvironmentState;
  experienceSettings?: ExperienceSettings;
  scriptCode?: string;
  onStop: () => void;
  onLog?: (level: PlaytestLogLevel, message: string) => void;
}

const LEVEL_MAP: Record<string, PlaytestLogLevel> = { error: 'error', warn: 'warn', info: 'info', success: 'info' };

export const StudioPlaytestStage: React.FC<StudioPlaytestStageProps> = ({ objects, title, environment, experienceSettings, scriptCode, onStop, onLog }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runtimeRef = useRef<PlaytestRuntime | null>(null);
  const objectsRef = useRef(objects);
  objectsRef.current = objects;
  const environmentRef = useRef(environment);
  environmentRef.current = environment;
  const expSettingsRef = useRef(experienceSettings);
  expSettingsRef.current = experienceSettings;
  const scriptCodeRef = useRef(scriptCode);
  scriptCodeRef.current = scriptCode;
  const settings = useGameSettingsStore();

  const [hudState, setHudState] = useState<GameState | null>(null);
  const [session, setSession] = useState<SessionConsole | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isStarting, setIsStarting] = useState(true);
  const [runId, setRunId] = useState(0);
  const [multiCount, setMultiCount] = useState<number>(1);
  const [showProfiler, setShowProfiler] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F3') { e.preventDefault(); setShowProfiler((prev) => !prev); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setIsMuted(false);
    setIsStarting(true);
    const runtime = new PlaytestRuntime({
      canvas,
      objects: objectsRef.current,
      title,
      environment: environmentRef.current,
      experienceSettings: expSettingsRef.current,
      scriptCode: scriptCodeRef.current
    });
    runtimeRef.current = runtime;
    setHudState(runtime.state);
    setSession(runtime.consoleSession);

    let cancelled = false;
    runtime
      .start()
      .then(() => {
        if (!cancelled) {
          runtime.applySettings(useGameSettingsStore.getState());
          setIsStarting(false);
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setIsStarting(false);
        runtime.consoleSession.push('error', `Failed to start session: ${err instanceof Error ? err.message : String(err)}`, 'runtime');
      });

    return () => {
      cancelled = true;
      runtime.dispose();
      runtimeRef.current = null;
      setHudState(null);
      setSession(null);
    };
  }, [runId, title]);

  // Keep the subscription and seen IDs stable when forwarding a log re-renders StudioPage.
  const logRef = useRef(onLog);
  logRef.current = onLog;
  const hasLog = Boolean(onLog);
  useEffect(() => {
    if (!session || !hasLog) return;
    const seen = new Set<string>();
    const forward = () => {
      for (const entry of session.getSnapshot().entries) {
        if (seen.has(entry.id)) continue;
        seen.add(entry.id);
        logRef.current?.(LEVEL_MAP[entry.level] ?? 'info', `[play] ${entry.message}`);
      }
    };
    forward();
    return session.subscribe(forward);
  }, [session, hasLog]);

  useEffect(() => {
    canvasRef.current?.focus();
  }, [runId]);

  useEffect(() => {
    runtimeRef.current?.applySettings(settings);
  }, [settings]);

  const restart = useCallback(() => setRunId((value) => value + 1), []);
  const respawnPlayer = useCallback(() => runtimeRef.current?.respawn(), []);
  const toggleMute = useCallback(() => {
    const runtime = runtimeRef.current;
    if (runtime) setIsMuted(runtime.toggleMute());
  }, []);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-studio-bg">
      <div className="relative flex-1 min-h-0 bg-studio-bg">
      <canvas key={runId} ref={canvasRef} tabIndex={0} className="w-full h-full block touch-none outline-none" />
      {hudState && <GameHud state={hudState} hint="WASD move - Space jump/swim - Shift sprint - F3 profiler" />}
      {showProfiler && <StudioPlaytestProfiler getStats={() => runtimeRef.current?.getPerformanceStats() ?? null} />}
      <LuaOverlays />

      <div className="absolute top-2 start-2 flex items-center gap-1.5 pointer-events-auto">
        <span className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-studio-panel/90 border border-studio-success/40 text-[10px] font-mono uppercase tracking-wider text-studio-success backdrop-blur-md">
          {isStarting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
          {isStarting ? 'Starting' : 'Playing'}
        </span>
        <select
          aria-label="Playtest clients"
          value={multiCount}
          onChange={(e) => setMultiCount(Number(e.target.value))}
          className="px-2 py-1 rounded-md bg-studio-panel/90 border border-studio-border text-[10px] font-mono text-studio-text backdrop-blur-md"
        >
          <option value={1}>1 Client</option>
          <option value={2}>2 Clients</option>
          <option value={3}>3 Clients</option>
          <option value={4}>4 Clients</option>
        </select>
        <button
          type="button"
          onClick={onStop}
          title="Stop the session (Esc, Shift+F5)"
          aria-label="Stop playtest"
          className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-studio-danger/20 border border-studio-danger/50 text-[10px] font-mono uppercase tracking-wider text-studio-danger hover:bg-studio-danger/30 transition-studio-transform duration-fast ease-studio-out backdrop-blur-md"
        >
          <Square className="w-3 h-3" />
          Stop
        </button>
      </div>

      <div className="absolute top-2 end-2 flex items-center gap-1">
        <button
          type="button"
          onClick={() => setShowProfiler((v) => !v)}
          title="Toggle Performance Profiler (F3)"
          aria-label="Toggle performance profiler"
          className={`p-1.5 rounded-md border transition-studio-transform duration-fast ease-studio-out backdrop-blur-md ${
            showProfiler
              ? 'bg-studio-accent/20 border-studio-accent text-studio-accent'
              : 'bg-studio-panel/90 border-studio-border text-studio-muted hover:text-studio-text'
          }`}
        >
          <Activity className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={toggleMute}
          title={isMuted ? 'Unmute' : 'Mute'}
          aria-label={isMuted ? 'Unmute' : 'Mute'}
          className="p-1.5 rounded-md bg-studio-panel/90 border border-studio-border text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out backdrop-blur-md"
        >
          {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={respawnPlayer}
          title="Respawn at SpawnLocation"
          aria-label="Respawn character"
          className="p-1.5 rounded-md bg-studio-panel/90 border border-studio-border text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out backdrop-blur-md"
        >
          <LocateFixed className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={restart}
          title="Restart session"
          aria-label="Restart session"
          className="p-1.5 rounded-md bg-studio-panel/90 border border-studio-border text-studio-muted hover:text-studio-text transition-studio-transform duration-fast ease-studio-out backdrop-blur-md"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>
      </div>
      {multiCount > 1 && <StudioMultiPlaytest clientCount={multiCount} onLog={(msg) => onLog?.('info', msg)} />}
    </div>
  );
};
