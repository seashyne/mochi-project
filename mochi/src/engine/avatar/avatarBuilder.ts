// Procedural 3D Humanoid Avatar Rig Builder with 6-part anatomy and walk/jump animations
// Rounded explorer body with independently tintable materials and R6 pivots.

import * as THREE from 'three';
import { AccessoryKind, ResolvedAccessories } from '../../api/types';
import { AccessoryInstance, createAccessoryGroup } from './avatarAccessories';
import { applyHumanoidPose, AVATAR_SHOULDER_HEIGHT, createAvatarContactShadow } from './avatarLocomotion';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { coverExplorer, dressExplorer } from './explorerLook';
import { EXPLORER_HEAD_SCALE } from './explorerGeometry';
import { BODY_PART_SIZES, TEXTURE_RENDER_STYLE } from './clothingTemplate';

export type HumanoidPart = 'head' | 'torso' | 'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg';
export type AvatarAnimationState = 'idle' | 'walk' | 'jump';

export interface UserAvatarColors {
  headColor: string;
  torsoColor: string;
  leftArmColor: string;
  rightArmColor: string;
  leftLegColor: string;
  rightLegColor: string;
  hatId?: string;
  shirtId?: string;
  skinId?: string;
  headDecalId?: string;
  wristId?: string;
  waistId?: string;
}

export const DEFAULT_AVATAR_COLORS: UserAvatarColors = {
  headColor: '#fcd34d',
  torsoColor: '#0284c7',
  leftArmColor: '#fcd34d',
  rightArmColor: '#fcd34d',
  leftLegColor: '#1e293b',
  rightLegColor: '#1e293b'
};

export interface HumanoidAvatarInstance {
  root: THREE.Group;
  parts: Record<HumanoidPart, THREE.Group>;
  materials: Record<HumanoidPart, THREE.MeshStandardMaterial>;
  colors: UserAvatarColors;
  state: AvatarAnimationState;
  walkPhase: number;
  updatePartColor: (part: HumanoidPart, hexColor: string) => void;
  updateColors: (colors: Partial<UserAvatarColors>) => void;
  setAccessories: (accessories: ResolvedAccessories) => void;
  stepWalkCycle: (speed: number, dt: number) => void;
  setJumpPose: (isJumping: boolean) => void;
  stepAnimation: (timeSeconds: number, state: AvatarAnimationState) => void;
  dispose: () => void;
}

