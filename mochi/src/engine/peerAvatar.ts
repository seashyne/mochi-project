// Remote player avatar geometry. Kept out of MultiplayerManager so that file
// stays about networking and interpolation. Appearance is resolved by user id
// through the same resolver the local player uses, so every map sees the same
// outfit without map-specific code.

import { buildHumanoidAvatar, type HumanoidAvatarInstance } from './avatar/avatarBuilder';
import { applyAppearance, type AppliedLayers } from './avatar/assetRenderer';
import { resolveAppearance } from './avatar/appearanceResolver';

export function createPeerAvatar(username: string, userId?: string): ReturnType<typeof buildHumanoidAvatar>['root'] {
  const avatar: HumanoidAvatarInstance = buildHumanoidAvatar();
  const group = avatar.root;
  group.name = `avatar_${username}`;

  let layers: AppliedLayers | null = null;
  group.userData.avatar = avatar;
  group.userData.dispose = () => {
    layers?.dispose();
    avatar.dispose();
  };

  if (userId) {
    void resolveAppearance(userId)
      .then((resolved) => {
        if (!resolved || !group.parent) return;
        avatar.updateColors(resolved.manifest.colors);
        layers?.dispose();
        layers = applyAppearance(avatar, resolved.descriptors);
      })
      .catch(() => {
        // Keep the starter rig when the manifest cannot be resolved.
      });
  }

  return group;
}
