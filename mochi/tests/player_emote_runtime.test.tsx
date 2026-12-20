// Pack-owned emotes must appear in the wheel and drive the live avatar rig.

import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import { buildHumanoidAvatar } from '../src/engine/avatar/avatarBuilder';
import type { MochiAnimationClip } from '../src/engine/animation/clip';
import type { AvatarAssetDescriptor } from '../src/api/avatarAssetsTypes';
import { buildPlayerEmotes, emoteLabel } from '../src/components/player/playerEmotes';
import { stepPlayerFrame } from '../src/components/player/playerFrameStep';
import { EmoteWheelOverlay } from '../src/components/player/EmoteWheelOverlay';
import type { MultiplayerManager } from '../src/engine/multiplayerManager';
import { EMPTY_INPUT, makePlayerRig } from './experienceSettingsRuntimeHelpers';

function descriptor(id: string, style: string, name?: string, status: AvatarAssetDescriptor['status'] = 'active'): AvatarAssetDescriptor {
  return {
    assetId: id, name: name ?? null, accessId: null, slot: 'emote', kind: 'emote',
    versionHash: 'primitive', status,
    render: { type: 'primitive', style, color: '#9fb0ca' }, reason: null
  };
}

const clip: MochiAnimationClip = {
  id: 'anim_walk', name: 'Walk', duration: 1.2, loop: true,
  tracks: [{
    target: 'leftArm',
    keyframes: [
      { time: 0, rotation: { x: 0, y: 0, z: 0 } },
      { time: 1.2, rotation: { x: 1, y: 0, z: 0 } }
    ]
  }]
};

describe('player emote catalog', () => {
  it('maps real descriptors to procedural and keyframed motions', async () => {
    const loadLibrary = vi.fn(async () => [clip]);
    const toPlayerClip = (entry: MochiAnimationClip): MochiAnimationClip => ({
      ...entry, tracks: entry.tracks.map((track) => ({ ...track, target: `avatar/${track.target}` }))
    });
    const entries = await buildPlayerEmotes([
      descriptor('emote_wave_test', 'wave', 'Happy Wave'),
      descriptor('emote_walk_test', 'walk'),
      descriptor('emote_blocked', 'spin', 'Blocked', 'blocked'),
      descriptor('emote_delisted', 'cheer', 'Old Cheer', 'delisted'),
      descriptor('emote_unknown', 'nonsense')
    ], { loadLibrary, toPlayerClip });

    expect(loadLibrary).toHaveBeenCalledTimes(1);
    expect(entries).toHaveLength(3);
    expect(entries[0]).toMatchObject({ id: 'emote_wave_test', label: 'Happy Wave', motionId: 'emote_wave', durationSec: 2 });
    expect(entries[1]).toMatchObject({ id: 'emote_walk_test', label: 'Walk Test', motionId: 'anim_walk', durationSec: 1.2 });
    expect(entries[1].clips?.[0].tracks[0].target).toBe('avatar/leftArm');
    expect(entries[2]).toMatchObject({ id: 'emote_delisted', label: 'Old Cheer', motionId: 'emote_cheer' });
    expect(emoteLabel(descriptor('emote_spin_test', 'spin'))).toBe('Spin Test');
  });

  it('never fetches the library when no clip-backed emote is equipped', async () => {
    const loadLibrary = vi.fn(async () => [clip]);
    expect(await buildPlayerEmotes([], { loadLibrary, toPlayerClip: (entry) => entry })).toEqual([]);
    expect(loadLibrary).not.toHaveBeenCalled();
  });
});

describe('emote wheel', () => {
  it('shows pack-owned emotes alongside starters without inventing rows', () => {
    const html = renderToString(
      <EmoteWheelOverlay isOpen activeEmoteId={null} onTriggerEmote={vi.fn()} onClose={vi.fn()}
        customEmotes={[{ id: 'emote_wave_test', label: 'Happy Wave' }, { id: 'emote_wave', label: 'Duplicate' }]} />
    );
    expect(html).toContain('data-testid="emote-option-emote_wave_test"');
    expect(html).toContain('Happy Wave');
    expect(html.match(/emote-option-emote_wave"/g)).toHaveLength(1);
    const empty = renderToString(
      <EmoteWheelOverlay isOpen activeEmoteId={null} onTriggerEmote={vi.fn()} onClose={vi.fn()} />
    );
    expect(empty).not.toContain('emote-option-emote_wave_test');
  });
});

describe('emote frame step', () => {
  const context = (emote: { current: { id: string; elapsed: number; durationSec: number } | null }) => {
    const rig = makePlayerRig(2);
    const avatar = buildHumanoidAvatar();
    return {
      avatar,
      walk: vi.spyOn(avatar, 'stepWalkCycle'),
      jump: vi.spyOn(avatar, 'setJumpPose'),
      args: {
        state: EMPTY_INPUT, dt: 0.05, worldReady: true, worldUpdate: () => true,
        playerBody: rig.body, controller: rig.controller, followCamera: rig.followCamera,
        avatar, localPos: new THREE.Vector3(),
        multiplayer: { updateLocalPlayer: vi.fn() } as unknown as MultiplayerManager,
        runtime: null, pausedVelocity: null, emote
      }
    };
  };

  it('plays the emote instead of the walk cycle and clears it when finished', () => {
    const emote = { current: { id: 'emote_wave', elapsed: 0, durationSec: 2 } };
    const fx = context(emote);
    stepPlayerFrame(fx.args);
    expect(fx.walk).not.toHaveBeenCalled();
    expect(fx.avatar.parts.rightArm.rotation.x).toBeLessThan(-1);
    expect(emote.current?.elapsed).toBeCloseTo(0.05);

    emote.current.elapsed = 2.1;
    stepPlayerFrame(fx.args);
    expect(emote.current).toBeNull();
    expect(fx.walk.mock.calls.length + fx.jump.mock.calls.length).toBeGreaterThan(0);
  });
});
