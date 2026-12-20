// Studio backdrop presets, portrait framing specs, and 2D cutout compositor
// for capturing real 3D WebGL avatar headshots & full-body thumbnails.

export type PortraitFraming = 'headshot' | 'fullbody';
export type PortraitPose = 'front' | 'threeQuarter' | 'wave' | 'cheer';
export type StageBackdropId = 'studio' | 'cobalt' | 'sunset' | 'emerald' | 'sakura' | 'midnight';
export type StageCameraView = 'full' | 'head';
export type StagePreviewPose = 'idle' | 'walk' | 'wave' | 'dance' | 'cheer' | 'spin';

export interface StageBackdropSpec {
  id: StageBackdropId;
  topHex: string;
  bottomHex: string;
  glowHex: string;
  swatch: string;
  stageCss: string;
}

export const STAGE_BACKDROPS: ReadonlyArray<StageBackdropSpec> = [
  {
    id: 'studio',
    topHex: '#1b1e26',
    bottomHex: '#111216',
    glowHex: '#3b82f6',
    swatch: 'linear-gradient(135deg, #252b38 0%, #111216 100%)',
    stageCss: 'radial-gradient(circle at 50% 24%, color-mix(in oklab, var(--mochi-blue) 16%, transparent), var(--mochi-surface) 74%)'
  },
  {
    id: 'cobalt',
    topHex: '#1e3a8a',
    bottomHex: '#0f172a',
    glowHex: '#60a5fa',
    swatch: 'linear-gradient(135deg, #2563eb 0%, #0f172a 100%)',
    stageCss: 'radial-gradient(circle at 50% 22%, rgba(59,130,246,0.34), #0f172a 78%)'
  },
  {
    id: 'sunset',
    topHex: '#7c2d12',
    bottomHex: '#1c1917',
    glowHex: '#fb923c',
    swatch: 'linear-gradient(135deg, #f97316 0%, #3b0764 100%)',
    stageCss: 'radial-gradient(circle at 50% 22%, rgba(251,146,60,0.32), #1c1917 78%)'
  },
  {
    id: 'emerald',
    topHex: '#065f46',
    bottomHex: '#0c1412',
    glowHex: '#34d399',
    swatch: 'linear-gradient(135deg, #10b981 0%, #064e3b 100%)',
    stageCss: 'radial-gradient(circle at 50% 22%, rgba(16,185,129,0.30), #0c1412 78%)'
  },
  {
    id: 'sakura',
    topHex: '#831843',
    bottomHex: '#191321',
    glowHex: '#f472b6',
    swatch: 'linear-gradient(135deg, #ec4899 0%, #312e81 100%)',
    stageCss: 'radial-gradient(circle at 50% 22%, rgba(244,114,182,0.30), #191321 78%)'
  },
  {
    id: 'midnight',
    topHex: '#312e81',
    bottomHex: '#09090b',
    glowHex: '#818cf8',
    swatch: 'linear-gradient(135deg, #4f46e5 0%, #09090b 100%)',
    stageCss: 'radial-gradient(circle at 50% 22%, rgba(129,140,248,0.28), #09090b 78%)'
  }
];

export function getBackdropSpec(id: StageBackdropId): StageBackdropSpec {
  return STAGE_BACKDROPS.find((b) => b.id === id) ?? STAGE_BACKDROPS[0];
}

export interface PortraitCaptureOptions {
  framing: PortraitFraming;
  pose: PortraitPose;
  backdrop: StageBackdropId;
  size?: number;
}

const MAX_DATA_URL_BYTES = 148 * 1024;

