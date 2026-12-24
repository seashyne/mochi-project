// Binds the persisted user avatar to a live player rig and hot-applies editor changes.
// Local store writes stay synchronous; the server manifest is the authoritative
// source for shareable, asset-backed layers.

import { HumanoidAvatarInstance, buildHumanoidAvatar } from './avatarBuilder';
import { applyAppearance, type AppliedLayers } from './assetRenderer';
import { resolveAppearance } from './appearanceResolver';
import { useAvatarStore } from '../../store/useAvatarStore';
import { useAuthStore } from '../../store/useAuthStore';

export interface PlayerAvatarBinding {
  avatar: HumanoidAvatarInstance;
  dispose: () => void;
}

export function bindPlayerAvatar(): PlayerAvatarBinding {
  const initial = useAvatarStore.getState().buildConfig();
  const avatar = buildHumanoidAvatar(initial.colors, initial.accessories);
  let layers: AppliedLayers | null = null;
  let disposed = false;

  const applyServerAppearance = (userId: string) => {
    void resolveAppearance(userId)
      .then((resolved) => {
        if (!resolved || disposed) return;
        avatar.updateColors(resolved.manifest.colors);
        avatar.setAccessories({});
        layers?.dispose();
        layers = applyAppearance(avatar, resolved.descriptors);
      })
      .catch(() => {
        // Offline or denied: keep the local store appearance already applied.
      });
  };

  const signedInUserId = useAuthStore.getState().user?.id;
  if (signedInUserId) applyServerAppearance(signedInUserId);

  const unsubscribe = useAvatarStore.subscribe((state, previous) => {
    if (state.avatar === previous.avatar && state.catalog === previous.catalog) return;
    const next = state.buildConfig();
    avatar.updateColors(next.colors);
    avatar.setAccessories(next.accessories);
    const userId = useAuthStore.getState().user?.id;
    if (userId) applyServerAppearance(userId);
  });

  return {
    avatar,
    dispose: () => {
      disposed = true;
      unsubscribe();
      layers?.dispose();
      avatar.dispose();
    }
  };
}
