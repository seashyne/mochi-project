// Mochi clothing template: layout, UV mapping and the garment renderer.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import { buildHumanoidAvatar, type HumanoidAvatarInstance } from '../src/engine/avatar/avatarBuilder';
import {
  applyClothingUv,
  BODY_PART_SIZES,
  CLOTHING_PARTS,
  CLOTHING_TEMPLATE_SIZE,
  createClothingShellGeometry,
  buildClothingLayout,
  type ClothingSlot
} from '../src/engine/avatar/clothingTemplate';
import { clearClothing, setClothing } from '../src/engine/avatar/clothingRenderer';
import { applyAppearance } from '../src/engine/avatar/assetRenderer';
import type { AvatarAssetDescriptor } from '../src/api/avatarAssetsTypes';

const TOLERANCE = 1e-6;

function faceSize(part: keyof typeof BODY_PART_SIZES, face: number): [number, number] {
  const [w, h, d] = BODY_PART_SIZES[part];
  if (face < 2) return [d, h];
  if (face < 4) return [w, d];
  return [w, h];
}

function overlaps(a: { u0: number; v0: number; u1: number; v1: number }, b: typeof a): boolean {
  return a.u0 < b.u1 - TOLERANCE && b.u0 < a.u1 - TOLERANCE && a.v0 < b.v1 - TOLERANCE && b.v0 < a.v1 - TOLERANCE;
}

describe('clothing template layout', () => {
  it.each([['shirt'], ['pants']] as Array<[ClothingSlot]>)('%s gives every covered face one region, unstretched and inside the canvas', (slot) => {
    const regions = buildClothingLayout(slot);
    const expected = CLOTHING_PARTS[slot].flatMap((part) => [0, 1, 2, 3, 4, 5].map((face) => `${part}:${face}`));
    expect(regions.map((region) => `${region.part}:${region.face}`).sort()).toEqual(expected.sort());

    for (const region of regions) {
      const { u0, v0, u1, v1 } = region.rect;
      expect(u0).toBeGreaterThanOrEqual(0);
      expect(v0).toBeGreaterThanOrEqual(0);
      expect(u1).toBeLessThanOrEqual(1 + TOLERANCE);
      expect(v1).toBeLessThanOrEqual(1 + TOLERANCE);
      const [w, h] = faceSize(region.part, region.face);
      expect((u1 - u0) / (v1 - v0)).toBeCloseTo(w / h, 5);
      for (const other of regions) {
        if (other === region) continue;
        expect(overlaps(region.rect, other.rect)).toBe(false);
      }
    }
  });

  it('is a higher resolution canvas than the legacy 585x559 templates', () => {
    expect(CLOTHING_TEMPLATE_SIZE * CLOTHING_TEMPLATE_SIZE).toBeGreaterThan(585 * 559 * 3);
  });

  it('matches the body boxes the avatar builder actually creates', () => {
    const avatar = buildHumanoidAvatar();
    for (const part of Object.keys(BODY_PART_SIZES) as Array<keyof typeof BODY_PART_SIZES>) {
      const mesh = avatar.parts[part].children.find((child) => (child as THREE.Mesh).isMesh) as THREE.Mesh;
      const { width, height, depth } = (mesh.geometry as THREE.BoxGeometry).parameters;
      expect([width, height, depth]).toEqual(BODY_PART_SIZES[part]);
    }
    avatar.dispose();
  });
});

