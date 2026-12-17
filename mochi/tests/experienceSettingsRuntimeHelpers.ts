import React from 'react';
import { expect } from 'vitest';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import { I18nProvider } from '../src/i18n/context';
import { CharacterPhysicsController, PhysicsWorld, RigidBody } from '../src/engine/physics';
import { FollowCamera } from '../src/engine/camera/followCamera';
import { FloatingPlayerHud } from '../src/components/player/FloatingPlayerHud';
import { PlayerStageOverlays } from '../src/components/player/PlayerStageOverlays';
import { PlayerControlsPanel } from '../src/components/player/PlayerControlsPanel';
import { PlayerAudioDevicesCard } from '../src/components/player/PlayerAudioDevicesCard';
import { DEFAULT_GAME_SETTINGS } from '../src/store/useGameSettingsStore';
import { INITIAL_PERF_SNAPSHOT } from '../src/components/player/viewportHelpers';
import { SessionConsole } from '../src/engine/runtime/sessionConsole';
import type { RuntimePlayerHandle } from '../src/engine/runtime/types';

export const renderEn = (node: React.ReactElement): string =>
  renderToString(React.createElement(I18nProvider, { initialLocale: 'en', children: node }));

export const EMPTY_INPUT = {
  axes: { x: 1, y: 0 },
  actions: { jump: false, sprint: false, pause: false },
  pointer: { isDown: false, isLocked: false, x: 0, y: 0, dx: 0, dy: 0, wheelDelta: 0 }
};

export function makePlayerRig(y = 2) {
  const physics = new PhysicsWorld();
  physics.useWasmBroadphase = false;
  const body = physics.addBody(
    new RigidBody({
      id: 'p1',
      type: 'dynamic',
      position: { x: 0, y, z: 0 },
      shape: { type: 'sphere', radius: 0.5 }
    })
  );
  const controller = new CharacterPhysicsController(body, physics);
  return { physics, body, controller, followCamera: new FollowCamera(), avatarRoot: new THREE.Group() };
}

export function makeFakePlayerHandle(): RuntimePlayerHandle {
  return {
    id: 'p1',
    name: 'Tester',
    getPosition: () => ({ x: 0, y: 2, z: 0 }),
    setPosition: () => {},
    setVelocity: () => {},
    applyImpulse: () => {},
    respawn: () => {},
    damage: () => {},
    heal: () => {},
    getHealth: () => 100,
    setHealth: () => {},
    getMaxHealth: () => 100
  };
}

export function assertPlayerUiGating(): void {
  const baseHud = {
    title: 'T',
    description: '',
    isPaused: false,
    isFullscreen: false,
    isChatOpen: false,
    isMenuOpen: false,
    isSettingsOpen: false,
    isTouchPadVisible: false,
    pauseLabel: 'Pause',
    resumeLabel: 'Resume',
    resetLabel: 'Reset',
    onTogglePause: () => {},
    onRestart: () => {},
    onToggleFullscreen: () => {},
    onToggleChat: () => {},
    onToggleMicMute: () => {},
    onToggleShiftLock: () => {}
  };
  const hudShown = renderEn(
    React.createElement(FloatingPlayerHud, {
      ...baseHud,
      allowShiftLock: true,
      classicChatEnabled: true,
      voiceChatEnabled: true
    })
  );
  expect(hudShown).toContain('aria-label="Shift-Lock Aim"');
  expect(hudShown).toContain('aria-label="Messages"');
  expect(hudShown).toContain('aria-label="Mic Muted"');
  const hudHidden = renderEn(
    React.createElement(FloatingPlayerHud, {
      ...baseHud,
      allowShiftLock: false,
      classicChatEnabled: false,
      voiceChatEnabled: false
    })
  );
  expect(hudHidden).not.toContain('aria-label="Shift-Lock Aim"');
  expect(hudHidden).not.toContain('aria-label="Messages"');
  expect(hudHidden).not.toContain('aria-label="Mic Muted"');

  const overlaysBase = {
    roomId: 'r1',
    showTouchPad: false,
    showPerfStats: false,
    perfStats: INITIAL_PERF_SNAPSHOT,
    hudState: null,
    cameraLockMode: 'shift_lock' as const,
    consoleSession: new SessionConsole(),
    roomClient: null,
    isChatOpen: true,
    activeInputSummary: 'Ready',
    onCloseChat: () => {},
    onVirtualMove: () => {},
    onVirtualAction: () => {}
  };
  const overlaysGated = renderEn(
    React.createElement(PlayerStageOverlays, {
      ...overlaysBase,
      allowShiftLock: false,
      classicChatEnabled: false
    })
  );
  expect(overlaysGated).not.toContain('aria-label="Messages"');
  expect(overlaysGated).not.toContain('w-2.5 h-2.5 rounded-full border-2');
  const overlaysShown = renderEn(
    React.createElement(PlayerStageOverlays, {
      ...overlaysBase,
      allowShiftLock: true,
      classicChatEnabled: true
    })
  );
  expect(overlaysShown).toContain('aria-label="Messages"');
  expect(overlaysShown).toContain('w-2.5 h-2.5 rounded-full border-2');

  expect(
    renderEn(
      React.createElement(PlayerControlsPanel, {
        settings: DEFAULT_GAME_SETTINGS,
        allowShiftLock: false,
        onUpdate: () => {},
        onResetDefaults: () => {}
      })
    )
  ).not.toContain('mochi-ctrl-shift-lock');
  expect(
    renderEn(
      React.createElement(PlayerControlsPanel, {
        settings: DEFAULT_GAME_SETTINGS,
        allowShiftLock: true,
        onUpdate: () => {},
        onResetDefaults: () => {}
      })
    )
  ).toContain('mochi-ctrl-shift-lock');

  const audioDisabled = renderEn(
    React.createElement(PlayerAudioDevicesCard, {
      settings: { ...DEFAULT_GAME_SETTINGS, micMuted: false },
      voiceChatEnabled: false,
      onUpdate: () => {}
    })
  );
  expect(audioDisabled).toMatch(/<select[^>]*id="[^"]*-mic"[^>]*disabled=""/);
  expect(audioDisabled).toMatch(/<button[^>]*disabled=""[^>]*>.*Mute Mic/);
  expect(audioDisabled).toMatch(/<button[^>]*disabled=""[^>]*>.*Test Mic/);

  const audioEnabled = renderEn(
    React.createElement(PlayerAudioDevicesCard, {
      settings: { ...DEFAULT_GAME_SETTINGS, micMuted: false },
      voiceChatEnabled: true,
      onUpdate: () => {}
    })
  );
  expect(audioEnabled).not.toMatch(/<select[^>]*id="[^"]*-mic"[^>]*disabled=""/);
}
