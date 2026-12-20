// The shared R6 animation library: six retargetable clips shipped as separate
// JSON and mesh-free GLB files under public/animations.

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { validateClip, type MochiAnimationClip } from '../src/engine/animation/clip';
import { remapR6Clip, toAvatarEmoteClip } from '../src/engine/animation/r6Library';

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'public', 'animations');
const IDS = ['anim_idle', 'anim_walk', 'anim_run', 'anim_jump', 'anim_sit', 'anim_crawl'];
const BONES = ['root', 'torso', 'head', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];

describe('Mochi R6 animation library', () => {
  it('ships six validated clips that target only the shared bone names', () => {
    const library = JSON.parse(fs.readFileSync(path.join(DIR, 'mochi-animations.json'), 'utf8')) as Record<string, MochiAnimationClip>;
    expect(Object.keys(library).sort()).toEqual([...IDS].sort());
    for (const id of IDS) {
      const clip = library[id];
      expect(validateClip(clip), `${id} failed clip validation`).toEqual([]);
      expect(clip.id).toBe(id);
      expect(clip.duration).toBeGreaterThan(0);
      expect(clip.tracks.length).toBeGreaterThan(0);
      for (const track of clip.tracks) expect(BONES).toContain(track.target);
      const standalone = JSON.parse(fs.readFileSync(path.join(DIR, `${id}.json`), 'utf8')) as MochiAnimationClip;
      expect(standalone).toEqual(clip);
    }
  });

  it('exports each clip as a mesh-free GLB with one action', () => {
    for (const id of IDS) {
      const buffer = fs.readFileSync(path.join(DIR, `${id}.glb`));
      expect(buffer.toString('utf8', 0, 4)).toBe('glTF');
      const jsonLength = buffer.readUInt32LE(12);
      const gltf = JSON.parse(buffer.toString('utf8', 20, 20 + jsonLength)) as {
        animations?: unknown[];
        meshes?: unknown[];
        nodes: Array<{ name?: string }>;
      };
      expect(gltf.animations, `${id} action count`).toHaveLength(1);
      expect(gltf.meshes ?? [], `${id} must not carry a mesh`).toHaveLength(0);
      expect(gltf.nodes.some((node) => node.name === 'MochiR6Rig')).toBe(true);
    }
  });

  it('exposes locomotion and interaction poses with sane loop flags', () => {
    const library = JSON.parse(fs.readFileSync(path.join(DIR, 'mochi-animations.json'), 'utf8')) as Record<string, MochiAnimationClip>;
    expect(library.anim_idle.loop).toBe(true);
    expect(library.anim_walk.loop).toBe(true);
    expect(library.anim_run.loop).toBe(true);
    expect(library.anim_crawl.loop).toBe(true);
    expect(library.anim_jump.loop).toBe(false);
    expect(library.anim_sit.loop).toBe(false);
    expect(library.anim_run.duration).toBeLessThan(library.anim_walk.duration);
  });

  it('remaps the library onto a Studio character rig', () => {
    const library = JSON.parse(fs.readFileSync(path.join(DIR, 'mochi-animations.json'), 'utf8')) as Record<string, MochiAnimationClip>;
    const clip = remapR6Clip(library.anim_walk, 'bp_guard_0');
    expect(clip.id).toBe('anim_walk_bp_guard_0');
    expect(validateClip(clip)).toEqual([]);
    expect(clip.tracks.map((track) => track.target)).toEqual(
      expect.arrayContaining(['bp_guard_0/avatar_left_arm', 'bp_guard_0/avatar_right_leg', 'bp_guard_0/avatar_torso'])
    );
    expect(clip.tracks.some((track) => track.target.startsWith('leftArm'))).toBe(false);
  });

  it('remaps a clip onto the player avatar emote targets', () => {
    const library = JSON.parse(fs.readFileSync(path.join(DIR, 'mochi-animations.json'), 'utf8')) as Record<string, MochiAnimationClip>;
    const clip = toAvatarEmoteClip(library.anim_run);
    expect(validateClip(clip)).toEqual([]);
    expect(clip.tracks.map((track) => track.target)).toContain('avatar/leftArm');
    expect(clip.tracks.map((track) => track.target)).toContain('avatar/rightLeg');
  });
});
