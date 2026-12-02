// Comprehensive verification for per-Experience Settings (data model, live
// Playtest physics/avatar/camera runtime wiring, `.mochi` archive round-trip,
// published manifest serialization, and 2-pane ExperienceSettingsModal UI).

import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import {
  DEFAULT_EXPERIENCE_SETTINGS,
  EXPERIENCE_PHYSICS_PRESETS,
  normalizeExperienceSettings
} from '../src/engine/studio/experienceSettings';
import { CharacterPhysicsController, PhysicsWorld, RigidBody } from '../src/engine/physics';
import { FollowCamera } from '../src/engine/camera/followCamera';
import { applyExperienceSettingsToRuntime } from '../src/engine/runtime/playtestHelpers';
import { parseStudioArchiveJson } from '../src/pages/studio/studioArchiveIo';
import { buildPublishManifest } from '../src/engine/package/publishWorld';
import { ExperienceSettingsModal } from '../src/components/studio/shell/ExperienceSettingsModal';
import { StudioRibbon } from '../src/components/studio/shell/StudioRibbon';
import { STARTER_ENVIRONMENT } from '../src/engine/environment/environmentTypes';
import { part, ribbonActions } from './shellFixtures';

describe('Experience Settings (per-experience configuration & live runtime)', () => {
  it('normalizes and clamps ExperienceSettings fields safely', () => {
    const clean = normalizeExperienceSettings({
      genre: 'Obby & Parkour',
      playability: 'friends',
      maxPlayers: 999,
      gravity: 1,
      walkSpeed: 50,
      jumpPower: 2,
      avatarScale: 5,
      cameraMode: 'lock_first_person',
      cameraMinZoom: 8,
      cameraMaxZoom: 4,
      paidAccessEnabled: true,
      paidAccessPrice: 120
    });
    expect(clean.genre).toBe('Obby & Parkour');
    expect(clean.playability).toBe('friends');
    expect(clean.maxPlayers).toBe(60);
    expect(clean.gravity).toBe(4);
    expect(clean.walkSpeed).toBe(24);
    expect(clean.jumpPower).toBe(4);
    expect(clean.avatarScale).toBe(2);
    expect(clean.cameraMode).toBe('lock_first_person');
    expect(clean.cameraMaxZoom).toBeGreaterThanOrEqual(clean.cameraMinZoom + 1);
    expect(clean.paidAccessPrice).toBe(120);
  });

  it('applies gravity, jump power, avatar scale, and camera zoom live to runtime', () => {
    const physics = new PhysicsWorld();
    const body = physics.addBody(new RigidBody({
      id: 'p1',
      type: 'dynamic',
      position: { x: 0, y: 2, z: 0 },
      shape: { type: 'sphere', radius: 0.5 }
    }));
    const controller = new CharacterPhysicsController(body, physics);
    const followCamera = new FollowCamera();
    const avatarRoot = new THREE.Group();

    const moon = EXPERIENCE_PHYSICS_PRESETS.find((p) => p.id === 'low_gravity')!;
    const settings = normalizeExperienceSettings({
      ...moon.patch,
      avatarScale: 1.5,
      cameraMode: 'classic',
      cameraMinZoom: 3.5,
      cameraMaxZoom: 40
    });

    applyExperienceSettingsToRuntime({ settings, physics, controller, followCamera, avatarRoot });
    expect(physics.gravity.y).toBeCloseTo(-6.5, 4);
    expect(controller.getJumpVelocity()).toBeCloseTo(10.0, 4);
    expect(avatarRoot.scale.x).toBeCloseTo(0.75 * 1.5, 4);
    expect(followCamera.minRadius).toBe(3.5);
    expect(followCamera.maxRadius).toBe(40);

    applyExperienceSettingsToRuntime({
      settings: normalizeExperienceSettings({ cameraMode: 'lock_first_person' }),
      physics,
      controller,
      followCamera
    });
    expect(followCamera.maxRadius).toBeLessThanOrEqual(0.8);
  });

  it('persists experienceSettings across `.mochi` archives and published manifests', async () => {
    const custom = normalizeExperienceSettings({
      genre: 'Adventure',
      gravity: 9.8,
      maxPlayers: 30,
      voiceChatEnabled: true
    });

    const parsed = parseStudioArchiveJson(JSON.stringify({
      title: 'Island Quest',
      slug: 'island-quest',
      versionNumber: '1.1.0',
      description: 'Open world adventure',
      objects: [part()],
      scriptCode: '',
      environment: STARTER_ENVIRONMENT,
      experienceSettings: custom
    }));
    expect(parsed?.experienceSettings?.genre).toBe('Adventure');
    expect(parsed?.experienceSettings?.gravity).toBe(9.8);
    expect(parsed?.experienceSettings?.maxPlayers).toBe(30);
    expect(parsed?.experienceSettings?.voiceChatEnabled).toBe(true);

    const manifestRaw = await buildPublishManifest({
      title: 'Island Quest',
      version: '1.1.0',
      objects: [part()],
      environment: STARTER_ENVIRONMENT,
      experienceSettings: custom
    });
    const manifest = JSON.parse(manifestRaw) as { experienceSettings?: { genre: string; gravity: number } };
    expect(manifest.experienceSettings?.genre).toBe('Adventure');
    expect(manifest.experienceSettings?.gravity).toBe(9.8);
  });

  it('renders ExperienceSettingsModal with all 6 categories and Home Ribbon Game Settings button', () => {
    const html = renderToString(
      <ExperienceSettingsModal
        open
        onClose={vi.fn()}
        title="Sky Obby"
        slug="sky-obby"
        versionNumber="1.0.0"
        description="Jump across clouds"
        settings={DEFAULT_EXPERIENCE_SETTINGS}
        onUpdateMeta={vi.fn()}
        onChange={vi.fn()}
        onReset={vi.fn()}
      />
    );
    expect(html).toContain('<dialog');
    expect(html).toContain('closedby="any"');
    expect(html).toContain('Experience Settings');
    ['basic', 'permissions', 'world', 'avatar', 'security', 'monetization'].forEach((id) => {
      expect(html).toContain(`data-testid="exp-settings-tab-${id}"`);
    });
    expect(html).toContain('Playable Devices');

    const ribbonHtml = renderToString(
      <StudioRibbon
        activeTab="home"
        onTab={vi.fn()}
        actions={ribbonActions({ onOpenExperienceSettings: vi.fn() })}
      />
    );
    expect(ribbonHtml).toContain('data-testid="studio-ribbon-game-settings"');
    expect(ribbonHtml).toContain('Game Settings');
  });
});
