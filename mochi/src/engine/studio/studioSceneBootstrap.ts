// Renderer/Scene/Camera/PostProcessing bootstrap and pointer adapter helpers for StudioScene.

import * as THREE from 'three';
import { configureModelLoader } from '../assets/modelLoader';
import { StudioCameraRig } from './studioViewportInput';
import { addFallbackRigAndGrid } from './studioSceneFx';
import { PostProcessingPipeline } from '../rendering/PostProcessingPipeline';
import { attachStudioScenePointer, type StudioScenePointerHost } from './studioScenePointer';

export interface StudioViewportCore {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  cameraRig: StudioCameraRig;
  pipeline: PostProcessingPipeline;
}

export function createStudioViewportCore(canvas: HTMLCanvasElement): StudioViewportCore {
  const width = canvas.clientWidth || 800;
  const height = canvas.clientHeight || 500;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  renderer.setPixelRatio(Math.min(dpr, 2));
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  if (renderer.shadowMap) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  configureModelLoader(renderer);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x16181e);
  const camera = new THREE.PerspectiveCamera(50, width / height, 0.25, 4000);
  const cameraRig = new StudioCameraRig(camera);
  addFallbackRigAndGrid(scene);
  const pipeline = new PostProcessingPipeline(renderer, scene, camera);

  return { renderer, scene, camera, cameraRig, pipeline };
}

export function bindStudioScenePointer(host: StudioScenePointerHost): () => void {
  return attachStudioScenePointer(host);
}
