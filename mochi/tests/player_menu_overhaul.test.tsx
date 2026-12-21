// Tests for the redesigned Esc Game Menu, categorized AudioBus, Studio-compatible Respawn, real roster & clean HUD

import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { I18nProvider } from '../src/i18n/context';
import { AudioBus, GameState, RuntimeWorld, respawnCharacterAtWorldSpawn, SessionConsole } from '../src/engine/runtime';
import { CharacterPhysicsController, PhysicsWorld, RigidBody } from '../src/engine/physics';
import { FollowCamera } from '../src/engine/camera/followCamera';
import { mergeRosterWithSelf } from '../src/components/player/useRoomRoster';
import { resolvePlayableGameDetails } from '../src/components/player/playWorldLoader';
import { gamesApi } from '../src/api/games';
import { PlayerSettingsModal } from '../src/components/player/PlayerSettingsModal';
import { PlayerStageOverlays } from '../src/components/player/PlayerStageOverlays';
import { PlayerChatDrawer } from '../src/components/player/PlayerChatDrawer';
import { PlayerLeaderboardOverlay } from '../src/components/player/PlayerLeaderboardOverlay';
import { DEFAULT_GAME_SETTINGS } from '../src/store/useGameSettingsStore';
import { INITIAL_PERF_SNAPSHOT } from '../src/components/player/viewportHelpers';
import { vi } from 'vitest';

const renderTh = (node: React.ReactElement) =>
  renderToStaticMarkup(<I18nProvider initialLocale="th">{node}</I18nProvider>);
const renderEn = (node: React.ReactElement) =>
  renderToStaticMarkup(<I18nProvider initialLocale="en">{node}</I18nProvider>);

