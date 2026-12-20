// One rig contract: canonical bones, one target translator for all surfaces.

import { describe, it, expect } from 'vitest';
import { RIG_BONES, canonicalBone, remapClipToSurface, targetForBone } from '../src/engine/avatar/rigContract';
import { validateClip, type MochiAnimationClip } from '../src/engine/animation/clip';

const CLIP: MochiAnimationClip = {
  id: 'clip_mixed',
  name: 'Mixed targets',
  duration: 1,
  loop: true,
  tracks: [
    { target: 'root', keyframes: [{ time: 0, position: { x: 0, y: 0, z: 0 } }] },
    { target: 'leftArm', keyframes: [{ time: 0, rotation: { x: 0, y: 0, z: 0 } }] },
    { target: 'avatar/head', keyframes: [{ time: 0, rotation: { x: 0, y: 0, z: 0 } }] },
    { target: 'bp_guard_0/avatar_right_leg', keyframes: [{ time: 0, rotation: { x: 0, y: 0, z: 0 } }] }
  ]
};

describe('rig contract', () => {
  it('declares one canonical skeleton', () => {
    expect(RIG_BONES).toEqual(['root', 'torso', 'head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg']);
  });

  it('recognises every target form used by the product', () => {
    expect(canonicalBone('leftArm')).toBe('leftArm');
    expect(canonicalBone('avatar/leftArm')).toBe('leftArm');
    expect(canonicalBone('avatar_left_arm')).toBe('leftArm');
    expect(canonicalBone('bp_guard_0/avatar_left_arm')).toBe('leftArm');
    expect(canonicalBone('avatar_head')).toBe('head');
    expect(canonicalBone('root')).toBe('root');
    expect(canonicalBone('bp_guard_0', 'bp_guard_0')).toBe('root');
    expect(canonicalBone('unknown_part')).toBeNull();
  });

  it('translates one bone to each surface target', () => {
    expect(targetForBone('glb', 'leftArm')).toBe('leftArm');
    expect(targetForBone('player', 'leftArm')).toBe('avatar/leftArm');
    expect(targetForBone('studio', 'leftArm', 'bp_guard_0')).toBe('bp_guard_0/avatar_left_arm');
    expect(targetForBone('studio', 'root', 'bp_guard_0')).toBe('bp_guard_0');
    expect(targetForBone('player', 'root')).toBe('root');
    expect(() => targetForBone('studio', 'head')).toThrow(/object id/);
  });

  it('normalises mixed targets onto one surface and keeps the clip valid', () => {
    const studio = remapClipToSurface(CLIP, 'studio', 'bp_guard_0');
    expect(studio.tracks.map((track) => track.target)).toEqual([
      'bp_guard_0', 'bp_guard_0/avatar_left_arm', 'bp_guard_0/avatar_head', 'bp_guard_0/avatar_right_leg'
    ]);
    expect(validateClip(studio)).toEqual([]);
    const glb = remapClipToSurface(studio, 'glb', 'bp_guard_0');
    expect(glb.tracks.map((track) => track.target)).toEqual(['root', 'leftArm', 'head', 'rightLeg']);
    expect(validateClip(glb)).toEqual([]);
  });
});
