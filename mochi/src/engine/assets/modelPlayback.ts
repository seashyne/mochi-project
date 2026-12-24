import { AnimationMixer, type AnimationClip, type Object3D, type Scene } from 'three';

type MountedModel = { root: Object3D; clips: readonly AnimationClip[]; mixer: AnimationMixer };
const mounted = new WeakMap<Object3D, MountedModel>();
const requested = new WeakMap<Object3D, number | null>();
const playing = new WeakMap<Scene, Set<Object3D>>();

function sceneOf(object: Object3D): Scene | undefined {
  while (object.parent) object = object.parent;
  return (object as Scene).isScene ? object as Scene : undefined;
}

export function setModelAnimation(container: Object3D, index: number | null): void {
  requested.set(container, index);
  const model = mounted.get(container);
  if (!model) return;
  model.mixer.stopAllAction();
  const clip = index === null ? undefined : model.clips[index];
  const scene = sceneOf(container);
  if (!scene) return;
  if (clip) {
    model.mixer.clipAction(clip).reset().play();
    model.mixer.update(0);
    let models = playing.get(scene);
    if (!models) playing.set(scene, models = new Set());
    models.add(container);
  } else {
    playing.get(scene)?.delete(container);
  }
}

export function mountModelAnimation(container: Object3D, root: Object3D, clips: readonly AnimationClip[]): void {
  if (!clips.length) return;
  mounted.set(container, { root, clips, mixer: new AnimationMixer(root) });
  setModelAnimation(container, requested.get(container) ?? null);
}

export function clearModelAnimation(container: Object3D): void {
  const model = mounted.get(container);
  if (!model) return;
  setModelAnimation(container, null);
  model.mixer.uncacheRoot(model.root);
  mounted.delete(container);
}

export function tickModelAnimations(scene: Scene, dt: number): void {
  const models = playing.get(scene);
  if (!models) return;
  for (const container of models) {
    const model = mounted.get(container);
    if (!model || sceneOf(container) !== scene) {
      models.delete(container);
      continue;
    }
    model.mixer.update(dt);
  }
}
