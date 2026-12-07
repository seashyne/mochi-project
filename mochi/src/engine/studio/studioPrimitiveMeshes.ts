// Primitive & editor marker geometry builders extracted from studioMeshBuilder.ts for SRP.

import * as THREE from 'three';
import type { StudioObject } from './types';
import { buildSeatVisualMesh } from '../scene/objectMeshes';
import {
  buildCornerWedgeGeometry,
  buildCsgBufferGeometry,
  buildTrussGeometry,
  buildWedgeGeometry
} from './partGeometries';

export function buildJointMarker(): THREE.Object3D {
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

export function buildEmitterMarker(color: THREE.Color): THREE.Object3D {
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

export function buildSoundMarker(color: THREE.Color): THREE.Object3D {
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

export function buildPrimitiveMesh(
  obj: StudioObject,
  color: THREE.Color,
  baseMaterial: THREE.Material
): THREE.Object3D {
  if (obj.csgMesh && obj.csgMesh.positions.length >= 9) {
    return new THREE.Mesh(buildCsgBufferGeometry(obj.csgMesh), baseMaterial);
  }

  switch (obj.type) {
    case 'platform':
    case 'block': {
      const geom = new THREE.BoxGeometry(1, 1, 1);
      return new THREE.Mesh(geom, baseMaterial);
    }
    case 'sphere': {
      const geom = new THREE.SphereGeometry(0.5, 32, 24);
      return new THREE.Mesh(geom, baseMaterial);
    }
    case 'cylinder': {
      const geom = new THREE.CylinderGeometry(0.5, 0.5, 1, 36);
      return new THREE.Mesh(geom, baseMaterial);
    }
    case 'ramp': {
      const geom = buildWedgeGeometry();
      return new THREE.Mesh(geom, baseMaterial);
    }
    case 'corner_wedge': {
      const geom = buildCornerWedgeGeometry();
      return new THREE.Mesh(geom, baseMaterial);
    }
    case 'truss': {
      const geom = buildTrussGeometry();
      return new THREE.Mesh(geom, baseMaterial);
    }
    case 'coin': {
      const geom = new THREE.CylinderGeometry(0.5, 0.5, 0.2, 36);
      const mesh = new THREE.Mesh(geom, baseMaterial);
      mesh.rotation.z = Math.PI / 2;
      return mesh;
    }
    case 'jump_pad': {
      const group = new THREE.Group();
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.6, 0.7, 0.2, 32),
        baseMaterial
      );
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.2, 0.5, 32),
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
      const hasSurface = Boolean(
        obj.material || obj.materialTexture || obj.textureUrl ||
        obj.normalTextureUrl || obj.roughnessTextureUrl || obj.metalnessTextureUrl || obj.aoTextureUrl
      );
      if (hasSurface) {
        if (
          (!obj.material || obj.material === 'plastic') &&
          baseMaterial instanceof THREE.MeshStandardMaterial
        ) {
          baseMaterial.emissive = color.clone();
          baseMaterial.emissiveIntensity = 0.5;
        }
        return new THREE.Mesh(geom, baseMaterial);
      }
      return new THREE.Mesh(
        geom,
        new THREE.MeshStandardMaterial({
          color,
          roughness: 0.2,
          emissive: color,
          emissiveIntensity: 0.5
        })
      );
    }
    case 'spawn': {
      const geom = new THREE.CylinderGeometry(0.5, 0.5, 1, 48);
      return new THREE.Mesh(geom, baseMaterial);
    }
    case 'seat':
    case 'vehicle_seat':
      return buildSeatVisualMesh(baseMaterial, obj.type === 'vehicle_seat', obj.castShadow !== false);
    default:
      return new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), baseMaterial);
  }
}
