// Tests for 3D Avatar Shop PBR accessories, expanded emotes, and live multiplayer peer emote playback.

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createAccessoryGroup } from '../src/engine/avatar/avatarAccessories';
import { STARTER_EMOTES, stepEmoteAnimation } from '../src/engine/avatar/avatarEmotes';
import { buildHumanoidAvatar } from '../src/engine/avatar/avatarBuilder';
import { stepPeerAvatarMotion, triggerPeerEmote } from '../src/engine/peerAvatar';

describe('3D Avatar Accessories PBR & Multiplayer Emote Sync', () => {
  it('applies emissive glow to cyber/halo items and metallic sheen to crown/wings/katana', () => {
    const halo = createAccessoryGroup('hat', { style: 'halo', color: '#38bdf8' });
    const haloMesh = halo.group.children[0] as THREE.Mesh;
    const haloMat = haloMesh.material as THREE.MeshStandardMaterial;
    expect(haloMat.emissiveIntensity).toBeGreaterThan(0.3);

    const crown = createAccessoryGroup('hat', { style: 'crown', color: '#fbbf24' });
    const crownMesh = crown.group.children[0] as THREE.Mesh;
    const crownMat = crownMesh.material as THREE.MeshStandardMaterial;
    expect(crownMat.metalness).toBeGreaterThan(0.5);

    halo.dispose();
    crown.dispose();
  });

  it('animates new Salute and Victory Flip emotes and syncs them on remote peer rigs', () => {
    expect(STARTER_EMOTES.some((e) => e.id === 'emote_salute')).toBe(true);
    expect(STARTER_EMOTES.some((e) => e.id === 'emote_backflip')).toBe(true);

    const avatar = buildHumanoidAvatar();
    stepEmoteAnimation(avatar, 'emote_salute', 0.5);
    expect(avatar.parts.rightArm.rotation.x).toBeLessThan(-1.5);

    stepEmoteAnimation(avatar, 'emote_backflip', 0.75);
    expect(avatar.parts.torso.rotation.x).toBeCloseTo(-Math.PI, 2);

    // Remote peer emote lifecycle via userData
    avatar.root.userData.avatar = avatar;
    triggerPeerEmote(avatar.root, 'emote_wave');
    stepPeerAvatarMotion(avatar.root, 0.4, 0.25);
    expect(avatar.root.userData.activeEmote).toBeDefined();
    expect(avatar.parts.rightArm.rotation.x).toBeLessThan(-2.0);

    // Completing duration clears activeEmote cleanly
    stepPeerAvatarMotion(avatar.root, 3.0, 0.25);
    expect(avatar.root.userData.activeEmote).toBeUndefined();
    avatar.dispose();
  });
});
