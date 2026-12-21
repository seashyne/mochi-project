// Body part renderer: one part swaps at a time, clothing and pivots survive.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import { buildHumanoidAvatar, type HumanoidAvatarInstance, type HumanoidPart } from '../src/engine/avatar/avatarBuilder';
import { clearBodyPart, setBodyPart } from '../src/engine/avatar/bodyPartRenderer';
import { applyAppearance } from '../src/engine/avatar/assetRenderer';
import type { AvatarAssetDescriptor } from '../src/api/avatarAssetsTypes';

vi.mock('../src/engine/assets/modelLoader', () => ({
  loadModelAsset: vi.fn(async () => new THREE.Group()),
  mountModel: vi.fn(() => () => undefined)
}));

function baseMesh(avatar: HumanoidAvatarInstance, part: HumanoidPart): THREE.Mesh {
  return avatar.parts[part].children.find((child) => (child as THREE.Mesh).isMesh) as THREE.Mesh;
}

describe('body part renderer', () => {
  let avatar: HumanoidAvatarInstance;

  beforeEach(() => { avatar = buildHumanoidAvatar(); });
  afterEach(() => { avatar.dispose(); vi.clearAllMocks(); });

  it('hides one procedural mesh, mounts the GLB and restores on clear', async () => {
    const head = baseMesh(avatar, 'head');
    const arm = baseMesh(avatar, 'leftArm');
    expect(head.visible).toBe(true);
    setBodyPart(avatar, 'head', 'https://assets.test/head.glb');
    expect(head.visible).toBe(false);
    expect(avatar.parts.head.getObjectByName('explorer_smile')?.visible).toBe(false);
    expect(arm.visible).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(avatar.parts.head.children).toHaveLength(3); // base mesh + expression + mounted part
    clearBodyPart(avatar, 'head');
    expect(avatar.parts.head.getObjectByName('explorer_smile')?.visible).toBe(true);
    expect(head.visible).toBe(true);
    expect(avatar.parts.head.children).toHaveLength(2);
  });

  it('is idempotent for the same asset and cancels a stale load', async () => {
    setBodyPart(avatar, 'rightLeg', 'https://assets.test/a.glb');
    setBodyPart(avatar, 'rightLeg', 'https://assets.test/a.glb');
    expect(avatar.parts.rightLeg.children).toHaveLength(1);
    setBodyPart(avatar, 'rightLeg', 'https://assets.test/b.glb');
    setBodyPart(avatar, 'rightLeg', null);
    await Promise.resolve();
    await Promise.resolve();
    expect(baseMesh(avatar, 'rightLeg').visible).toBe(true);
    expect(avatar.parts.rightLeg.children).toHaveLength(1);
  });

  it('renders registry body part descriptors through applyAppearance', () => {
    const descriptor: AvatarAssetDescriptor = {
      assetId: 'part_head_test', accessId: 'acc_test', slot: 'head', kind: 'bodyPart',
      versionHash: null, status: 'active', reason: null,
      render: { type: 'glb', url: 'https://assets.test/head.glb', bounds: [1, 1, 1] }
    };
    const head = baseMesh(avatar, 'head');
    const layers = applyAppearance(avatar, [descriptor]);
    expect(head.visible).toBe(false);
    expect(avatar.parts.head.getObjectByName('explorer_smile')?.visible).toBe(false);
    layers.dispose();
    expect(head.visible).toBe(true);
  });

  it('clears mounted parts when the avatar is disposed', () => {
    setBodyPart(avatar, 'torso', 'https://assets.test/torso.glb');
    expect(baseMesh(avatar, 'torso').visible).toBe(false);
    avatar.dispose();
    expect(baseMesh(avatar, 'torso').visible).toBe(true);
  });
});
