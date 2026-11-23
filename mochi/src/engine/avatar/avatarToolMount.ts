// Right-arm 3D tool mounting & pose helpers for equipped player tools and seats.

import * as THREE from 'three';
import type { HumanoidAvatarInstance } from './avatarBuilder';
import type { LiveNode } from '../runtime/liveNode';

export const TOOL_MOUNT_NAME = '__equipped_tool';
const NON_SOLID_TYPES = new Set([
  'folder',
  'tool',
  'proximity_prompt',
  'billboard_gui',
  'surface_gui',
  'highlight',
  'constraint',
  'particle',
  'module_script',
  'remote_event',
  'remote_function',
  'bindable_event'
]);

function cloneSolidMesh(source: THREE.Object3D): THREE.Object3D {
  const clone = source.clone(true);
  clone.visible = true;
  clone.traverse((child) => {
    child.visible = true;
  });
  return clone;
}

/** Builds a centered clone of a Tool's Handle (and attached visual parts) for the right arm. */
export function buildToolDisplayGroup(toolNode: LiveNode): THREE.Group {
  const container = new THREE.Group();
  container.name = TOOL_MOUNT_NAME;

  const grip = toolNode.def.gripOffset ?? { x: 0, y: -0.75, z: 0.35 };
  container.position.set(grip.x, grip.y, grip.z);
  const gripRot = toolNode.def.gripRotation;
  if (gripRot) container.rotation.set(gripRot.x, gripRot.y, gripRot.z);

  const visualChildren: LiveNode[] = [];
  const collect = (node: LiveNode) => {
    for (const child of node.children) {
      if (!NON_SOLID_TYPES.has(child.type)) visualChildren.push(child);
      collect(child);
    }
  };
  collect(toolNode);

  if (visualChildren.length === 0) return container;

  const handle =
    visualChildren.find((child) => child.name.toLowerCase() === 'handle') ?? visualChildren[0];
  const anchorPos = handle.position;

  for (const part of visualChildren) {
    const partClone = cloneSolidMesh(part.mesh);
    partClone.position.set(
      part.position.x - anchorPos.x,
      part.position.y - anchorPos.y,
      part.position.z - anchorPos.z
    );
    container.add(partClone);
  }
  return container;
}

/** Attaches (or detaches when null) an equipped 3D Tool group onto the avatar's right arm. */
export function mountAvatarToolMesh(
  rightArm: THREE.Group,
  displayGroup: THREE.Object3D | null
): void {
  const existing = rightArm.getObjectByName(TOOL_MOUNT_NAME);
  if (existing) rightArm.remove(existing);
  if (displayGroup) {
    displayGroup.name = TOOL_MOUNT_NAME;
    rightArm.add(displayGroup);
  }
}

/** Overrides the right arm pose so equipped tools are held forward and swing on activation. */
export function applyToolArmPose(
  avatar: HumanoidAvatarInstance,
  hasEquippedTool: boolean,
  swingProgress: number
): void {
  if (!hasEquippedTool) return;
  const swingAngle = swingProgress > 0 ? Math.sin(swingProgress * Math.PI) * 0.75 : 0;
  avatar.parts.rightArm.rotation.x = -Math.PI * 0.45 - swingAngle;
}

/** Puts avatar legs and torso limbs into a seated pose while sitting on a Seat or VehicleSeat. */
export function applySeatedAvatarPose(avatar: HumanoidAvatarInstance): void {
  avatar.state = 'idle';
  avatar.parts.leftLeg.rotation.x = -Math.PI * 0.45;
  avatar.parts.rightLeg.rotation.x = -Math.PI * 0.45;
  avatar.parts.leftArm.rotation.x = -0.15;
  avatar.parts.rightArm.rotation.x = -0.15;
}
