// Live WebGL preview of the humanoid avatar with drag-to-rotate turntable,
// camera framing (full/head), live emote/pose preview, and synchronous 3D portrait capture.

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { ResolvedAccessories } from '../../api/types';
import { HumanoidAvatarInstance, UserAvatarColors, buildHumanoidAvatar } from '../../engine/avatar/avatarBuilder';
import { applyAppearance, applyClothingPreview, type AppliedLayers } from '../../engine/avatar/assetRenderer';
import { resolveAppearance } from '../../engine/avatar/appearanceResolver';
import { stepEmoteAnimation } from '../../engine/avatar/avatarEmotes';
import { blendAvatarPose, captureAvatarPose } from '../../engine/avatar/avatarPoseBlend';
import {
  captureStagePortrait,
  type PortraitCaptureOptions,
  type PortraitStageRef,
  type StageCameraView,
  type StagePreviewPose
} from '../../engine/avatar/avatarPortraitCapture';
import type { ClothingSource } from '../../engine/avatar/clothingRenderer';
import type { ClothingSlot } from '../../engine/avatar/clothingTemplate';

export interface AvatarPreviewCanvasHandle {
  capturePortrait: (options: PortraitCaptureOptions) => string;
}

export interface AvatarPreviewCanvasProps {
  colors: Partial<UserAvatarColors>;
  accessories: ResolvedAccessories;
  className?: string;
  /** When signed in, registry-backed layers (including creator GLBs) are applied. */
  userId?: string;
  /** Live try-on garments. For the outfit studio; do not combine with `userId`. */
  previewClothing?: Partial<Record<ClothingSlot, ClothingSource | null>>;
  cameraView?: StageCameraView;
  previewPose?: StagePreviewPose;
}

