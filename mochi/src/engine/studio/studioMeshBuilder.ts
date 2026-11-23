// Procedural Three.js mesh and material generator for Studio 3D objects
// Extracted to enforce Single Responsibility Principle and file length limits

import * as THREE from 'three';
import { StudioObject, StudioMaterial } from './types';
import { getMaterialTextureSet, getTextureSetFromUrl } from '../materials/materialTextures';
import { createTerrainData } from './terrainCodec';
import { buildTerrainGeometry, createTerrainMaterial } from './terrainMesh';
import { syncTerrainWaterSurface } from './terrainWaterAndPhysics';
import { buildSeatVisualMesh } from '../scene/objectMeshes';
import { buildLightObject } from './lightTypes';
import { buildCharacterRigMesh, buildToolStudioVisual } from './rigMeshBuilder';

function buildJointMarker(): THREE.Object3D {
  const group = new THREE.Group();
  const material = new THREE.MeshBasicMaterial({ color: 0xc084fc, wireframe: true });
  group.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), material));
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.7, 0.035, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xc084fc })
  );
  ring.rotation.x = Math.PI / 2;
  group.add(ring);
  return group;
}

function buildEmitterMarker(color: THREE.Color): THREE.Object3D {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(
    new THREE.ConeGeometry(0.45, 0.9, 12),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.7, roughness: 0.3 })
  ));
  group.add(new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  ));
  return group;
}

function buildSoundMarker(color: THREE.Color): THREE.Object3D {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 14, 12),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.65, roughness: 0.25 })
  ));
  for (const radius of [0.55, 0.85]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.03, 8, 24),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: radius < 0.7 ? 0.8 : 0.4 })
    );
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
  }
  return group;
}

export function createStudioMaterial(
  color: THREE.Color,
  matType?: StudioMaterial,
  texturePreset?: string | null,
  textureUrl?: string | null,
  transparency?: number
): THREE.Material {
  const applyOpacity = (mat: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial => {
    const t = typeof transparency === 'number' && Number.isFinite(transparency)
      ? Math.max(0, Math.min(1, transparency))
      : 0;
    if (t > 0) {
      mat.transparent = true;
      mat.opacity = Math.max(0, Math.min(1, 1 - t));
      mat.depthWrite = mat.opacity >= 0.99;
    }
    return mat;
  };
  const textures = textureUrl
    ? getTextureSetFromUrl(textureUrl)
    : getMaterialTextureSet(texturePreset);
  if (textures?.map) {
    return applyOpacity(new THREE.MeshStandardMaterial({
      map: textures.map,
      normalMap: textures.normalMap,
      roughnessMap: textures.roughnessMap,
      color: new THREE.Color('#ffffff'),
      roughness: 0.9,
      metalness: 0.05
    }));
  }

  switch (matType) {
    case 'neon':
      return applyOpacity(new THREE.MeshStandardMaterial({
        color,
        roughness: 0.2,
        metalness: 0.1,
        emissive: color,
        emissiveIntensity: 0.85
      }));
    case 'metal':
      return applyOpacity(new THREE.MeshStandardMaterial({
        color,
        roughness: 0.2,
        metalness: 0.95
      }));
    case 'glass':
      return applyOpacity(new THREE.MeshStandardMaterial({
        color,
        roughness: 0.1,
        metalness: 0.1,
        transparent: true,
        opacity: 0.5
      }));
    case 'wood':
      return applyOpacity(new THREE.MeshStandardMaterial({
        color,
        roughness: 0.85,
        metalness: 0.05
      }));
    case 'plastic':
    default:
      return applyOpacity(new THREE.MeshStandardMaterial({
        color,
        roughness: 0.45,
        metalness: 0.1
      }));
  }
}

function buildWedgeGeometry(): THREE.BufferGeometry {
  // Right triangle rising toward +X, extruded across Z, then centred so the
  // slope passes through the local origin (which the ramp collider relies on).
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, -0.5);
  shape.lineTo(0.5, -0.5);
  shape.lineTo(0.5, 0.5);
  shape.closePath();
  const geom = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  geom.translate(0, 0, -0.5);
  return geom;
}

