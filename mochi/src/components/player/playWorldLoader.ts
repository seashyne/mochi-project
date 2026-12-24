// Resolves full game manifests from D1 (instead of falling back to starter mock objects),
// mounts the 3D scene attachment + Lua scripts cleanly, and provides gameplay hotkeys (`Tab` / `/`).

import { useEffect } from 'react';
import * as THREE from 'three';
import { gamesApi } from '../../api/games';
import type { GameSummary } from '../../api/types';
import { FollowCamera } from '../../engine/camera/followCamera';
import { PhysicsWorld } from '../../engine/physics';
import { GameRuntime, type ExperienceSettings } from '../../engine/runtime';
import { resolveWorldScript } from '../../engine/runtime/playerSession';
import { attachWorldAsync, WorldAttachment } from '../../engine/scene/attachWorld';
import { RuntimeEngine } from '../../engine/runtimeEngine';

export interface PlayableGameResolution {
  manifestJson?: string;
  gameMeta: GameSummary | null;
}

export interface MountedWorldHandle {
  update: (pos: { x: number; y: number; z: number }) => boolean;
  tick: (dt: number) => void;
  isReady: () => boolean;
  syncRuntime: (runtime: GameRuntime | null) => void;
  dispose: () => void;
}

export async function resolvePlayableGameDetails(
  activeGame: GameSummary | null,
  token?: string | null
): Promise<PlayableGameResolution> {
  if (!activeGame) return { gameMeta: null };

  const existingManifest = (activeGame as unknown as { manifestJson?: string }).manifestJson;
  if (typeof existingManifest === 'string' && existingManifest.trim().length > 0) {
    return { manifestJson: existingManifest, gameMeta: activeGame };
  }

  const lookupKey = activeGame.id || activeGame.slug;
  if (!lookupKey) return { gameMeta: activeGame };

  try {
    const detail = await gamesApi.get(lookupKey, token);
    const versions = Array.isArray(detail.versions) ? detail.versions : [];
    const activeVersion =
      versions.find((v) => v.id === detail.game?.currentVersionId) ??
      versions.find((v) => v.status === 'published') ??
      versions[0];

    return {
      manifestJson: activeVersion?.manifestJson,
      gameMeta: { ...activeGame, ...(detail.game ?? {}) }
    };
  } catch {
    return { gameMeta: activeGame };
  }
}

export function mountPlayableWorldSession(params: {
  activeGame: GameSummary | null;
  token?: string | null;
  scene: THREE.Scene;
  engine: RuntimeEngine;
  runtime: GameRuntime;
  canvas: HTMLCanvasElement;
  followCamera: FollowCamera;
  physics: PhysicsWorld;
  onGameResolved: (meta: GameSummary) => void;
  onExperienceSettings?: (settings: ExperienceSettings) => void;
  onSpawn: (point: { x: number; y: number; z: number } | null) => void;
  onReady: () => void;
  onApplySettings: () => void;
}): MountedWorldHandle {
  const { activeGame, token, scene, engine, runtime, canvas, followCamera, physics, onGameResolved, onExperienceSettings, onSpawn, onReady, onApplySettings } = params;
  let attachment: WorldAttachment | null = null;
  let ready = false;
  let disposed = false;

  void resolvePlayableGameDetails(activeGame, token)
    .then(async ({ manifestJson, gameMeta }) => {
    if (disposed) return;
    if (gameMeta) onGameResolved(gameMeta);
    const current = await attachWorldAsync(scene, manifestJson, physics, { renderer: engine.getRenderer() ?? undefined });
    attachment = current;
    runtime.setAnimationBridge(current.animationBridge);
    const runtimeWithDeps = runtime as unknown as {
      deps?: { onTerrainUpdated?: (obj: import('../../engine/studio/types').StudioObject) => void };
    };
    if (runtimeWithDeps.deps && current.features) {
      const feat = current.features;
      runtimeWithDeps.deps.onTerrainUpdated = (obj) => feat.rebuildTerrain(obj);
    }
    runtime.setLightingBridge(current.environment, engine.getPostProcessingPipeline(), current.environmentState);
    runtime.setViewportCamera({
      getCamera: () => engine.getCamera(),
      getSize: () => ({ width: canvas.clientWidth || 800, height: canvas.clientHeight || 500 }),
      followCamera
    });
    onExperienceSettings?.(current.experienceSettings);
    runtime.sync(current.getObjects(), current.getBindings());
    onSpawn(current.immediateSpawn ?? null);

    current.ready
      .then((point) => {
        if (disposed) return;
        onExperienceSettings?.(current.experienceSettings);
        runtime.sync(current.getObjects(), current.getBindings());
        const code = resolveWorldScript(manifestJson, current.scriptCode);
        if (code) runtime.runWorldScript(code);
        onSpawn(point);
        ready = Boolean(point);
        onApplySettings();
        onReady();
      })
      .catch((error) => {
        if (!disposed) {
          console.warn('World loading failed', error);
          if (current.getObjects().length > 0 || current.update({ x: 0, y: 0, z: 0 })) {
            ready = true;
            const code = resolveWorldScript(manifestJson, current.scriptCode);
            if (code) runtime.runWorldScript(code);
          }
          onApplySettings();
          onReady();
        }
      });
  });

  return {
    update: (pos) => (attachment ? attachment.update(pos) : true),
    tick: (dt) => {
      attachment?.tick?.(dt);
      const cam = engine.getCamera();
      if (attachment?.environment && cam) {
        attachment.environment.update(dt, cam.position, followCamera.target);
      }
    },
    isReady: () => ready,
    syncRuntime: (rt) => { if (attachment && rt) rt.sync(attachment.getObjects(), attachment.getBindings()); },
    dispose: () => {
      disposed = true;
      attachment?.dispose();
      attachment = null;
    }
  };
}

export function usePlayerGameplayHotkeys(params: {
  isSettingsOpen: boolean;
  isChatOpen: boolean;
  canOpenChat?: boolean;
  onToggleTabRoster: () => void;
  onOpenChat: () => void;
}): void {
  const { isSettingsOpen, isChatOpen, canOpenChat = true, onToggleTabRoster, onOpenChat } = params;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isSettingsOpen) return;
      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) return;
      if (event.key === 'Tab') {
        event.preventDefault();
        onToggleTabRoster();
      } else if (event.key === '/' && canOpenChat && !isChatOpen) {
        event.preventDefault();
        onOpenChat();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSettingsOpen, isChatOpen, canOpenChat, onToggleTabRoster, onOpenChat]);
}
