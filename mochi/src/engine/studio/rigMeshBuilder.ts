// 3D viewport visual builders for Character Dummy Rigs (`agent`) and Tool Grip previews (`tool`).

import * as THREE from 'three';
import { buildHumanoidAvatar, type HumanoidPart } from '../avatar/avatarBuilder';
import { applyAppearance } from '../avatar/assetRenderer';
import type { AvatarAssetDescriptor } from '../../api/avatarAssetsTypes';
import { CHARACTER_RIG_POSE_PRESETS, normalizeCharacterRig } from './rigTypes';
import type { StudioObject } from './types';

const PARTS: HumanoidPart[] = ['head', 'torso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];

/** Builds an articulated 6-part humanoid rig for Studio `agent` NPCs / Dummy Rigs. */
export function buildCharacterRigMesh(
  obj: StudioObject,
  descriptors: AvatarAssetDescriptor[] = []
): THREE.Group {
  const rig = normalizeCharacterRig(obj.rig);
  const avatar = buildHumanoidAvatar(rig.colors);
  const root = avatar.root;

  // Apply body proportions
  const { headScale, torsoScale, armLength, legLength } = rig.proportions;
  avatar.parts.head.scale.setScalar(headScale);
  avatar.parts.torso.scale.set(torsoScale, torsoScale, torsoScale);
  avatar.parts.leftArm.scale.set(1, armLength, 1);
  avatar.parts.rightArm.scale.set(1, armLength, 1);
  avatar.parts.leftLeg.scale.set(1, legLength, 1);
  avatar.parts.rightLeg.scale.set(1, legLength, 1);

  // Apply pose preset first, then per-limb custom overrides
  const preset = CHARACTER_RIG_POSE_PRESETS[rig.pose]?.rotations ?? {};
  for (const part of PARTS) {
    const base = preset[part] ?? { x: 0, y: 0, z: 0 };
    const override = rig.limbRotations?.[part];
    avatar.parts[part].rotation.set(
      override ? override.x : base.x,
      override ? override.y : base.y,
      override ? override.z : base.z
    );
  }

  if (descriptors.length > 0) applyAppearance(avatar, descriptors);

  // Offset so feet rest cleanly at local y = 0 (avatar legs extend down to y = -0.45 from hip at y = 0.5)
  root.userData = { id: obj.id, isCharacterRig: true, rigPose: rig.pose };
  return root;
}

/** Builds a visual Tool Handle + Grip Origin gizmo in Studio so gripOffset/gripRotation are visible. */
export function buildToolStudioVisual(obj: StudioObject): THREE.Group {
  const group = new THREE.Group();
  const color = new THREE.Color(obj.color || '#38bdf8');
  const grip = obj.gripOffset ?? { x: 0, y: -0.75, z: 0.35 };
  const rot = obj.gripRotation ?? { x: 0, y: 0, z: 0 };

  const handleGroup = new THREE.Group();
  handleGroup.name = '__tool_grip_preview';
  handleGroup.rotation.set(rot.x, rot.y, rot.z);

  const gripBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.1, 0.9, 12),
    new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.3 })
  );
  gripBar.rotation.x = Math.PI / 2;
  handleGroup.add(gripBar);

  const guard = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.08, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.7 })
  );
  guard.position.set(0, 0, 0.24);
  handleGroup.add(guard);

  // Small anchor sphere showing relative grip pivot point
  const pivot = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0x22c55e })
  );
  pivot.position.set(grip.x * 0.25, grip.y * 0.25, grip.z * 0.25);
  handleGroup.add(pivot);

  group.add(handleGroup);
  group.userData = { id: obj.id, isToolVisual: true };
  return group;
}
