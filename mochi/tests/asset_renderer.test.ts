// Registry descriptors attach to the correct rig frames and clean up after themselves.

import { describe, it, expect, vi } from 'vitest';
import { buildHumanoidAvatar } from '../src/engine/avatar/avatarBuilder';
import { applyAppearance } from '../src/engine/avatar/assetRenderer';
import type { AvatarAssetDescriptor } from '../src/api/avatarAssetsTypes';

const cancelMount = vi.fn();
const mountModel = vi.fn(() => cancelMount);
vi.mock('../src/engine/assets/modelLoader', () => ({ mountModel: (...args: unknown[]) => mountModel(...args) }));

function primitive(id: string, slot: string, style: string): AvatarAssetDescriptor {
  return {
    assetId: id, accessId: null, slot, kind: slot, versionHash: 'primitive',
    status: 'active', render: { type: 'primitive', style, color: '#fbbf24' }, reason: null
  };
}

function glb(id: string, slot: string): AvatarAssetDescriptor {
  return {
    assetId: id, accessId: 'acc_0123456789abcdef0123', slot, kind: slot, versionHash: 'sha256:x',
    status: 'active', render: { type: 'glb', url: 'https://access-assets.tonnam.online/api/v1/assets/file/model.glb', bounds: [1, 1, 1] },
    reason: null
  };
}

describe('appearance asset renderer', () => {
  it('attaches primitive layers to their rig frames and disposes them', () => {
    const avatar = buildHumanoidAvatar();
    const layers = applyAppearance(avatar, [
      primitive('hat_crown_royal', 'hat', 'crown'),
      primitive('pants_cargo', 'pants', 'cargo')
    ]);
    expect(avatar.parts.head.getObjectByName('avatar_hat')).toBeDefined();
    expect(avatar.parts.leftLeg.getObjectByName('avatar_pants')).toBeDefined();
    expect(avatar.parts.rightLeg.getObjectByName('avatar_pants')).toBeDefined();

    layers.dispose();
    expect(avatar.parts.head.getObjectByName('avatar_hat')).toBeUndefined();
    expect(avatar.parts.leftLeg.getObjectByName('avatar_pants')).toBeUndefined();
    avatar.dispose();
  });

  it('mounts a glb layer once per attachment frame and cancels on dispose', () => {
    mountModel.mockClear();
    cancelMount.mockClear();
    const avatar = buildHumanoidAvatar();
    const layers = applyAppearance(avatar, [glb('ugc_hat_1', 'hat'), glb('ugc_pants_1', 'pants')]);
    expect(mountModel).toHaveBeenCalledTimes(3);
    layers.dispose();
    expect(cancelMount).toHaveBeenCalledTimes(3);
    avatar.dispose();
  });

  it('ignores descriptors with no renderable payload', () => {
    const avatar = buildHumanoidAvatar();
    const layers = applyAppearance(avatar, [{ ...glb('x', 'hat'), render: null, status: 'delisted' }]);
    expect(avatar.parts.head.children.some((child) => child.name === 'avatar_hat')).toBe(false);
    layers.dispose();
    avatar.dispose();
  });
});
