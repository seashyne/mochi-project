import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Box3, Mesh, Texture } from 'three';
import { buildHumanoidAvatar, type HumanoidAvatarInstance } from '../src/engine/avatar/avatarBuilder';
import { applyAppearance } from '../src/engine/avatar/assetRenderer';
import { clearSkin, setSkin } from '../src/engine/avatar/skinRenderer';
import { buildSkinLayout, createSkinShellGeometry, SKIN_PARTS } from '../src/engine/avatar/skinTemplate';
import { clearHeadDecal, setHeadDecal } from '../src/engine/avatar/headDecalTemplate';
import { clearClothing, setClothing } from '../src/engine/avatar/clothingRenderer';
import { buildAvatarSnapshotSvg } from '../src/engine/avatar/avatarSnapshot';

describe('explorer body', () => {
  let avatar: HumanoidAvatarInstance;
  const piece = (name: string) => avatar.root.getObjectByName('explorer_' + name) as Mesh;
  beforeEach(() => { avatar = buildHumanoidAvatar(); });
  afterEach(() => { avatar.dispose(); });

  it('keeps the soles on the floor, the sleeves tintable and the eyes open in motion', () => {
    avatar.root.updateMatrixWorld();
    const sole = new Box3().setFromObject(piece('sneakers')).min.y;
    expect(sole).toBeGreaterThanOrEqual(0);
    expect(sole).toBeLessThan(0.02);
    avatar.updatePartColor('torso', '#99aaff');
    expect(piece('sleeve').material).toBe(avatar.materials.torso);
    avatar.stepAnimation(3.5, 'idle');
    expect(piece('eyes').scale.y).toBeLessThan(0.1);
    avatar.parts.head.rotation.z = 0.3;
    avatar.stepAnimation(0.1, 'walk');
    expect(piece('eyes').scale.y).toBe(1);
    expect(avatar.parts.head.rotation.z).toBe(0);
  });

  it('restores layers independently when taking off painted items and a hat', () => {
    const texture = new Texture();
    avatar.setAccessories({ hat: { style: 'crown', color: '#cccccc' } });
    setClothing(avatar, 'shirt', texture);
    setSkin(avatar, texture);
    expect(piece('sneakers').visible).toBe(false);
    clearSkin(avatar);
    expect(piece('sneakers').visible).toBe(true);
    expect(piece('jacket').visible).toBe(false);
    expect(piece('sleeve').visible).toBe(false);
    clearClothing(avatar);
    expect(piece('sleeve').visible).toBe(true);
    setHeadDecal(avatar, texture);
    expect(piece('smile').visible).toBe(false);
    clearHeadDecal(avatar);
    expect(piece('smile').visible).toBe(true);
    expect(piece('hair').visible).toBe(false);
    avatar.setAccessories({});
    expect(piece('hair').visible).toBe(true);
    texture.dispose();
  });

  it('allows registry accessories to replace the starter backpack', () => {
    const layers = applyAppearance(avatar, [{
      assetId: 'wings', accessId: null, slot: 'back', kind: 'accessory',
      render: { type: 'primitive', style: 'wings', color: '#ffffff' },
      status: 'active', reason: null, versionHash: null
    }]);
    expect(piece('pack').visible).toBe(false);
    layers.dispose();
    expect(piece('pack').visible).toBe(true);
  });

  it('keeps all vertices of the rounded body in their original UV islands', () => {
    for (const part of SKIN_PARTS) {
      const base = avatar.parts[part].children[0] as Mesh;
      const shell = createSkinShellGeometry(base.geometry, part);
      const uv = shell.getAttribute('uv');
      const stride = uv.count / 6;
      expect(stride).toBeGreaterThan(4);
      for (const { face, rect } of buildSkinLayout().filter(r => r.part === part)) {
        const us = Array.from({ length: stride }, (_, i) => uv.getX(face * stride + i));
        const vs = Array.from({ length: stride }, (_, i) => uv.getY(face * stride + i));
        expect(Math.min(...us)).toBeCloseTo(rect.u0, 5);
        expect(Math.max(...us)).toBeCloseTo(rect.u1, 5);
        expect(Math.min(...vs)).toBeCloseTo(rect.v0, 5);
        expect(Math.max(...vs)).toBeCloseTo(rect.v1, 5);
      }
      shell.dispose();
    }
  });

  it('distinguishes starter and custom head thumbnails in the fallback cache', () => {
    const starter = buildAvatarSnapshotSvg('sample');
    expect(starter).not.toBe(buildAvatarSnapshotSvg('sample', { partIds: { head: 'alt' } }));
    expect(starter).not.toBe(buildAvatarSnapshotSvg('sample', { headDecalId: 'alt' }));
  });
});
