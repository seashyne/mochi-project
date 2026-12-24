// Swaps one R6 body part for a creator GLB without touching the other five.
// The procedural mesh is hidden while the replacement is mounted inside the
// same part group, so clothing shells and animation pivots keep working.

import { coverExplorer } from './explorerLook';
import * as THREE from 'three';
import type { HumanoidAvatarInstance, HumanoidPart } from './avatarBuilder';
import { loadModelAsset } from '../assets/modelLoader';

interface PartLayer {
  url: string;
  cancelled: boolean;
  model: THREE.Group | null;
}

interface AvatarParts {
  layers: Partial<Record<HumanoidPart, PartLayer>>;
}

const states = new WeakMap<HumanoidAvatarInstance, AvatarParts>();

function baseMesh(avatar: HumanoidAvatarInstance, part: HumanoidPart): THREE.Mesh | undefined {
  const material = avatar.materials[part];
  return avatar.parts[part].children.find(
    (child): child is THREE.Mesh => (child as THREE.Mesh).isMesh && (child as THREE.Mesh).material === material
  );
}

function stateFor(avatar: HumanoidAvatarInstance): AvatarParts {
  const existing = states.get(avatar);
  if (existing) return existing;
  const state: AvatarParts = { layers: {} };
  states.set(avatar, state);
  const originalDispose = avatar.dispose;
  avatar.dispose = () => {
    for (const part of Object.keys(state.layers) as HumanoidPart[]) clearBodyPart(avatar, part);
    originalDispose();
  };
  return state;
}

/** Idempotent per part. Passing null restores the procedural mesh. */
export function setBodyPart(avatar: HumanoidAvatarInstance, part: HumanoidPart, url: string | null): void {
  const state = stateFor(avatar);
  if ((state.layers[part]?.url ?? '') === (url ?? '')) return;
  clearBodyPart(avatar, part);
  const base = baseMesh(avatar, part);
  if (!url) {
    if (base) base.visible = true;
    return;
  }
  if (base) base.visible = false;
  const layer: PartLayer = { url, cancelled: false, model: null };
  state.layers[part] = layer;
  coverExplorer(avatar.parts, layer, [part]);
  void loadModelAsset(url).then((model) => {
    if (layer.cancelled || state.layers[part] !== layer) return;
    layer.model = model;
    avatar.parts[part].add(model);
  }).catch(() => {
    // A missing asset falls back to the procedural part instead of hiding it.
    if (state.layers[part] === layer) clearBodyPart(avatar, part);
  });
}

export function clearBodyPart(avatar: HumanoidAvatarInstance, part: HumanoidPart): void {
  const layer = states.get(avatar)?.layers[part];
  if (!layer) return;
  layer.cancelled = true;
  coverExplorer(avatar.parts, layer, []);
  layer.model?.removeFromParent();
  const base = baseMesh(avatar, part);
  if (base) base.visible = true;
  delete states.get(avatar)?.layers[part];
}
