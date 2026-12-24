// Face/head decals reuse the skin canvas: only the six head rectangles are
// painted, on a 4% shell above the skin (2%) and below accessories. The same UV
// layout means one texture can be a skin, a face paint, or both layered.

import { coverExplorer } from './explorerLook';
import * as THREE from 'three';
import type { HumanoidAvatarInstance } from './avatarBuilder';
import { buildSkinLayout, createSkinShellGeometry, SKIN_TEMPLATE_SIZE } from './skinTemplate';

export const HEAD_DECAL_SIZE = SKIN_TEMPLATE_SIZE;
/** The head regions of the skin layout, reused verbatim by the decal canvas. */
export const buildHeadDecalLayout = () => buildSkinLayout().filter((region) => region.part === 'head');

/** Draws the six head regions with their own numbers; all other faces stay clear. */
export function drawHeadDecalDraft(ctx: CanvasRenderingContext2D, artwork: CanvasImageSource | null, size = HEAD_DECAL_SIZE): void {
  ctx.clearRect(0, 0, size, size);
  if (artwork) ctx.drawImage(artwork, 0, 0, size, size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  buildHeadDecalLayout().forEach((region, index) => {
    const { u0, v0, u1, v1 } = region.rect;
    const x = u0 * size;
    const y = (1 - v1) * size;
    const w = (u1 - u0) * size;
    const h = (v1 - v0) * size;
    if (!artwork) {
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(x, y, w, h);
    }
    ctx.lineWidth = Math.max(2, size / 512);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.strokeRect(x, y, w, h);
    const label = String(index + 1);
    ctx.font = `700 ${Math.max(12, Math.min(32, Math.min(w, h) * 0.28))}px system-ui, sans-serif`;
    ctx.lineWidth = Math.max(3, size / 256);
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.strokeText(label, x + w / 2, y + h / 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x + w / 2, y + h / 2);
  });
}

export type HeadDecalSource = string | THREE.Texture | HTMLCanvasElement;

interface DecalState {
  sourceKey: unknown;
  shell: THREE.Mesh | null;
  material: THREE.Material | null;
}

const states = new WeakMap<HumanoidAvatarInstance, DecalState>();

function stateOf(avatar: HumanoidAvatarInstance): DecalState {
  const existing = states.get(avatar);
  if (existing) return existing;
  const state: DecalState = { sourceKey: null, shell: null, material: null };
  states.set(avatar, state);
  const originalDispose = avatar.dispose;
  avatar.dispose = () => {
    clearHeadDecal(avatar);
    originalDispose();
  };
  return state;
}

/** Idempotent: the same source never rebuilds the head shell. */
export function setHeadDecal(avatar: HumanoidAvatarInstance, source: HeadDecalSource | null): void {
  const state = stateOf(avatar);
  const sourceKey: unknown = typeof source === 'string' ? source : source instanceof THREE.Texture ? source.uuid : source;
  if (state.sourceKey === sourceKey) return;
  clearHeadDecal(avatar);
  if (source === null) return;

  const texture = typeof source === 'string'
    ? new THREE.TextureLoader().load(source)
    : source instanceof THREE.Texture ? source : new THREE.Texture(source);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  const material = new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.85, metalness: 0 });
  const materialBase = avatar.parts.head.children.find(
    (child): child is THREE.Mesh => (child as THREE.Mesh).isMesh && (child as THREE.Mesh).material === avatar.materials.head
  );
  if (!materialBase) return;
  const shell = new THREE.Mesh(createSkinShellGeometry(materialBase.geometry, 'head', 1.04), material);
  shell.name = '__head_decal';
  shell.position.copy(materialBase.position);
  shell.rotation.copy(materialBase.rotation);
  shell.scale.copy(materialBase.scale);
  avatar.parts.head.add(shell);
  state.sourceKey = sourceKey;
  state.shell = shell;
  coverExplorer(avatar.parts, state, ['headDecal']);
  state.material = material;
}

/** Removes the decal, leaving the skin and part colour visible. */
export function clearHeadDecal(avatar: HumanoidAvatarInstance): void {
  const state = states.get(avatar);
  if (!state) return;
  coverExplorer(avatar.parts, state, []);
  state.shell?.removeFromParent();
  state.shell?.geometry.dispose();
  state.material?.dispose();
  state.sourceKey = null;
  state.shell = null;
  state.material = null;
}