export function buildObjectMesh(obj: StudioObject): THREE.Object3D {
  const color = new THREE.Color(obj.color);

  const isGroupOnly = obj.type === 'model' || obj.type === 'folder' || obj.type === 'proximity_prompt'
    || obj.type === 'billboard_gui' || obj.type === 'surface_gui' || obj.type === 'highlight'
    || obj.type === 'module_script' || obj.type === 'remote_event' || obj.type === 'remote_function'
    || obj.type === 'bindable_event';
  if (isGroupOnly) return new THREE.Group();
  if (obj.type === 'tool') return buildToolStudioVisual(obj);
  if (obj.type === 'terrain') {
    const terrainData = obj.terrain ?? createTerrainData();
    if (terrainData.streaming?.enabled) return new THREE.Group();
    const mesh = new THREE.Mesh(buildTerrainGeometry(terrainData), createTerrainMaterial());
    syncTerrainWaterSurface(mesh, terrainData);
    return mesh;
  }
  if (obj.type === 'constraint') return buildJointMarker();
  if (obj.type === 'particle') return buildEmitterMarker(color);
  if (obj.type === 'sound') return buildSoundMarker(color);
  if (obj.type === 'light') return buildLightObject(obj.light, true);
  if (obj.type === 'agent') return buildCharacterRigMesh(obj);

  const baseMaterial = createStudioMaterial(
    color,
    obj.material,
    obj.materialTexture,
    obj.textureUrl,
    obj.transparency
  );
  const built = buildPrimitiveMesh(obj, color, baseMaterial);
  const castShadow = obj.castShadow !== false;
  built.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = castShadow;
    }
  });
  return built;
}

function buildPrimitiveMesh(
  obj: StudioObject,
  color: THREE.Color,
  baseMaterial: THREE.Material
): THREE.Object3D {

  switch (obj.type) {
    case 'platform':
    case 'block': {
      const geom = new THREE.BoxGeometry(1, 1, 1);
      return new THREE.Mesh(geom, baseMaterial);
    }
    case 'sphere': {
      const geom = new THREE.SphereGeometry(0.5, 24, 16);
      return new THREE.Mesh(geom, baseMaterial);
    }
    case 'cylinder': {
      const geom = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
      return new THREE.Mesh(geom, baseMaterial);
    }
    case 'ramp': {
      const geom = buildWedgeGeometry();
      return new THREE.Mesh(geom, baseMaterial);
    }
    case 'coin': {
      const geom = new THREE.CylinderGeometry(0.5, 0.5, 0.2, 24);
      const mesh = new THREE.Mesh(geom, baseMaterial);
      mesh.rotation.z = Math.PI / 2;
      return mesh;
    }
    case 'jump_pad': {
      const group = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 0.7, 0.2, 16),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
      );
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.2, 0.5, 16),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.11;
      group.add(base);
      group.add(ring);
      return group;
    }
    case 'hazard': {
      const geom = new THREE.BoxGeometry(1, 0.2, 1);
      const hazardMat = obj.material
        ? baseMaterial
        : new THREE.MeshStandardMaterial({
            color,
            roughness: 0.2,
            emissive: color,
            emissiveIntensity: 0.4
          });
      return new THREE.Mesh(geom, hazardMat);
    }
    case 'spawn': {
      const geom = new THREE.CylinderGeometry(0.7, 0.7, 0.15, 24);
      return new THREE.Mesh(geom, baseMaterial);
    }
    case 'seat':
    case 'vehicle_seat':
      return buildSeatVisualMesh(baseMaterial, obj.type === 'vehicle_seat', obj.castShadow !== false);
    default:
      return new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), baseMaterial);
  }
}

export function applyMeshAppearance(mesh: THREE.Object3D, obj: StudioObject): void {
  const inWorkspace = (obj.serviceId ?? 'workspace') === 'workspace';
  const isContainerOnly =
    obj.type === 'folder' ||
    obj.type === 'proximity_prompt' ||
    obj.type === 'billboard_gui' ||
    obj.type === 'surface_gui' ||
    obj.type === 'highlight' ||
    obj.type === 'module_script' ||
    obj.type === 'remote_event' ||
    obj.type === 'remote_function' ||
    obj.type === 'bindable_event';
  mesh.visible = inWorkspace && !isContainerOnly;
  mesh.castShadow = obj.castShadow !== false;
  if (mesh instanceof THREE.Mesh && mesh.material instanceof THREE.MeshStandardMaterial) {
    if (obj.type === 'terrain' || mesh.material.vertexColors) {
      mesh.material.color.set(0xffffff);
    } else {
      mesh.material.color.set(obj.color);
    }
    const t = typeof obj.transparency === 'number' && Number.isFinite(obj.transparency)
      ? Math.max(0, Math.min(1, obj.transparency))
      : 0;
    const isGlass = obj.material === 'glass';
    mesh.material.transparent = isGlass || t > 0;
    mesh.material.opacity = isGlass && t === 0 ? 0.5 : Math.max(0, Math.min(1, 1 - t));
    mesh.material.depthWrite = mesh.material.opacity >= 0.99;
    mesh.material.needsUpdate = true;
  }
}
