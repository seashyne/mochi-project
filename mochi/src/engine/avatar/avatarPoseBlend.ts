import type { Group, Quaternion } from 'three';
import type { HumanoidAvatarInstance } from './avatarBuilder';

interface PreviousPartPose {
  part: Group;
  rotation: Quaternion;
  height: number;
}

const previousPoses = new WeakMap<HumanoidAvatarInstance, PreviousPartPose[]>();

export function captureAvatarPose(avatar: HumanoidAvatarInstance): PreviousPartPose[] {
  let poses = previousPoses.get(avatar);
  if (!poses) {
    poses = Object.values(avatar.parts).map(part => ({
      part, rotation: part.quaternion.clone(), height: part.position.y
    }));
    previousPoses.set(avatar, poses);
  }
  for (const pose of poses) {
    pose.rotation.copy(pose.part.quaternion);
    pose.height = pose.part.position.y;
  }
  return poses;
}

export function blendAvatarPose(poses: PreviousPartPose[], dt: number): void {
  const retention = Math.exp(-22 * Math.max(0, dt));
  for (const { part, rotation, height } of poses) {
    part.quaternion.slerp(rotation, retention);
    part.position.y += (height - part.position.y) * retention;
  }
}
