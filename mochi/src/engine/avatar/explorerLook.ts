// Built-in details are part of the default body, never synthetic inventory
// entries. An equipped layer takes precedence until its own owner releases it.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { HumanoidAvatarInstance, HumanoidPart } from './avatarBuilder';
import { detailGeometry, type DetailRecipe } from './explorerGeometry';
import * as design from './explorerDesign';

type Parts = HumanoidAvatarInstance['parts'];
interface Appearance {
  covers: Map<object, readonly string[]>;
  pieces: Array<{ mesh: THREE.Mesh; slots: string[] }>;
  eyes: THREE.Mesh;
}

const appearances = new WeakMap<Parts, Appearance>();

export function coverExplorer(parts: Parts, owner: object, slots: readonly string[]) {
  const state = appearances.get(parts);
  if (!state) return;
  if (slots.length) state.covers.set(owner, slots);
  else state.covers.delete(owner);
  const covered = new Set(Array.from(state.covers.values()).flat());
  for (const piece of state.pieces) {
    piece.mesh.visible = !covered.has('skin') && !piece.slots.some(slot => covered.has(slot));
  }
}

export function blinkExplorer(parts: Parts, seconds: number) {
  const state = appearances.get(parts);
  if (!state) return;
  const phase = Math.abs((seconds % 3.8) - 3.5);
  state.eyes.scale.y = Math.min(1, 0.08 + phase * 12);
}

export function dressExplorer(
  parts: Parts,
  bases: Record<HumanoidPart, THREE.Mesh>,
  jacketMaterial: THREE.MeshStandardMaterial
) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.76 });
  const pieces: Appearance['pieces'] = [];
  const geometries = new Map<DetailRecipe, THREE.BufferGeometry>();
  const sleeve = new RoundedBoxGeometry(0.404, 0.636, 0.405, 2, 0.098);
  function attach(parent: THREE.Object3D, mesh: THREE.Mesh, name: string, slots: string[]) {
    mesh.name = `explorer_${name}`;
    mesh.castShadow = true;
    parent.add(mesh);
    pieces.push({ mesh, slots });
    return mesh;
  }
  function detail(parent: THREE.Object3D, recipe: DetailRecipe, name: string, ...slots: string[]) {
    let geometry = geometries.get(recipe);
    if (!geometry) {
      geometry = detailGeometry(recipe);
      geometries.set(recipe, geometry);
    }
    return attach(parent, new THREE.Mesh(geometry, material), name, slots);
  }

  const face = detail(parts.head, design.expression, 'smile', 'head', 'headDecal', 'face');
  face.position.z = 0.275;
  face.castShadow = false;
  const eyes = detail(face, design.eyes, 'eyes');
  eyes.position.y = 0.005;
  eyes.castShadow = false;
  detail(bases.head, design.tousledHair, 'hair', 'hair', 'hat', 'headDecal');
  detail(bases.torso, design.jacket, 'jacket', 'shirt', 'waist');
  detail(bases.torso, design.trailPack, 'pack', 'back', 'shirt');
  for (const arm of [bases.leftArm, bases.rightArm]) {
    const upper = attach(arm, new THREE.Mesh(sleeve, jacketMaterial), 'sleeve', ['shirt']);
    upper.position.set(arm === bases.leftArm ? 0.012 : -0.012, 0.148, 0);
    detail(arm, design.cuff, 'cuff', 'shirt', 'wrist');
  }
  for (const leg of [bases.leftLeg, bases.rightLeg]) {
    detail(leg, design.sneakers, 'sneakers', 'pants');
  }
  appearances.set(parts, { covers: new Map(), pieces, eyes });
  return () => {
    appearances.delete(parts);
    geometries.forEach(geometry => geometry.dispose());
    material.dispose();
    sleeve.dispose();
  };
}
