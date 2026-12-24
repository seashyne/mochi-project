// Paints creator clothing onto the 6-part rig. A garment is one texture mapped
// through the Mochi clothing template onto slightly inflated shells of the body
// boxes, so transparent pixels reveal the body colour and the shells follow the
// same shoulder/hip pivots as the parts they sit on. Appearance never touches
// the collider or the camera.

import { coverExplorer } from './explorerLook';
import * as THREE from 'three';
import type { HumanoidAvatarInstance, HumanoidPart } from './avatarBuilder';
import {
  CLOTHING_PARTS,
  CLOTHING_SLOTS,
  createClothingShellGeometry,
  type ClothingSlot
} from './clothingTemplate';

/** A resolved access URL, or an already decoded image (live try-on). */
export type ClothingSource = string | THREE.Texture | HTMLCanvasElement;

interface SlotState {
  sourceKey: unknown;
  shells: THREE.Mesh[];
  material: THREE.Material;
}

interface AvatarClothing {
  slots: Partial<Record<ClothingSlot, SlotState>>;
}

const avatarStates = new WeakMap<HumanoidAvatarInstance, AvatarClothing>();
const textureCache = new Map<string, THREE.Texture>();
const TEXTURE_CACHE_LIMIT = 64;

function configureTexture(texture: THREE.Texture): THREE.Texture {
  texture.colorSpace = THREE.SRGBColorSpace;
  // No mipmaps: high mip levels would blend neighbouring template regions
  // together and leave translucent halos along sleeve and side seams.
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

/** Loads a garment texture once per URL. Access URLs embed the content hash. */
export function loadClothingTexture(url: string): THREE.Texture {
  const cached = textureCache.get(url);
  if (cached) return cached;
  const texture = configureTexture(new THREE.TextureLoader().load(url));
  if (textureCache.size >= TEXTURE_CACHE_LIMIT) {
    const oldest = textureCache.keys().next().value;
    if (oldest) {
      textureCache.get(oldest)?.dispose();
      textureCache.delete(oldest);
    }
  }
  textureCache.set(url, texture);
  return texture;
}

function baseMesh(avatar: HumanoidAvatarInstance, part: HumanoidPart): THREE.Mesh | undefined {
  const material = avatar.materials[part];
  return avatar.parts[part].children.find(
    (child): child is THREE.Mesh => (child as THREE.Mesh).isMesh && (child as THREE.Mesh).material === material
  );
}

function clothingFor(avatar: HumanoidAvatarInstance): AvatarClothing {
  const existing = avatarStates.get(avatar);
  if (existing) return existing;
  const state: AvatarClothing = { slots: {} };
  avatarStates.set(avatar, state);
  const originalDispose = avatar.dispose;
  avatar.dispose = () => {
    clearClothing(avatar);
    originalDispose();
  };
  return state;
}

/** Idempotent per garment: repeating the same source, or passing null, is safe. */
export function setClothing(avatar: HumanoidAvatarInstance, slot: ClothingSlot, source: ClothingSource | null): void {
  const state = clothingFor(avatar);
  const sourceKey: unknown = typeof source === 'string' ? source : source instanceof THREE.Texture ? source.uuid : source;
  if (state.slots[slot]?.sourceKey === sourceKey) return;
  clearClothing(avatar, slot);
  if (source === null) return;

  const texture = typeof source === 'string'
    ? loadClothingTexture(source)
    : configureTexture(source instanceof THREE.Texture ? source : new THREE.Texture(source));
  texture.needsUpdate = true;
  const material = new THREE.MeshStandardMaterial({
    map: texture,
    transparent: true,
    roughness: 0.85,
    metalness: 0
  });
  const shells: THREE.Mesh[] = [];
  for (const part of CLOTHING_PARTS[slot]) {
    const base = baseMesh(avatar, part);
    if (!base) continue;
    const shell = new THREE.Mesh(createClothingShellGeometry(base.geometry, slot, part), material);
    shell.name = `__clothing_${slot}_${part}`;
    shell.position.copy(base.position);
    shell.rotation.copy(base.rotation);
    shell.scale.copy(base.scale);
    shell.castShadow = base.castShadow;
    avatar.parts[part].add(shell);
    shells.push(shell);
  }
  state.slots[slot] = { sourceKey, shells, material };
  coverExplorer(avatar.parts, material, [slot]);
}

/** Removes one garment, or every garment when no slot is given. */
export function clearClothing(avatar: HumanoidAvatarInstance, slot?: ClothingSlot): void {
  const state = avatarStates.get(avatar);
  if (!state) return;
  for (const target of slot ? [slot] : CLOTHING_SLOTS) {
    const entry = state.slots[target];
    if (!entry) continue;
    for (const shell of entry.shells) {
      shell.removeFromParent();
      shell.geometry.dispose();
    }
    coverExplorer(avatar.parts, entry.material, []);
    entry.material.dispose();
    delete state.slots[target];
  }
}
