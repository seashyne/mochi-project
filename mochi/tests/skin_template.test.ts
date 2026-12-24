// Full-body skin template: every face of every part appears exactly once and
// stays inside the canvas, so no region is silently unpainted.

import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { buildSkinLayout, applySkinUv, SKIN_PARTS, SKIN_TEMPLATE_SIZE } from '../src/engine/avatar/skinTemplate';
import { buildHeadDecalLayout, HEAD_DECAL_SIZE } from '../src/engine/avatar/headDecalTemplate';
import { resolveEquippable, isEquipped } from '../src/lib/avatarEquip';
import { attachmentFrames } from '../src/engine/avatar/attachmentFrames';
import { getSlotPrimitives } from '../src/engine/avatar/avatarAccessories';
import type { ShopItem } from '../src/api/shopTypes';

describe('full-body skin template', () => {
  it('covers all six faces of all six parts exactly once', () => {
    const regions = buildSkinLayout();
    expect(regions).toHaveLength(SKIN_PARTS.length * 6);
    for (const part of SKIN_PARTS) {
      const faces = regions.filter((region) => region.part === part).map((region) => region.face);
      expect([...faces].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    }
  });

  it('keeps every face rectangle inside the 1024px canvas', () => {
    for (const region of buildSkinLayout()) {
      const { u0, v0, u1, v1 } = region.rect;
      expect(u0).toBeGreaterThanOrEqual(0);
      expect(v0).toBeGreaterThanOrEqual(0);
      expect(u1).toBeLessThanOrEqual(1.0001);
      expect(v1).toBeLessThanOrEqual(1.0001);
      expect(u1).toBeGreaterThan(u0);
      expect(v1).toBeGreaterThan(v0);
      expect(u1 * SKIN_TEMPLATE_SIZE).toBeLessThanOrEqual(SKIN_TEMPLATE_SIZE + 0.1);
    }
  });

  it('writes skin UVs into the matching BoxGeometry faces', () => {
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    applySkinUv(geometry, 'head');
    const uv = geometry.getAttribute('uv');
    const region = buildSkinLayout().find((r) => r.part === 'head' && r.face === 4)!;
    expect(uv.getX(4 * 4)).toBeCloseTo(region.rect.u0, 5);
    expect(uv.getY(4 * 4)).toBeCloseTo(region.rect.v1, 5);
  });
});

describe('head decal layout', () => {
  it('reuses exactly the six head faces of the skin canvas', () => {
    const regions = buildHeadDecalLayout();
    const headFromSkin = buildSkinLayout().filter((region) => region.part === 'head');
    expect(regions).toHaveLength(6);
    expect(regions.map((r) => r.face).sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(regions.map((r) => r.rect)).toEqual(headFromSkin.map((r) => r.rect));
    expect(HEAD_DECAL_SIZE).toBe(SKIN_TEMPLATE_SIZE);
  });
});

describe('skin equip mapping', () => {
  const skinItem: ShopItem = {
    id: 'ugc_skin_1', creatorId: 'c', slot: 'skin', name: 'Warm Skin', description: '',
    price: 0, status: 'approved', sales: 0,
    createdAt: '2026-12-19T00:00:00.000Z', updatedAt: '2026-12-19T00:00:00.000Z'
  };

  it('maps a skin shop item to skinId and detects it as equipped', () => {
    const accessory = resolveEquippable(skinItem, []);
    expect(accessory).toEqual({ field: 'skinId', id: 'ugc_skin_1' });
    expect(isEquipped({ skinId: 'ugc_skin_1' }, accessory)).toBe(true);
    expect(isEquipped({ skinId: '' }, accessory)).toBe(false);
  });

  it('maps a head decal shop item to headDecalId', () => {
    const decal = resolveEquippable({ ...skinItem, id: 'ugc_headDecal_1', slot: 'headDecal' }, []);
    expect(decal).toEqual({ field: 'headDecalId', id: 'ugc_headDecal_1' });
    expect(isEquipped({ headDecalId: 'ugc_headDecal_1' }, decal)).toBe(true);
  });

  it('maps wrist and waist items to their own fields', () => {
    for (const [slot, field] of [['wrist', 'wristId'], ['waist', 'waistId']] as const) {
      const accessory = resolveEquippable({ ...skinItem, id: `ugc_${slot}_1`, slot }, []);
      expect(accessory?.field).toBe(field);
      expect(isEquipped({ [field]: `ugc_${slot}_1` }, accessory)).toBe(true);
    }
  });
});

describe('extra attach point geometry', () => {
  it('mounts wrist accessories on both arms and waist on the torso', () => {
    const avatar = { parts: { head: 'head', torso: 'torso', leftArm: 'left', rightArm: 'right', leftLeg: 'll', rightLeg: 'rl' } } as never;
    expect(attachmentFrames(avatar, 'wrist')).toEqual(['left', 'right']);
    expect(attachmentFrames(avatar, 'waist')).toEqual(['torso']);
    expect(attachmentFrames(avatar, 'hat')).toEqual(['head']);
  });

  it('has real primitive geometry for both new slots', () => {
    expect(getSlotPrimitives('wrist', 'band').length).toBeGreaterThan(0);
    expect(getSlotPrimitives('waist', 'belt').length).toBeGreaterThan(0);
    expect(getSlotPrimitives('wrist', 'nope').length).toBeGreaterThan(0);
  });
});
