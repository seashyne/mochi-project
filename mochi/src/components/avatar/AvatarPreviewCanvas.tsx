// Live WebGL preview of the humanoid avatar with drag-to-rotate turntable,
// camera framing (full/head), live emote/pose preview, and synchronous 3D portrait capture.

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { ResolvedAccessories } from '../../api/types';
import { HumanoidAvatarInstance, UserAvatarColors, buildHumanoidAvatar } from '../../engine/avatar/avatarBuilder';
import { applyAppearance, applyClothingPreview, type AppliedLayers } from '../../engine/avatar/assetRenderer';
import { resolveAppearance } from '../../engine/avatar/appearanceResolver';
import { stepEmoteAnimation } from '../../engine/avatar/avatarEmotes';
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
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 2.1, 6);
    camera.lookAt(0, 1.3, 0);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x1e2230, 1.15));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
    keyLight.position.set(3, 6, 4);
    keyLight.castShadow = true;
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    rimLight.position.set(-3.5, 4, -3.5);
    scene.add(rimLight);

    const podiumGeom = new THREE.CylinderGeometry(1.7, 1.7, 0.12, 40);
    const podiumMat = new THREE.MeshStandardMaterial({ color: 0x262932, roughness: 0.88 });
    const podium = new THREE.Mesh(podiumGeom, podiumMat);
    podium.position.y = -0.06;
    podium.receiveShadow = true;
    scene.add(podium);

    const avatar = buildHumanoidAvatar(colors, accessories);
    avatarRef.current = avatar;
    scene.add(avatar.root);

    let yaw = 0.36;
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
      targetPos.set(0, isHead ? 2.26 : 2.1, isHead ? 2.5 : 6.0);
      targetLook.set(0, isHead ? 2.08 : 1.3, 0);
      const lerpAlpha = Math.min(1, delta * 7);
      camera.position.lerp(targetPos, lerpAlpha);
      currentLook.lerp(targetLook, lerpAlpha);
      camera.lookAt(currentLook);

      const pose = poseRef.current;
      if (pose === 'spin') {
        yaw += delta * 2.4;
        avatar.stepAnimation(elapsed, 'idle');
      } else if (pose === 'walk') {
        if (!dragging) yaw += delta * 0.25;
        avatar.stepAnimation(elapsed, 'walk');
      } else if (pose === 'wave' || pose === 'dance' || pose === 'cheer') {
        if (!dragging) yaw += delta * 0.12;
        stepEmoteAnimation(avatar, `emote_${pose}`, elapsed);
      } else {
        if (!dragging) yaw += delta * 0.3;
        avatar.stepAnimation(elapsed, 'idle');
        avatar.parts.head.rotation.z = Math.sin(elapsed * 1.4) * 0.025;
        avatar.parts.torso.rotation.z = 0;
      }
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
