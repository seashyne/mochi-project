// Remote player avatar geometry. Kept out of MultiplayerManager so that file
// stays about networking and interpolation. Appearance is resolved by user id
// through the same resolver the local player uses, so every map sees the same
// outfit without map-specific code.

import { buildHumanoidAvatar, type HumanoidAvatarInstance } from './avatar/avatarBuilder';
import { applyAppearance, type AppliedLayers } from './avatar/assetRenderer';
import { resolveAppearance } from './avatar/appearanceResolver';
import { STARTER_EMOTES, stepEmoteAnimation } from './avatar/avatarEmotes';

export function triggerPeerEmote(group: ReturnType<typeof buildHumanoidAvatar>['root'], emoteId: string): void {
  const starter = STARTER_EMOTES.find((e) => e.id === emoteId);
  group.userData.activeEmote = { id: emoteId, elapsed: 0, durationSec: starter?.durationSec ?? 2.2 };
}

export function stepPeerAvatarMotion(group: ReturnType<typeof buildHumanoidAvatar>['root'], deltaTime: number, targetRotY: number): void {
  const emote = group.userData.activeEmote as { id: string; elapsed: number; durationSec: number } | undefined;
  const avatar = group.userData.avatar as HumanoidAvatarInstance | undefined;
  if (!emote || !avatar) return;
  emote.elapsed += deltaTime;
  if (emote.elapsed >= emote.durationSec) {
    group.userData.activeEmote = undefined;
    avatar.stepAnimation(0, 'idle');
    group.rotation.y = targetRotY;
    return;
  }
  stepEmoteAnimation(avatar, emote.id, emote.elapsed);
  if (!emote.id.includes('spin')) group.rotation.y = targetRotY;
}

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