describe('Player Menu Overhaul, AudioBus Categories & Studio Respawn', () => {
  beforeEach(() => {
    // Pure deterministic checks
  });

  it('supports sfx, music, ambient, ui buses with independent mute & spatial toggle on AudioBus', () => {
    const bus = new AudioBus();
    bus.setBusVolume('ambient', 0.4);
    bus.setBusVolume('ui', 0.55);
    bus.setBusMuted('music', true);
    bus.setSpatialEnabled(false);

    expect(bus.busVolume('ambient')).toBeCloseTo(0.4);
    expect(bus.busVolume('ui')).toBeCloseTo(0.55);
    expect(bus.isBusMuted('music')).toBe(true);
    expect(bus.isBusMuted('ambient')).toBe(false);
    expect(bus.isSpatialEnabled()).toBe(false);
  });

  it('respawns character genuinely at Studio SpawnLocation, zeros velocity, restores health, and snaps camera', () => {
    const scene = new THREE.Scene();
    const physics = new PhysicsWorld();
    const world = new RuntimeWorld(scene, physics, () => {});
    world.spawn({
      id: 'studio_spawn_1',
      name: 'Stage2Spawn',
      type: 'spawn',
      position: { x: 18, y: 6, z: -12 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 4, y: 0.4, z: 4 },
      color: '#22c55e',
      neutral: true
    });

    const body = new RigidBody({
      id: 'player_body',
      type: 'dynamic',
      position: { x: 0, y: -40, z: 0 },
      shape: { type: 'sphere', radius: 0.5 }
    });
    body.setVelocity(12, -28, -9);
    physics.addBody(body);

    const controller = new CharacterPhysicsController(body, physics);
    const followCamera = new FollowCamera();
    const state = new GameState();
    let hp = 15;
    let syncedPos = { x: 0, y: 0, z: 0 };

    const chosen = respawnCharacterAtWorldSpawn({
      world,
      controller,
      followCamera,
      player: {
        id: 'player_body',
        name: 'Tester',
        getPosition: () => controller.getPosition(),
        setPosition: (x, y, z) => body.setPosition(x, y, z),
        setVelocity: (x, y, z) => body.setVelocity(x, y, z),
        applyImpulse: () => {},
        respawn: () => controller.respawn(),
        damage: () => {},
        heal: () => {},
        getHealth: () => hp,
        setHealth: (v) => { hp = v; },
        getMaxHealth: () => 100
      },
      state,
      notifyMessage: 'Respawned at spawn location',
      onSyncVisual: (pos) => { syncedPos = { ...pos }; }
    });

    expect(chosen.x).toBe(18);
    expect(chosen.z).toBe(-12);
    expect(hp).toBe(100);
    expect(body.velocity).toEqual({ x: 0, y: 0, z: 0 });
    expect(syncedPos.x).toBe(18);
    expect(syncedPos.y).toBeCloseTo(chosen.y + 0.5, 3);
    expect(followCamera.target.x).toBe(18);
    expect(state.getSnapshot().notifications.some((n) => n.message === 'Respawned at spawn location')).toBe(true);
  });

  it('merges real room peers and omits hardcoded Astra/Lycan/Pete mock names', () => {
    expect(mergeRosterWithSelf([], null, { id: 'u1', username: 'seashyne' })).toEqual([]);
    const merged = mergeRosterWithSelf(
      [{ id: 'u2', username: 'kawaii_builder', joinedAt: 200 }],
      'u1',
      { id: 'u1', username: 'seashyne', displayName: 'Seashyne' }
    );
    expect(merged.map((p) => p.id)).toEqual(['u1', 'u2']);

    const chatHtml = renderEn(
      <PlayerChatDrawer roomId="room_test" isOpen onClose={() => {}} />
    );
    expect(chatHtml).not.toContain('Astra');
    expect(chatHtml).not.toContain('Lycan');
    expect(chatHtml).not.toContain('Pete');
  });

  it('renders Players, Audio Categories, Customize Theme Switcher, and Report tabs cleanly', () => {
    const baseProps = {
      isOpen: true,
      gameTitle: 'Neon Sky Obby',
      gameId: 'game_obby_01',
      roomId: 'room_1',
      creatorId: 'u_creator',
      creatorName: 'Maker',
      settings: DEFAULT_GAME_SETTINGS,
      isFullscreen: false,
      peers: [
        { id: 'u1', username: 'seashyne', joinedAt: 10 },
        { id: 'u_creator', username: 'Maker', joinedAt: 5 }
      ],
      selfId: 'u1',
      shard: 2,
      inviteUrl: 'https://tonnam.online/play/game_obby_01?shard=2',
      onClose: () => {},
      onUpdateSettings: () => {},
      onSetQualityLevel: () => {},
      onResetDefaults: () => {},
      onToggleFullscreen: () => {},
      onRestartScene: () => {},
      onLeaveGame: () => {}
    };

    const playersHtml = renderTh(<PlayerSettingsModal {...baseProps} initialTab="players" />);
    expect(playersHtml).toContain('รายชื่อผู้เล่นในแมพ');
    expect(playersHtml).toContain('Maker');
    expect(playersHtml).toContain('ผู้สร้างแมพ');
    expect(playersHtml).toContain('#2');
    expect(playersHtml).toContain('เกิดใหม่');

    const audioHtml = renderTh(<PlayerSettingsModal {...baseProps} initialTab="audio" />);
    expect(audioHtml).toContain('เสียงบรรยากาศ');
    expect(audioHtml).toContain('เสียงระบบ');
    expect(audioHtml).toContain('ระบบเสียง 3 มิติ');
    expect(audioHtml).toContain('อุปกรณ์เสียงที่เชื่อมต่อ');
    expect(audioHtml).toContain('ทดสอบไมค์');

    const customizeHtml = renderEn(<PlayerSettingsModal {...baseProps} initialTab="customize" />);
    expect(customizeHtml).toContain('In-Game Theme Pack');
    expect(customizeHtml).toContain('HUD Scale');
    expect(customizeHtml).toContain('Show Developer Output Console');

    const reportHtml = renderTh(<PlayerSettingsModal {...baseProps} initialTab="report" />);
    expect(reportHtml).toContain('ส่งรายงานผู้เล่นหรือปัญหาแมพ');
    expect(reportHtml).toContain('Maker');
  });

  it('keeps PlayerStageOverlays free of developer console and bottom input pill unless opted in', () => {
    const consoleSession = new SessionConsole();
    const cleanHtml = renderEn(
      <PlayerStageOverlays
        roomId="r1"
        showTouchPad={false}
        showPerfStats={false}
        showControlHints={false}
        showDevConsole={false}
        perfStats={INITIAL_PERF_SNAPSHOT}
        hudState={null}
        consoleSession={consoleSession}
        roomClient={null}
        isChatOpen={false}
        activeInputSummary="Idle"
        onCloseChat={() => {}}
        onVirtualMove={() => {}}
        onVirtualAction={() => {}}
      />
    );
    expect(cleanHtml).not.toContain('Game Output');
    expect(cleanHtml).not.toContain('Input Controller');
    expect(cleanHtml).not.toContain('Instance #');

    const optedInHtml = renderEn(
      <PlayerStageOverlays
        roomId="r1"
        showTouchPad={false}
        showPerfStats={false}
        showControlHints
        showDevConsole
        perfStats={INITIAL_PERF_SNAPSHOT}
        hudState={null}
        consoleSession={consoleSession}
        roomClient={null}
        isChatOpen={false}
        activeInputSummary="Idle"
        onCloseChat={() => {}}
        onVirtualMove={() => {}}
        onVirtualAction={() => {}}
      />
    );
    expect(optedInHtml).toContain('Game Output');
    expect(optedInHtml).toContain('Input Controller');
  });

  it('fetches full game manifest from API instead of falling back to starter mock', async () => {
    const spy = vi.spyOn(gamesApi, 'get').mockResolvedValueOnce({
      game: {
        id: 'game_arena_03',
        slug: 'cyber-drift-arena',
        title: 'Cyber Drift 3D',
        description: 'Drift',
        creatorId: 'usr_admin_master_001',
        thumbnailUrl: null,
        status: 'published',
        currentVersionId: 'ver_1',
        playCount: 100,
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01'
      },
      versions: [
        {
          id: 'ver_1',
          gameId: 'game_arena_03',
          versionNumber: '1.1.0',
          changelog: null,
          bundleUrl: 'https://tonnam.online/games/cyber-drift-arena',
          manifestJson: '{"title":"Cyber Drift 3D","objects":[{"id":"drift_grid","name":"Starting Grid","type":"spawn"}]}',
          status: 'published',
          publishedAt: '2026-01-01',
          createdAt: '2026-01-01'
        }
      ]
    });

    const resolved = await resolvePlayableGameDetails({
      id: 'game_arena_03',
      slug: 'cyber-drift-arena',
      title: 'Cyber Drift 3D',
      description: null,
      creatorId: 'usr_admin_master_001',
      thumbnailUrl: null,
      status: 'published',
      playCount: 100,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01'
    });

    expect(spy.mock.calls[0][0]).toBe('game_arena_03');
    expect(resolved.manifestJson).toContain('Starting Grid');
    spy.mockRestore();
  });

  it('renders top-left translucent chat & Tab player leaderboard overlay cleanly', () => {
    const chatHtml = renderTh(<PlayerChatDrawer roomId="r1" isOpen onClose={() => {}} />);
    expect(chatHtml).toContain('start-3');
    expect(chatHtml).toContain('top-14');

    const tabHtml = renderEn(
      <PlayerLeaderboardOverlay
        isOpen
        peers={[
          { id: 'u1', username: 'Cyber Tester', joinedAt: 1 },
          { id: 'u2', username: 'CreatorPro', joinedAt: 2 }
        ]}
        selfId="u1"
        creatorId="u2"
        mutedPeerIds={new Set()}
        onClose={() => {}}
        onToggleMutePeer={() => {}}
        onReportPeer={() => {}}
      />
    );
    expect(tabHtml).toContain('end-3');
    expect(tabHtml).toContain('TAB');
    expect(tabHtml).toContain('Cyber Tester');
    expect(tabHtml).toContain('CreatorPro');
  });
});