describe('clothing UV mapping', () => {
  it.each([['shirt', 'torso'], ['shirt', 'leftArm'], ['pants', 'rightLeg']] as Array<[ClothingSlot, keyof typeof BODY_PART_SIZES]>)(
    'maps each face of %s/%s onto its template region with the top edge up',
    (slot, part) => {
      const geometry = new THREE.BoxGeometry(...BODY_PART_SIZES[part]);
      applyClothingUv(geometry, slot, part);
      const uv = geometry.getAttribute('uv') as THREE.BufferAttribute;
      const corner = (cornerIndex: number) => [uv.getX(cornerIndex), uv.getY(cornerIndex)];
      for (const region of buildClothingLayout(slot).filter((entry) => entry.part === part)) {
        const { u0, v0, u1, v1 } = region.rect;
        const base = region.face * 4;
        // UVs are stored as float32, hence the tolerance.
        expect(corner(base)[0]).toBeCloseTo(u0, 6);
        expect(corner(base)[1]).toBeCloseTo(v1, 6);
        expect(corner(base + 1)).toEqual([expect.closeTo(u1, 6), expect.closeTo(v1, 6)]);
        expect(corner(base + 2)).toEqual([expect.closeTo(u0, 6), expect.closeTo(v0, 6)]);
        expect(corner(base + 3)).toEqual([expect.closeTo(u1, 6), expect.closeTo(v0, 6)]);
      }
      geometry.dispose();
    }
  );

  it('inflates the shell so the garment sits above the body', () => {
    const base = new THREE.BoxGeometry(0.85, 0.95, 0.5);
    const shell = createClothingShellGeometry(base, 'shirt', 'torso');
    base.computeBoundingBox();
    shell.computeBoundingBox();
    expect(shell.boundingBox!.max.x).toBeCloseTo(base.boundingBox!.max.x * 1.06);
    expect(shell.boundingBox!.min.y).toBeCloseTo(base.boundingBox!.min.y * 1.06);
    base.dispose();
    shell.dispose();
  });
});

describe('clothing renderer', () => {
  let avatar: HumanoidAvatarInstance;
  const shells = (slot: ClothingSlot) => avatar.root.getObjectByName(`__clothing_${slot}_torso`);

  beforeEach(() => {
    avatar = buildHumanoidAvatar();
  });

  afterEach(() => {
    avatar.dispose();
    vi.restoreAllMocks();
  });

  it('adds one shell per covered part, idempotently, and removes them on clear', () => {
    const texture = new THREE.Texture();
    setClothing(avatar, 'shirt', texture);
    setClothing(avatar, 'shirt', texture);
    for (const part of CLOTHING_PARTS.shirt) {
      expect(avatar.parts[part].getObjectByName(`__clothing_shirt_${part}`)).toBeTruthy();
      expect(avatar.parts[part].children.filter((child) => child.name.startsWith('__clothing_'))).toHaveLength(1);
    }
    expect(avatar.parts.leftLeg.children.some((child) => child.name.startsWith('__clothing_'))).toBe(false);

    clearClothing(avatar, 'shirt');
    expect(avatar.root.children.flatMap((group) => group.children).some((child) => child.name.startsWith('__clothing_'))).toBe(false);
  });

  it('renders texture descriptors through the shared appearance path', () => {
    vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation(function (this: THREE.TextureLoader) {
      return new THREE.Texture();
    });
    const descriptor: AvatarAssetDescriptor = {
      assetId: 'ugc_shirt_test', accessId: 'acc_test', slot: 'shirt', kind: 'shirt', versionHash: null,
      status: 'active', reason: null, render: { type: 'texture', url: 'https://access.example.test/api/v1/assets/file/a' }
    };
    const layers = applyAppearance(avatar, [descriptor]);
    expect(shells('shirt')).toBeTruthy();
    const material = shells('shirt')!.material as THREE.MeshStandardMaterial;
    expect(material.transparent).toBe(true);
    expect(material.map).toBeInstanceOf(THREE.Texture);
    layers.dispose();
    expect(shells('shirt')).toBeUndefined();
  });

  it('never draws a painted garment as a primitive accessory', () => {
    const painted = buildHumanoidAvatar(undefined, { shirt: { style: 'texture', color: '#ffffff' } });
    expect(painted.parts.torso.getObjectByName('avatar_shirt')).toBeUndefined();
    const plain = buildHumanoidAvatar(undefined, { shirt: { style: 'tee', color: '#ffffff' } });
    expect(plain.parts.torso.getObjectByName('avatar_shirt')).toBeTruthy();
    painted.dispose();
    plain.dispose();
  });

  it('is cleared when the avatar is disposed', () => {
    setClothing(avatar, 'pants', new THREE.Texture());
    expect(avatar.parts.leftLeg.getObjectByName('__clothing_pants_leftLeg')).toBeTruthy();
    avatar.dispose();
    expect(avatar.parts.leftLeg.children.some((child) => child.name.startsWith('__clothing_'))).toBe(false);
  });
});
