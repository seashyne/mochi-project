// Scene meshes for placed objects. Split out of sceneLoader so manifest parsing
// and geometry construction can grow independently; the loader re-exports this so
// existing importers keep working.

import * as THREE from 'three';
import { StudioObject } from '../studio/types';
import { buildTerrainGeometry, createTerrainMaterial } from '../studio/terrainMesh';
import { syncTerrainWaterSurface } from '../studio/terrainWaterAndPhysics';
import {
  buildCornerWedgeGeometry,
  buildCsgBufferGeometry,
  buildTrussGeometry,
  buildWedgeGeometry
} from '../studio/partGeometries';
import { createRuntimeMaterial } from './runtimeMaterial';
import { applyMetricUvScale } from '../materials/metricUvScale';
import { buildLightObject } from '../studio/lightTypes';
import { buildCharacterRigMesh } from '../studio/rigMeshBuilder';

// Per-type shading used when an object asks for no surface. Kept here rather than in
// the branches so a live material swap (a script setting `Material`) gets the same
// numbers as the mesh built at load.
const SHADING: Partial<Record<StudioObject['type'], THREE.MeshStandardMaterialParameters>> = {
  block: { roughness: 0.48, metalness: 0.06 },
  platform: { roughness: 0.48, metalness: 0.06 },
  coin: { roughness: 0.2, metalness: 0.9 },
  spawn: { roughness: 0.3, metalness: 0.7 },
  agent: { roughness: 0.4, metalness: 0.15 },
  jump_pad: { roughness: 0.5 }
};

/** The material for an object, including any surface it asks for. */
export function materialFor(obj: StudioObject): THREE.Material {
  const color = new THREE.Color(obj.color);
  const fallback: THREE.MeshStandardMaterialParameters = {
    color,
    ...(SHADING[obj.type] ?? {})
  };
  if (obj.type === 'hazard') {
    fallback.emissive = color;
    fallback.emissiveIntensity = 0.5;
  }
  return createRuntimeMaterial(obj, fallback, false, color);
}

export function buildObjectMesh(obj: StudioObject): THREE.Object3D {
  const built = buildObjectMeshRaw(obj);
  applyMetricUvScale(built, obj);
  if (obj.visible === false) built.visible = false;
  return built;
}

