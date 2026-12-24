// One full-body skin texture across all six R6 parts. It sits on 2%-inflated
// shells underneath the 6%-inflated shirt/pants shells, so garments layer over
// the skin. Transparent skin pixels reveal the part's own colour.

import { coverExplorer } from './explorerLook';
import * as THREE from 'three';
import type { HumanoidAvatarInstance, HumanoidPart } from './avatarBuilder';
import { SKIN_PARTS, createSkinShellGeometry } from './skinTemplate';

export type SkinSource = string | THREE.Texture | HTMLCanvasElement;

interface SkinState {
  sourceKey: unknown;
  shells: THREE.Mesh[];
  material: THREE.Material;
}


function baseMesh(avatar: HumanoidAvatarInstance, part: HumanoidPart): THREE.Mesh | undefined {
  const material = avatar.materials[part];
  return avatar.parts[part].children.find(
    (child): child is THREE.Mesh => (child as THREE.Mesh).isMesh && (child as THREE.Mesh).material === material
  );
}

const weakHolders = new WeakMap<HumanoidAvatarInstance, { current: SkinState | null }>();

function holderOf(avatar: HumanoidAvatarInstance): { current: SkinState | null } {
  const existing = weakHolders.get(avatar);
  if (existing) return existing;
  const holder: { current: SkinState | null } = { current: null };
  weakHolders.set(avatar, holder);
  const originalDispose = avatar.dispose;
  avatar.dispose = () => {
    clearSkin(avatar);
    originalDispose();
  };
  return holder;
}

function configureTexture(texture: THREE.Texture): THREE.Texture {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

/** Idempotent: the same source never rebuilds the shells. */
export function setSkin(avatar: HumanoidAvatarInstance, source: SkinSource | null): void {
  const holder = holderOf(avatar);
  const sourceKey: unknown = typeof source === 'string' ? source : source instanceof THREE.Texture ? source.uuid : source;
  if (holder.current?.sourceKey === sourceKey) return;
  clearSkin(avatar);
  if (source === null) return;

  const texture = typeof source === 'string'
    ? configureTexture(new THREE.TextureLoader().load(source))
    : configureTexture(source instanceof THREE.Texture ? source : new THREE.Texture(source));
  texture.needsUpdate = true;
  const material = new THREE.MeshStandardMaterial({
    map: texture, transparent: true, roughness: 0.85, metalness: 0
  });
  const shells: THREE.Mesh[] = [];
  for (const part of SKIN_PARTS) {
    const base = baseMesh(avatar, part);
    if (!base) continue;
    const shell = new THREE.Mesh(createSkinShellGeometry(base.geometry, part), material);
    shell.name = `__skin_${part}`;
    shell.position.copy(base.position);
    shell.rotation.copy(base.rotation);
    shell.scale.copy(base.scale);
    shell.castShadow = base.castShadow;
    avatar.parts[part].add(shell);
    shells.push(shell);
  }
  holder.current = { sourceKey, shells, material };
  coverExplorer(avatar.parts, material, ['skin']);
}

/** Removes the skin layer, restoring the part colours underneath. */
export function clearSkin(avatar: HumanoidAvatarInstance): void {
  const holder = weakHolders.get(avatar);
  const entry = holder?.current;
  if (!entry) return;
  for (const shell of entry.shells) {
    shell.removeFromParent();
    shell.geometry.dispose();
  }
  coverExplorer(avatar.parts, entry.material, []);
  entry.material.dispose();
  if (holder) holder.current = null;
}