export function compositePortraitDataUrl(
  glCanvas: HTMLCanvasElement,
  backdropId: StageBackdropId,
  width: number,
  height: number
): string {
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d');
  if (!ctx) return '';

  const spec = getBackdropSpec(backdropId);
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, spec.topHex);
  bg.addColorStop(1, spec.bottomHex);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const radial = ctx.createRadialGradient(width * 0.5, height * 0.34, width * 0.05, width * 0.5, height * 0.34, width * 0.72);
  radial.addColorStop(0, `${spec.glowHex}66`);
  radial.addColorStop(1, `${spec.glowHex}00`);
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, width, height);

  // Draw the WebGL transparent avatar layer centered with cover-safe aspect fit.
  const srcW = glCanvas.width || width;
  const srcH = glCanvas.height || height;
  const scale = Math.min(width / srcW, height / srcH);
  const drawW = srcW * scale;
  const drawH = srcH * scale;
  ctx.drawImage(glCanvas, (width - drawW) / 2, (height - drawH) / 2, drawW, drawH);

  // Subtle soft vignette border for crisp profile legibility.
  const vig = ctx.createRadialGradient(width * 0.5, height * 0.5, width * 0.32, width * 0.5, height * 0.5, width * 0.76);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  const webp = out.toDataURL('image/webp', 0.88);
  if (webp.startsWith('data:image/webp') && webp.length <= MAX_DATA_URL_BYTES) return webp;
  const png = out.toDataURL('image/png');
  if (png.length <= MAX_DATA_URL_BYTES) return png;
  return out.toDataURL('image/jpeg', 0.85);
}

import * as THREE from 'three';
import type { HumanoidAvatarInstance } from './avatarBuilder';
import { stepEmoteAnimation } from './avatarEmotes';

export interface PortraitStageRef {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  podium: THREE.Mesh;
  avatar: HumanoidAvatarInstance;
}

export function captureStagePortrait(stage: PortraitStageRef, options: PortraitCaptureOptions): string {
  const { renderer, scene, camera, podium, avatar } = stage;
  const isHead = options.framing === 'headshot';
  const width = options.size ?? 256;
  const height = isHead ? width : Math.round(width * 1.32);

  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);
  const prevAspect = camera.aspect;
  const prevPos = camera.position.clone();
  const prevQuat = camera.quaternion.clone();
  const prevPodium = podium.visible;
  const prevYaw = avatar.root.rotation.y;
  const prevRot = {
    head: avatar.parts.head.rotation.clone(),
    torso: avatar.parts.torso.rotation.clone(),
    leftArm: avatar.parts.leftArm.rotation.clone(),
    rightArm: avatar.parts.rightArm.rotation.clone(),
    leftLeg: avatar.parts.leftLeg.rotation.clone(),
    rightLeg: avatar.parts.rightLeg.rotation.clone()
  };

  try {
    podium.visible = !isHead;
    avatar.stepAnimation(0, 'idle');
    avatar.parts.head.rotation.set(0, 0, 0);
    avatar.parts.torso.rotation.set(0, 0, 0);
    if (options.pose === 'wave') {
      stepEmoteAnimation(avatar, 'emote_wave', 0.45);
      avatar.root.rotation.y = 0.25;
    } else if (options.pose === 'cheer') {
      stepEmoteAnimation(avatar, 'emote_cheer', 0.15);
      avatar.root.rotation.y = 0.2;
    } else if (options.pose === 'threeQuarter') {
      avatar.root.rotation.y = 0.42;
    } else {
      avatar.root.rotation.y = 0;
    }

    camera.aspect = width / height;
    if (isHead) {
      camera.position.set(0, 2.24, 2.25);
      camera.lookAt(0, 2.08, 0);
    } else {
      camera.position.set(0, 1.82, 5.45);
      camera.lookAt(0, 1.32, 0);
    }
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderer.render(scene, camera);
    return compositePortraitDataUrl(renderer.domElement, options.backdrop, width, height);
  } finally {
    podium.visible = prevPodium;
    avatar.root.rotation.y = prevYaw;
    avatar.parts.head.rotation.copy(prevRot.head);
    avatar.parts.torso.rotation.copy(prevRot.torso);
    avatar.parts.leftArm.rotation.copy(prevRot.leftArm);
    avatar.parts.rightArm.rotation.copy(prevRot.rightArm);
    avatar.parts.leftLeg.rotation.copy(prevRot.leftLeg);
    avatar.parts.rightLeg.rotation.copy(prevRot.rightLeg);
    camera.position.copy(prevPos);
    camera.quaternion.copy(prevQuat);
    camera.aspect = prevAspect;
    camera.updateProjectionMatrix();
    renderer.setSize(prevSize.x || 320, prevSize.y || 320, false);
    renderer.render(scene, camera);
  }
}