export function buildHumanoidAvatar(
  customColors?: Partial<UserAvatarColors>,
  accessories?: ResolvedAccessories
): HumanoidAvatarInstance {
  const colors: UserAvatarColors = { ...DEFAULT_AVATAR_COLORS, ...customColors };
  const root = new THREE.Group();
  root.name = 'humanoid_avatar';

  // Materials for each anatomical part
  const materials: Record<HumanoidPart, THREE.MeshStandardMaterial> = {
    head: new THREE.MeshStandardMaterial({ color: new THREE.Color(colors.headColor), roughness: 0.66 }),
    torso: new THREE.MeshStandardMaterial({ color: new THREE.Color(colors.torsoColor), roughness: 0.78 }),
    leftArm: new THREE.MeshStandardMaterial({ color: new THREE.Color(colors.leftArmColor), roughness: 0.66 }),
    rightArm: new THREE.MeshStandardMaterial({ color: new THREE.Color(colors.rightArmColor), roughness: 0.66 }),
    leftLeg: new THREE.MeshStandardMaterial({ color: new THREE.Color(colors.leftLegColor), roughness: 0.84 }),
    rightLeg: new THREE.MeshStandardMaterial({ color: new THREE.Color(colors.rightLegColor), roughness: 0.84 })
  };

  // Scale the entire head frame, keeping face, hair and hat offsets in sync.
  const headGroup = new THREE.Group();
  headGroup.name = 'avatar_head';
  headGroup.position.set(0, 2.22, 0);
  headGroup.scale.setScalar(EXPLORER_HEAD_SCALE);
  const headGeom = new RoundedBoxGeometry(...BODY_PART_SIZES.head, 3, 0.135);
  const headMesh = new THREE.Mesh(headGeom, materials.head);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  // 2. Torso Group and Mesh
  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'avatar_torso';
  torsoGroup.position.set(0, 1.4, 0);

  const torsoGeom = new RoundedBoxGeometry(...BODY_PART_SIZES.torso, 2, 0.105);
  const torsoMesh = new THREE.Mesh(torsoGeom, materials.torso);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoGroup.add(torsoMesh);

  // 3. Left Arm Group (pivot cleanly attached at torso shoulder)
  const leftArmGroup = new THREE.Group();
  leftArmGroup.name = 'avatar_left_arm';
  leftArmGroup.position.set(-0.605, AVATAR_SHOULDER_HEIGHT, 0);

  const armGeom = new RoundedBoxGeometry(...BODY_PART_SIZES.leftArm, 2, 0.092);
  const leftArmMesh = new THREE.Mesh(armGeom, materials.leftArm);
  leftArmMesh.position.set(0, -0.4, 0);
  leftArmMesh.castShadow = true;
  leftArmGroup.add(leftArmMesh);

  // 4. Right Arm Group (pivot cleanly attached at torso shoulder)
  const rightArmGroup = new THREE.Group();
  rightArmGroup.name = 'avatar_right_arm';
  rightArmGroup.position.set(0.605, AVATAR_SHOULDER_HEIGHT, 0);

  const rightArmMesh = new THREE.Mesh(armGeom, materials.rightArm);
  rightArmMesh.position.set(0, -0.4, 0);
  rightArmMesh.castShadow = true;
  rightArmGroup.add(rightArmMesh);

  // 5. Left Leg Group (pivot at hip, feet resting cleanly at y = 0.02)
  const leftLegGroup = new THREE.Group();
  leftLegGroup.name = 'avatar_left_leg';
  leftLegGroup.position.set(-0.22, 0.92, 0);

  const legGeom = new RoundedBoxGeometry(...BODY_PART_SIZES.leftLeg, 2, 0.074);
  const leftLegMesh = new THREE.Mesh(legGeom, materials.leftLeg);
  leftLegMesh.position.set(0, -0.45, 0);
  leftLegMesh.castShadow = true;
  leftLegGroup.add(leftLegMesh);

  // 6. Right Leg Group (pivot at hip, feet resting cleanly at y = 0.02)
  const rightLegGroup = new THREE.Group();
  rightLegGroup.name = 'avatar_right_leg';
  rightLegGroup.position.set(0.22, 0.92, 0);

  const rightLegMesh = new THREE.Mesh(legGeom, materials.rightLeg);
  rightLegMesh.position.set(0, -0.45, 0);
  rightLegMesh.castShadow = true;
  rightLegGroup.add(rightLegMesh);

  // Soft ground contact shadow disc beneath feet
  const contactShadow = createAvatarContactShadow();
  root.add(contactShadow.mesh);

  // Attach all anatomical parts to root group
  root.add(headGroup);
  root.add(torsoGroup);
  root.add(leftArmGroup);
  root.add(rightArmGroup);
  root.add(leftLegGroup);
  root.add(rightLegGroup);

  const parts: Record<HumanoidPart, THREE.Group> = {
    head: headGroup,
    torso: torsoGroup,
    leftArm: leftArmGroup,
    rightArm: rightArmGroup,
    leftLeg: leftLegGroup,
    rightLeg: rightLegGroup
  };

  const disposeLook = dressExplorer(parts, {
    head: headMesh, torso: torsoMesh, leftArm: leftArmMesh, rightArm: rightArmMesh,
    leftLeg: leftLegMesh, rightLeg: rightLegMesh
  }, materials.torso);

  const accessorySlots: Partial<Record<Exclude<AccessoryKind, 'pants' | 'wrist'>, THREE.Group>> = {
    hat: headGroup, hair: headGroup, face: headGroup, shirt: torsoGroup, back: torsoGroup, waist: torsoGroup
  };
  // Slots with one instance per limb: the primitive geometry is authored for
  // one limb and mounted on both sides, like pants.
  const pairedSlots: ReadonlySet<AccessoryKind> = new Set(['pants', 'wrist']);
  const equipped: Partial<Record<AccessoryKind, AccessoryInstance[]>> = {};
  const equippedKeys: Partial<Record<AccessoryKind, string>> = {};

  const setAccessories = (next: ResolvedAccessories) => {
    const kinds: AccessoryKind[] = ['hat', 'shirt', 'hair', 'face', 'back', 'pants', 'wrist', 'waist'];
    for (const kind of kinds) {
      const wanted = next[kind];
      // Painted garments arrive as registry texture layers (clothingRenderer),
      // never as primitives over the body.
      const desired = wanted?.style === TEXTURE_RENDER_STYLE ? undefined : wanted;
      const key = desired ? `${desired.style}:${desired.color}` : '';
      if (equippedKeys[kind] === key) continue;

      equipped[kind]?.forEach((inst) => { inst.group.removeFromParent(); inst.dispose(); });
      delete equipped[kind];

      if (desired) {
        if (pairedSlots.has(kind)) {
          const left = createAccessoryGroup(kind, desired);
          const right = createAccessoryGroup(kind, desired);
          const target = kind === 'wrist' ? [leftArmGroup, rightArmGroup] : [leftLegGroup, rightLegGroup];
          target[0].add(left.group);
          target[1].add(right.group);
          equipped[kind] = [left, right];
        } else {
          const created = createAccessoryGroup(kind, desired);
          const slot = accessorySlots[kind as Exclude<AccessoryKind, 'pants' | 'wrist'>];
          if (slot) slot.add(created.group);
          equipped[kind] = slot ? [created] : [];
        }
      }
      equippedKeys[kind] = key;
    }
    coverExplorer(parts, equipped, Object.keys(equipped));
  };

  setAccessories(accessories || {});

  const instance: HumanoidAvatarInstance = {
    root,
    parts,
    materials,
    colors,
    state: 'idle',
    walkPhase: 0,
    updatePartColor: (part: HumanoidPart, hexColor: string) => {
      const mat = materials[part];
      if (mat) {
        mat.color.set(hexColor);
        const colorKey = `${part}Color` as keyof UserAvatarColors;
        colors[colorKey] = hexColor;
      }
    },
    updateColors: (newColors: Partial<UserAvatarColors>) => {
      Object.assign(colors, newColors);
      for (const p of Object.keys(materials) as HumanoidPart[]) {
        const colorKey = `${p}Color` as keyof UserAvatarColors;
        if (newColors[colorKey]) {
          materials[p].color.set(newColors[colorKey]!);
        }
      }
    },
    setAccessories,
    stepWalkCycle: (speed: number, dt: number) => {
      stepWalkCycle(instance, speed, dt);
    },
    setJumpPose: (isJumping: boolean) => {
      setJumpPose(instance, isJumping);
    },
    stepAnimation: (timeSeconds: number, state: AvatarAnimationState) => {
      stepAnimation(instance, timeSeconds, state);
    },
    dispose: () => {
      Object.values(equipped).forEach((list) => list?.forEach((acc) => acc.dispose()));
      contactShadow.dispose();
      headGeom.dispose();
      disposeLook();
      torsoGeom.dispose();
      armGeom.dispose();
      legGeom.dispose();
      Object.values(materials).forEach((mat) => mat.dispose());
      root.clear();
    }
  };

  return instance;
}

