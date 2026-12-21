// Applies registry descriptors to a 6-part avatar. Primitive layers reuse the
// procedural accessory builder; glb layers stream through the shared model
// loader; texture layers are painted garments mapped through the clothing
// template. Appearance never touches the collider or the camera.

import { coverExplorer } from './explorerLook';
import { createAccessoryGroup } from './avatarAccessories';
import { attachmentFrames } from './attachmentFrames';
import { mountModel } from '../assets/modelLoader';
import { clearClothing, setClothing, type ClothingSource } from './clothingRenderer';
import { clearSkin, setSkin } from './skinRenderer';
import { clearHeadDecal, setHeadDecal } from './headDecalTemplate';
import { isClothingSlot, isSkinSlot, type ClothingSlot } from './clothingTemplate';
import { BODY_PART_NAMES } from './rigContract';
import { clearBodyPart, setBodyPart } from './bodyPartRenderer';
import type { AvatarAssetDescriptor } from '../../api/avatarAssetsTypes';
import type { HumanoidAvatarInstance, HumanoidPart } from './avatarBuilder';

export interface AppliedLayers {
  dispose: () => void;
}

function applyTextureLayer(avatar: HumanoidAvatarInstance, descriptor: AvatarAssetDescriptor, disposers: Array<() => void>): void {
  if (descriptor.render?.type !== 'texture') return;
  if (descriptor.slot === 'headDecal') {
    setHeadDecal(avatar, descriptor.render.url);
    disposers.push(() => clearHeadDecal(avatar));
    return;
  }
  if (isSkinSlot(descriptor.slot)) {
    setSkin(avatar, descriptor.render.url);
    disposers.push(() => clearSkin(avatar));
    return;
  }
  if (!isClothingSlot(descriptor.slot)) return;
  const slot = descriptor.slot as ClothingSlot;
  setClothing(avatar, slot, descriptor.render.url);
  disposers.push(() => clearClothing(avatar, slot));
}

export function applyAppearance(
  avatar: HumanoidAvatarInstance,
  descriptors: AvatarAssetDescriptor[]
): AppliedLayers {
  const disposers: Array<() => void> = [];
  const slots: string[] = [];

  for (const descriptor of descriptors) {
    if (!descriptor.render) continue;
    if (BODY_PART_NAMES.includes(descriptor.slot as HumanoidPart) && descriptor.render.type === 'glb') {
      const part = descriptor.slot as HumanoidPart;
      setBodyPart(avatar, part, descriptor.render.url);
      disposers.push(() => clearBodyPart(avatar, part));
      continue;
    }
    if (descriptor.render.type === 'texture') {
      applyTextureLayer(avatar, descriptor, disposers);
      continue;
    }
    slots.push(descriptor.slot);
    const frames = attachmentFrames(avatar, descriptor.slot);
    for (const frame of frames) {
      if (descriptor.render.type === 'primitive') {
        const instance = createAccessoryGroup(descriptor.slot, {
          style: descriptor.render.style,
          color: descriptor.render.color
        });
        frame.add(instance.group);
        disposers.push(() => {
          instance.group.removeFromParent();
          instance.dispose();
        });
      } else {
        const cancel = mountModel(frame, descriptor.render.url, { lod: false });
        disposers.push(cancel);
      }
    }
  }

  coverExplorer(avatar.parts, disposers, slots);
  return {
    dispose: () => {
      coverExplorer(avatar.parts, disposers, []);
      for (const cancel of disposers) cancel();
      disposers.length = 0;
    }
  };
}

/** Applies live try-on layers without going through the registry. */
export function applyClothingPreview(
  avatar: HumanoidAvatarInstance,
  preview: Partial<Record<ClothingSlot, ClothingSource | null>> & { skin?: ClothingSource | null; headDecal?: ClothingSource | null }
): void {
  for (const slot of ['shirt', 'pants'] as ClothingSlot[]) {
    setClothing(avatar, slot, slot in preview ? preview[slot] ?? null : null);
  }
  setSkin(avatar, 'skin' in preview ? preview.skin ?? null : null);
  setHeadDecal(avatar, 'headDecal' in preview ? preview.headDecal ?? null : null);
}
