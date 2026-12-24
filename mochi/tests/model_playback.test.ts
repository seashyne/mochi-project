import { AnimationClip, Group, NumberKeyframeTrack, Scene } from 'three';
import { expect, it } from 'vitest';
import { mountModelAnimation, setModelAnimation, tickModelAnimations } from '../src/engine/assets/modelPlayback';
import { parseManifestObjects } from '../src/engine/scene/sceneLoader';

it('plays the authored model clip after loading a published manifest', () => {
  const [model] = parseManifestObjects(JSON.stringify({ objects: [{
    id: 'figure', type: 'model', assetUrl: 'https://models.tonnam.online/asset.glb', modelAnimation: 1
  }] }));
  expect(model.modelAnimation).toBe(1);
  const scene = new Scene();
  const container = new Group();
  const mesh = new Group();
  scene.add(container);
  container.add(mesh);
  const clips = [
    new AnimationClip('Move sideways', 2, [new NumberKeyframeTrack('.position[x]', [0, 2], [0, 20])]),
    new AnimationClip('Move up', 2, [new NumberKeyframeTrack('.position[y]', [0, 2], [0, 4])])
  ];
  setModelAnimation(container, model.modelAnimation ?? null);
  mountModelAnimation(container, mesh, clips);
  tickModelAnimations(scene, 0.5);
  expect(mesh.position.toArray()).toEqual([0, 1, 0]);
  tickModelAnimations(scene, 2);
  expect(mesh.position.y).toBe(1);
  setModelAnimation(container, null);
  tickModelAnimations(scene, 0.5);
  expect(mesh.position.y).toBe(0);
});
