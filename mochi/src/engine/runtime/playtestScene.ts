import { tickModelAnimations } from '../assets/modelPlayback';
// Three.js stage for a playtest session: renderer, lit scene, grid floor and orbit camera.

import * as THREE from 'three';
import { resolveAssetBase } from '../../config/assets';
import { FollowCamera } from '../camera/followCamera';
import { EnvironmentState } from '../environment/environmentTypes';
import { SceneEnvironment } from '../environment/SceneEnvironment';
import { PostProcessingPipeline } from '../rendering/PostProcessingPipeline';

export interface PlaytestSceneBundle {
  canvas: HTMLCanvasElement;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  followCamera: FollowCamera;
  environment: SceneEnvironment;
  pipeline: PostProcessingPipeline;
  resize: () => void;
  attachControls: () => () => void;
  tickAnimations: (dt: number) => void;
  dispose: () => void;
}

// The editor plate is dark grey; the sky has to sit well below it or the
// ground reads as empty space in a small viewport.
const SKY = 0x161e2e;

export function createPlaytestScene(canvas: HTMLCanvasElement, state: EnvironmentState): PlaytestSceneBundle {
  const width = canvas.clientWidth || 800;
  const height = canvas.clientHeight || 450;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2));
  renderer.setSize(width, height, false);
  if (renderer.shadowMap) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 70, 190);

  const environment = new SceneEnvironment(scene, state);
  void environment.apply(state, renderer, { assetBase: resolveAssetBase() });

  const camera = new THREE.PerspectiveCamera(62, width / height, 0.1, 1000);
  camera.position.set(0, 9, 15);

  const pipeline = new PostProcessingPipeline(renderer, scene, camera, {
    bloomEnabled: state.bloomEnabled,
    bloomIntensity: state.bloomIntensity,
    bloomThreshold: state.bloomThreshold,
    contrast: state.contrast ?? 1.05,
    saturation: state.saturation ?? 1.15,
    tintColor: state.tintColor
  });

  const grid = new THREE.GridHelper(80, 80, 0x6366f1, 0x334155);
  // Sit just above the plate top so the two coplanar surfaces never z-fight.
  grid.position.y = 0.002;
  grid.visible = false;
  scene.add(grid);

  const followCamera = new FollowCamera({ radius: 7.5, phi: 1.12, heightOffset: 1.5, smoothSpeed: 14 });

  const resize = () => {
    const nextWidth = canvas.clientWidth || 800;
    const nextHeight = canvas.clientHeight || 450;
    camera.aspect = nextWidth / nextHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(nextWidth, nextHeight, false);
    pipeline.setSize(nextWidth, nextHeight);
  };

  // The modal animates in, so the first measured size can be stale.
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  observer?.observe(canvas);

  const attachControls = () => {
    let pointerId: number | null = null;
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (event: PointerEvent) => {
      if (pointerId !== null || (event.button !== 0 && event.button !== 2)) return;
      pointerId = event.pointerId;
      lastX = event.clientX;
      lastY = event.clientY;
      canvas.setPointerCapture(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      followCamera.orbit(dx, dy);
    };
    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return;
      pointerId = null;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      followCamera.zoom(Math.sign(event.deltaY) * 0.8);
    };

    const onContextMenu = (event: Event) => event.preventDefault();
    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('lostpointercapture', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('lostpointercapture', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  };

  const dispose = () => {
    observer?.disconnect();
    pipeline.dispose();
    renderer.dispose();
    scene.clear();
    environment.dispose();
  };

  return {
    canvas, renderer, scene, camera, followCamera, environment, pipeline, resize, attachControls, dispose,
    tickAnimations: (dt) => tickModelAnimations(scene, dt)
  };
}