export const AvatarPreviewCanvas = forwardRef<AvatarPreviewCanvasHandle, AvatarPreviewCanvasProps>(({
  colors,
  accessories,
  className,
  userId,
  previewClothing,
  cameraView = 'full',
  previewPose = 'idle'
}, ref) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const avatarRef = useRef<HumanoidAvatarInstance | null>(null);
  const layersRef = useRef<AppliedLayers | null>(null);
  const internalsRef = useRef<PortraitStageRef | null>(null);
  const cameraViewRef = useRef<StageCameraView>(cameraView);
  const poseRef = useRef<StagePreviewPose>(previewPose);

  useEffect(() => { cameraViewRef.current = cameraView; }, [cameraView]);
  useEffect(() => { poseRef.current = previewPose; }, [previewPose]);

  useImperativeHandle(ref, () => ({
    capturePortrait: (options: PortraitCaptureOptions) =>
      internalsRef.current ? captureStagePortrait(internalsRef.current, options) : ''
  }), []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 2.1, 6);
    camera.lookAt(0, 1.3, 0);

    scene.add(new THREE.HemisphereLight(0xfffaff, 0xadaac9, 1.65));
    const keyLight = new THREE.DirectionalLight(0xffeedc, 2.05);
    keyLight.position.set(3, 6, 4);
    keyLight.castShadow = true;
    keyLight.shadow.normalBias = 0.018;
    keyLight.shadow.bias = -0.0003;
    Object.assign(keyLight.shadow.camera, { left: -2, right: 2, top: 3.5, bottom: -1, near: 0.1, far: 14 });
    keyLight.shadow.camera.updateProjectionMatrix();
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xb4d7ff, 2.05);
    rimLight.position.set(-3.5, 4, -3.5);
    scene.add(rimLight);
    const fill = new THREE.DirectionalLight(0xd3e1ff, 0.63);
    fill.position.set(-5, 1, 4);
    scene.add(fill);

    const podiumGeom = new THREE.CylinderGeometry(1.12, 1.15, 0.12, 64);
    const podiumMat = new THREE.MeshStandardMaterial({ color: 0x344261, roughness: 0.88 });
    const podium = new THREE.Mesh(podiumGeom, podiumMat);
    podium.position.y = -0.06;
    podium.receiveShadow = true;
    scene.add(podium);

    const avatar = buildHumanoidAvatar(colors, accessories);
    avatarRef.current = avatar;
    scene.add(avatar.root);

    let yaw = 0.28;
    let dragging = false;
    let lastX = 0;
    let frameId = 0;

    internalsRef.current = { renderer, scene, camera, podium, avatar };

    const targetPos = new THREE.Vector3(0, 2.1, 6);
    const targetLook = new THREE.Vector3(0, 1.3, 0);
    const currentLook = new THREE.Vector3(0, 1.3, 0);

    const resize = () => {
      const width = container.clientWidth || 320;
      const height = container.clientHeight || 320;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    };

    const onPointerDown = (event: PointerEvent) => {
      dragging = true;
      lastX = event.clientX;
      renderer.domElement.setPointerCapture(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      yaw += (event.clientX - lastX) * 0.01;
      lastX = event.clientX;
    };
    const onPointerUp = () => { dragging = false; };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.style.touchAction = 'pan-y';
    renderer.domElement.style.cursor = 'grab';

    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();

    const clock = new THREE.Clock();
    const loop = () => {
      frameId = requestAnimationFrame(loop);
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const isHead = cameraViewRef.current === 'head';
      const distance = isHead ? Math.max(2.73, 1.98 / camera.aspect) : Math.max(4.95, 2.97 / camera.aspect);
      targetPos.set(0, isHead ? 2.38 : 2.04, distance);
      targetLook.set(0, isHead ? 2.22 : 1.42, 0);
      const lerpAlpha = Math.min(1, delta * 7);
      camera.position.lerp(targetPos, lerpAlpha);
      currentLook.lerp(targetLook, lerpAlpha);
      camera.lookAt(currentLook);

      const pose = poseRef.current;
      const previous = captureAvatarPose(avatar);
      if (pose === 'spin') {
        yaw += delta * 2.4;
        avatar.stepAnimation(elapsed, 'idle');
      } else if (pose === 'walk') {
        avatar.stepAnimation(elapsed, 'walk');
      } else if (pose === 'wave' || pose === 'dance' || pose === 'cheer') {
        avatar.stepAnimation(elapsed, 'idle');
        stepEmoteAnimation(avatar, `emote_${pose}`, elapsed);
      } else {
        avatar.stepAnimation(elapsed, 'idle');
        avatar.parts.head.rotation.z = Math.sin(elapsed * 1.4) * 0.025;
        avatar.parts.torso.rotation.z = 0;
      }
      blendAvatarPose(previous, delta);
      avatar.root.rotation.y = yaw;
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      layersRef.current?.dispose();
      layersRef.current = null;
      internalsRef.current = null;
      avatar.dispose();
      avatarRef.current = null;
      podiumGeom.dispose();
      podiumMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, []);

  useEffect(() => { avatarRef.current?.updateColors(colors); }, [colors]);
  useEffect(() => { avatarRef.current?.setAccessories(accessories); }, [accessories]);

  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    void resolveAppearance(userId)
      .then((resolved) => {
        const avatar = avatarRef.current;
        if (!resolved || !avatar || cancelled) return;
        const registryLayers = resolved.descriptors.filter((d) => d.render && d.render.type !== 'primitive');
        layersRef.current?.dispose();
        layersRef.current = registryLayers.length > 0 ? applyAppearance(avatar, registryLayers) : null;
      })
      .catch(() => {
        // Keep locally resolved accessories when the manifest is unavailable.
      });
    return () => {
      cancelled = true;
      layersRef.current?.dispose();
      layersRef.current = null;
    };
  }, [userId]);

  useEffect(() => {
    if (!previewClothing) return;
    const avatar = avatarRef.current;
    if (avatar) applyClothingPreview(avatar, previewClothing);
  }, [previewClothing]);

  return <div ref={containerRef} className={className} data-testid="avatar-preview-canvas" />;
});

AvatarPreviewCanvas.displayName = 'AvatarPreviewCanvas';

export default AvatarPreviewCanvas;
