// Visual builders for Studio 6-face resize orbs, contrast rims, stems, and generous hit proxies.
import * as THREE from 'three';

export type FaceAxis = 'x' | 'y' | 'z';
export interface FaceHandleSpec {
  axis: FaceAxis;
  sign: 1 | -1;
  color: number;
}

export const FACE_HANDLES: FaceHandleSpec[] = [
  { axis: 'x', sign: 1, color: 0xef4444 },
  { axis: 'x', sign: -1, color: 0xef4444 },
  { axis: 'y', sign: 1, color: 0x22c55e },
  { axis: 'y', sign: -1, color: 0x22c55e },
  { axis: 'z', sign: 1, color: 0x38bdf8 },
  { axis: 'z', sign: -1, color: 0x38bdf8 }
];

export interface FaceHandleVisual {
  spec: FaceHandleSpec;
  anchor: THREE.Group;
  orb: THREE.Mesh;
  rim: THREE.Mesh;
  stem: THREE.Mesh;
  pickMesh: THREE.Mesh;
}

export function createFaceHandleVisuals(group: THREE.Group): FaceHandleVisual[] {
  const orbGeo = new THREE.SphereGeometry(0.24, 18, 14);
  const rimGeo = new THREE.SphereGeometry(0.29, 18, 14);
  const stemGeo = new THREE.CylinderGeometry(0.038, 0.038, 1, 8);
  const pickGeo = new THREE.SphereGeometry(0.56, 10, 8);

  const pickMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false
  });
  pickMat.colorWrite = false;

  const rimMat = new THREE.MeshBasicMaterial({
    color: 0x0b1220,
    side: THREE.BackSide,
    depthTest: false,
    toneMapped: false
  });

  const visuals: FaceHandleVisual[] = [];
  for (const spec of FACE_HANDLES) {
    const anchor = new THREE.Group();
    anchor.userData = { studioHelper: true, faceAxis: spec.axis, faceSign: spec.sign };

    const orbMat = new THREE.MeshBasicMaterial({ color: spec.color, depthTest: false, toneMapped: false });
    const stemMat = new THREE.MeshBasicMaterial({
      color: spec.color,
      transparent: true,
      opacity: 0.85,
      depthTest: false,
      toneMapped: false
    });

    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.renderOrder = 998;
    rim.raycast = () => undefined;

    const orb = new THREE.Mesh(orbGeo, orbMat);
    orb.renderOrder = 999;
    orb.raycast = () => undefined;

    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.renderOrder = 997;
    stem.raycast = () => undefined;
    if (spec.axis === 'x') stem.rotation.z = Math.PI / 2;
    else if (spec.axis === 'z') stem.rotation.x = Math.PI / 2;

    const pickMesh = new THREE.Mesh(pickGeo, pickMat);
    pickMesh.renderOrder = 1000;
    pickMesh.userData = { studioHelper: true, faceAxis: spec.axis, faceSign: spec.sign };

    anchor.add(stem, rim, orb, pickMesh);
    group.add(anchor);
    visuals.push({ spec, anchor, orb, rim, stem, pickMesh });
  }

  return visuals;
}

export function disposeFaceHandleVisuals(visuals: FaceHandleVisual[]): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();
  for (const v of visuals) {
    for (const mesh of [v.orb, v.rim, v.stem, v.pickMesh]) {
      if (!disposedGeos.has(mesh.geometry)) {
        mesh.geometry.dispose();
        disposedGeos.add(mesh.geometry);
      }
      const mat = mesh.material as THREE.Material;
      if (!disposedMats.has(mat)) {
        mat.dispose();
        disposedMats.add(mat);
      }
    }
  }
}

export function buildNonDegenerateDragPlane(
  camera: THREE.Camera,
  axisWorldDir: THREE.Vector3,
  hitPoint: THREE.Vector3
): THREE.Plane {
  const camDir = new THREE.Vector3();
  camera.getWorldDirection(camDir);
  const perp = new THREE.Vector3().crossVectors(axisWorldDir, camDir);
  if (perp.lengthSq() < 1e-4) {
    const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    perp.crossVectors(axisWorldDir, camRight);
    if (perp.lengthSq() < 1e-4) {
      const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      perp.crossVectors(axisWorldDir, camUp);
    }
  }
  const planeNormal = new THREE.Vector3().crossVectors(perp, axisWorldDir).normalize();
  return new THREE.Plane().setFromNormalAndCoplanarPoint(planeNormal, hitPoint);
}

const _worldPt = new THREE.Vector3();
export function computeHandleScaleForAnchor(
  group: THREE.Group,
  anchorLocalPos: THREE.Vector3,
  camera: THREE.Camera | null
): number {
  if (!camera) return 0.65;
  group.updateMatrixWorld(true);
  _worldPt.copy(anchorLocalPos).applyMatrix4(group.matrixWorld);
  const dist = camera.position.distanceTo(_worldPt);
  return Math.max(0.24, Math.min(3.8, dist * 0.04));
}