function buildObjectMeshRaw(obj: StudioObject): THREE.Object3D {
  const color = new THREE.Color(obj.color);
  if (obj.type === 'terrain' && obj.terrain) {
    if (obj.terrain.streaming?.enabled) return new THREE.Group();
    const mesh = new THREE.Mesh(buildTerrainGeometry(obj.terrain), createTerrainMaterial());
    syncTerrainWaterSurface(mesh, obj.terrain);
    return mesh;
  }
  // Non-geometry containers and attached runtime components carry no solid mesh.
  if (
    obj.type === 'constraint' ||
    obj.type === 'particle' ||
    obj.type === 'sound' ||
    obj.type === 'folder' ||
    obj.type === 'proximity_prompt' ||
    obj.type === 'billboard_gui' ||
    obj.type === 'surface_gui' ||
    obj.type === 'highlight' ||
    obj.type === 'script' ||
    obj.type === 'local_script' ||
    obj.type === 'module_script' ||
    obj.type === 'remote_event' ||
    obj.type === 'remote_function' ||
    obj.type === 'bindable_event' ||
    obj.type === 'tool'
  ) {
    return new THREE.Group();
  }
  const castsShadow = obj.castShadow !== false;
  if (obj.csgMesh && obj.csgMesh.positions.length >= 9) {
    const mesh = new THREE.Mesh(buildCsgBufferGeometry(obj.csgMesh), materialFor(obj));
    mesh.castShadow = castsShadow;
    mesh.receiveShadow = true;
    return mesh;
  }
  switch (obj.type) {
    case 'platform':
    case 'block': {
      const geom = new THREE.BoxGeometry(1, 1, 1);
      const mesh = new THREE.Mesh(geom, materialFor(obj));
      mesh.castShadow = castsShadow;
      mesh.receiveShadow = true;
      return mesh;
    }
    case 'coin': {
      const geom = new THREE.CylinderGeometry(0.5, 0.5, 0.2, 24);
      const mesh = new THREE.Mesh(geom, materialFor(obj));
      mesh.rotation.z = Math.PI / 2;
      mesh.castShadow = castsShadow;
      mesh.receiveShadow = true;
      return mesh;
    }
    case 'jump_pad': {
      const group = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 0.7, 0.2, 20),
        materialFor(obj)
      );
      base.castShadow = castsShadow;
      base.receiveShadow = true;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.24, 0.52, 24),
        new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.11;
      group.add(base);
      group.add(ring);
      return group;
    }
    case 'hazard': {
      const geom = new THREE.BoxGeometry(1, 1, 1);
      const mesh = new THREE.Mesh(geom, materialFor(obj));
      mesh.castShadow = castsShadow;
      mesh.receiveShadow = true;
      return mesh;
    }
    case 'spawn': {
      const group = new THREE.Group();
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.52, 1, 32), materialFor(obj));
      pad.castShadow = castsShadow;
      pad.receiveShadow = true;
      const rim = new THREE.Mesh(
        new THREE.RingGeometry(0.36, 0.45, 32),
        new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.72, side: THREE.DoubleSide })
      );
      rim.rotation.x = -Math.PI / 2;
      rim.position.y = 0.505;
      group.add(pad);
      group.add(rim);
      return group;
    }
    case 'light':
      return buildLightObject(obj.light, false);
    case 'agent': {
      if (obj.rig) return buildCharacterRigMesh(obj);
      // Capsule fallback when an agent has no authored rig definition.
      const geom = new THREE.CapsuleGeometry(0.35, 0.9, 4, 12);
      const mesh = new THREE.Mesh(geom, materialFor(obj));
      mesh.castShadow = castsShadow;
      mesh.receiveShadow = true;
      return mesh;
    }
    case 'sphere': {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), materialFor(obj));
      mesh.castShadow = castsShadow;
      mesh.receiveShadow = true;
      return mesh;
    }
    case 'cylinder': {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 24), materialFor(obj));
      mesh.castShadow = castsShadow;
      mesh.receiveShadow = true;
      return mesh;
    }
    case 'ramp':
    case 'corner_wedge':
    case 'truss': {
      const geom =
        obj.type === 'ramp'
          ? buildWedgeGeometry()
          : obj.type === 'corner_wedge'
            ? buildCornerWedgeGeometry()
            : buildTrussGeometry();
      const mesh = new THREE.Mesh(geom, materialFor(obj));
      mesh.castShadow = castsShadow;
      mesh.receiveShadow = true;
      return mesh;
    }
    case 'model':
      return new THREE.Group();
    case 'seat':
    case 'vehicle_seat':
      return buildSeatVisualMesh(materialFor(obj), obj.type === 'vehicle_seat', castsShadow);
    default: {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), materialFor(obj));
      mesh.castShadow = castsShadow;
      mesh.receiveShadow = true;
      return mesh;
    }
  }
}

/** Shared seat geometry (cushion + backrest + vehicle front pointer). */
export function buildSeatVisualMesh(
  material: THREE.Material,
  isVehicle: boolean,
  castsShadow = true
): THREE.Group {
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  base.castShadow = castsShadow;
  base.receiveShadow = true;
  group.add(base);

  const backrest = new THREE.Mesh(new THREE.BoxGeometry(1, 0.75, 0.2), material);
  backrest.position.set(0, 0.75, -0.4);
  backrest.castShadow = castsShadow;
  group.add(backrest);

  if (isVehicle) {
    const front = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.4, 8),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    front.rotation.x = Math.PI / 2;
    front.position.set(0, 0.65, 0.45);
    group.add(front);
  }
  return group;
}
