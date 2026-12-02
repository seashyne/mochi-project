// Oriented Bounding Box (OBB) selection wireframe overlay for the Studio viewport.
// Draws tight OBB edges aligned with rotated Parts and Models instead of skewed world AABBs.

import * as THREE from 'three';

export const SELECTION_COLOR = 0x00a2ff;
const BOX_PADDING = 0.025;
const MIN_EXTENT = 0.08;
const UNIT_SCALE = new THREE.Vector3(1, 1, 1);

const _worldPos = new THREE.Vector3();
const _worldQuat = new THREE.Quaternion();
const _worldScale = new THREE.Vector3();
const _invFrame = new THREE.Matrix4();
const _relMatrix = new THREE.Matrix4();
const _localBox = new THREE.Box3();
const _localCenter = new THREE.Vector3();
const _localSize = new THREE.Vector3();
const _corner = new THREE.Vector3();

interface ObbEntry {
  target: THREE.Object3D;
  line: THREE.LineSegments;
}

function updateObbTransform(
  target: THREE.Object3D,
  outPos: THREE.Vector3,
  outQuat: THREE.Quaternion,
  outScale: THREE.Vector3
): void {
  target.updateWorldMatrix(true, true);
  target.matrixWorld.decompose(_worldPos, _worldQuat, _worldScale);
  _invFrame.compose(_worldPos, _worldQuat, UNIT_SCALE).invert();
  _localBox.makeEmpty();

  let hasMesh = false;
  target.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || child.userData?.isEditorHelper || child.userData?.studioHelper) return;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const bb = mesh.geometry.boundingBox;
    if (!bb || bb.isEmpty()) return;

    hasMesh = true;
    _relMatrix.multiplyMatrices(_invFrame, mesh.matrixWorld);
    const { min, max } = bb;
    for (let ix = 0; ix < 2; ix++) {
      for (let iy = 0; iy < 2; iy++) {
        for (let iz = 0; iz < 2; iz++) {
          _corner.set(ix ? max.x : min.x, iy ? max.y : min.y, iz ? max.z : min.z).applyMatrix4(_relMatrix);
          _localBox.expandByPoint(_corner);
        }
      }
    }
  });

  if (!hasMesh || _localBox.isEmpty()) {
    _localBox.min.set(-0.5, -0.5, -0.5);
    _localBox.max.set(0.5, 0.5, 0.5);
  } else {
    _localBox.expandByScalar(BOX_PADDING);
  }

  _localBox.getCenter(_localCenter);
  _localBox.getSize(_localSize);

  outQuat.copy(_worldQuat);
  outPos.copy(_localCenter).applyQuaternion(_worldQuat).add(_worldPos);
  outScale.set(
    Math.max(MIN_EXTENT, _localSize.x),
    Math.max(MIN_EXTENT, _localSize.y),
    Math.max(MIN_EXTENT, _localSize.z)
  );
}

export class SelectionOverlay {
  private entries: ObbEntry[] = [];
  private scene: THREE.Scene | null = null;
  private edgesGeo: THREE.EdgesGeometry | null = null;

  private getEdgesGeometry(): THREE.EdgesGeometry {
    if (!this.edgesGeo) {
      const box = new THREE.BoxGeometry(1, 1, 1);
      this.edgesGeo = new THREE.EdgesGeometry(box);
      box.dispose();
    }
    return this.edgesGeo;
  }

  public mount(scene: THREE.Scene): void {
    this.scene = scene;
  }

  public show(targets: THREE.Object3D[]): void {
    this.clear();
    if (!this.scene) return;
    const geo = this.getEdgesGeometry();
    for (const target of targets) {
      const mat = new THREE.LineBasicMaterial({
        color: SELECTION_COLOR,
        transparent: true,
        opacity: 0.96,
        toneMapped: false
      });
      const line = new THREE.LineSegments(geo, mat);
      line.name = 'StudioSelectionOBB';
      line.raycast = () => undefined;
      line.userData.isEditorHelper = true;
      updateObbTransform(target, line.position, line.quaternion, line.scale);
      this.scene.add(line);
      this.entries.push({ target, line });
    }
  }

  public update(): void {
    for (const entry of this.entries) {
      updateObbTransform(entry.target, entry.line.position, entry.line.quaternion, entry.line.scale);
    }
  }

  public clear(): void {
    for (const entry of this.entries) {
      this.scene?.remove(entry.line);
      (entry.line.material as THREE.Material).dispose();
    }
    this.entries = [];
  }

  public count(): number {
    return this.entries.length;
  }

  public dispose(): void {
    this.clear();
    this.edgesGeo?.dispose();
    this.edgesGeo = null;
    this.scene = null;
  }
}