const idleClockMap = new WeakMap<HumanoidAvatarInstance, number>();

export function stepAnimation(
  avatar: HumanoidAvatarInstance,
  timeSeconds: number,
  state: AvatarAnimationState
): void {
  applyHumanoidPose(avatar, timeSeconds, state);
}

export function stepWalkCycle(avatar: HumanoidAvatarInstance, speed: number, dt: number): void {
  const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 0.016;
  if (Number.isFinite(speed) && speed > 0.05) {
    // Calibrate the pose clock to about 1.7 strides per second at the default walk speed.
    avatar.walkPhase += safeDt * Math.min(speed, 16) * 0.18;
    applyHumanoidPose(avatar, avatar.walkPhase, 'walk', speed);
  } else {
    avatar.walkPhase = 0;
    const nextIdle = (idleClockMap.get(avatar) ?? 0) + safeDt;
    idleClockMap.set(avatar, nextIdle);
    applyHumanoidPose(avatar, nextIdle, 'idle', 0);
  }
}

export function setJumpPose(avatar: HumanoidAvatarInstance, isJumping: boolean): void {
  if (isJumping) {
    applyHumanoidPose(avatar, 0, 'jump', 0);
  } else if (avatar.state === 'jump') {
    avatar.walkPhase = 0;
    applyHumanoidPose(avatar, idleClockMap.get(avatar) ?? 0, 'idle', 0);
  }
}
