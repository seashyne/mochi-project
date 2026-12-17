// Applies registry descriptors to a 6-part avatar. Primitive layers reuse the
// procedural accessory builder; glb layers stream through the shared model
// loader. Appearance never touches the collider or the camera.

import { createAccessoryGroup } from './avatarAccessories';
import { attachmentFrames } from './attachmentFrames';
import { mountModel } from '../assets/modelLoader';
import type { AvatarAssetDescriptor } from '../../api/avatarAssetsTypes';
import type { HumanoidAvatarInstance } from './avatarBuilder';

export interface AppliedLayers {
  dispose: () => void;
}

export function applyAppearance(
  avatar: HumanoidAvatarInstance,
  descriptors: AvatarAssetDescriptor[]
): AppliedLayers {
  const disposers: Array<() => void> = [];

  for (const descriptor of descriptors) {
    if (!descriptor.render) continue;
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

  return {
    dispose: () => {
      for (const cancel of disposers) cancel();
      disposers.length = 0;
    }
  };
}
