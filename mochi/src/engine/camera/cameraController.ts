// Runtime bridge between Lua `Workspace.CurrentCamera` and the live Three.js
// PerspectiveCamera + FollowCamera. Switching CameraType to Scriptable disables
// FollowCamera so scripts have authoritative control over position, rotation, and FOV.

import * as THREE from 'three';
import { rotationMatrix } from '../physics/oriented';
import type { RuntimeVec3 } from '../runtime/types';
import type { FollowCamera } from './followCamera';

export type CameraTypeMode = 'Custom' | 'Scriptable' | 'Fixed';

export interface CameraBinding {
  getCamera: () => THREE.PerspectiveCamera | null;
  getSize: () => { width: number; height: number };
  followCamera?: FollowCamera | null;
}

export class RuntimeCameraController {
  private mode: CameraTypeMode = 'Custom';
  private binding: CameraBinding | null = null;
  private fallbackPos: RuntimeVec3 = { x: 0, y: 5, z: 10 };
  private fallbackRot: RuntimeVec3 = { x: 0, y: 0, z: 0 };
  private fallbackFov = 60;
  private readonly raycaster = new THREE.Raycaster();
  private readonly ndc = new THREE.Vector2();
  private readonly rotMat4 = new THREE.Matrix4();

  public bind(binding: CameraBinding | null): void {
    this.binding = binding;
    this.syncFollowCamera();
    const cam = binding?.getCamera();
    if (cam) {
      this.fallbackFov = cam.fov;
    }
  }

  public getCameraType(): CameraTypeMode {
    return this.mode;
  }

  public setCameraType(raw: unknown): void {
    const lower = String(raw ?? '').trim().toLowerCase();
    if (lower === 'scriptable') this.mode = 'Scriptable';
    else if (lower === 'fixed') this.mode = 'Fixed';
    else this.mode = 'Custom';
    this.syncFollowCamera();
  }

  public isScriptable(): boolean {
    return this.mode === 'Scriptable' || this.mode === 'Fixed';
  }

  public getCFrameData(): { position: RuntimeVec3; matrix: number[] } {
    const cam = this.binding?.getCamera();
    if (cam) {
      cam.updateMatrixWorld();
      this.rotMat4.makeRotationFromQuaternion(cam.quaternion);
      const e = this.rotMat4.elements;
      // THREE.Matrix4 is column-major; convert to row-major 3x3 matching engine CFrame.
      return {
        position: { x: cam.position.x, y: cam.position.y, z: cam.position.z },
        matrix: [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]]
      };
    }
    return {
      position: { ...this.fallbackPos },
      matrix: rotationMatrix(this.fallbackRot)
    };
  }

  public setCFrameData(position: RuntimeVec3, rotation: RuntimeVec3): void {
    this.fallbackPos = { ...position };
    this.fallbackRot = { ...rotation };
    const cam = this.binding?.getCamera();
    if (cam) {
      cam.position.set(position.x, position.y, position.z);
      cam.rotation.order = 'XYZ';
      cam.rotation.set(rotation.x, rotation.y, rotation.z);
      cam.updateMatrixWorld();
    }
  }

  public getFieldOfView(): number {
    return this.binding?.getCamera()?.fov ?? this.fallbackFov;
  }

  public setFieldOfView(fov: number): void {
    if (!Number.isFinite(fov)) return;
    const clamped = Math.max(10, Math.min(120, fov));
    this.fallbackFov = clamped;
    const cam = this.binding?.getCamera();
    if (cam) {
      cam.fov = clamped;
      cam.updateProjectionMatrix();
    }
  }

  public getViewportSize(): { x: number; y: number } {
    const size = this.binding?.getSize();
    return {
      x: size && size.width > 0 ? size.width : 800,
      y: size && size.height > 0 ? size.height : 600
    };
  }

  public screenPointToRay(
    screenX: number,
    screenY: number,
    depth = 0
  ): { Origin: RuntimeVec3; Direction: RuntimeVec3 } {
    const { x: width, y: height } = this.getViewportSize();
    const ndcX = (screenX / width) * 2 - 1;
    const ndcY = -(screenY / height) * 2 + 1;
    const cam = this.binding?.getCamera() ?? this.buildFallbackCamera(width, height);
    cam.aspect = width / height;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.ndc.set(ndcX, ndcY);
    this.raycaster.setFromCamera(this.ndc, cam);
    const { origin, direction } = this.raycaster.ray;
    const shift = Number.isFinite(depth) ? depth : 0;
    return {
      Origin: {
        x: origin.x + direction.x * shift,
        y: origin.y + direction.y * shift,
        z: origin.z + direction.z * shift
      },
      Direction: { x: direction.x, y: direction.y, z: direction.z }
    };
  }

  private syncFollowCamera(): void {
    const follow = this.binding?.followCamera;
    if (follow) follow.enabled = this.mode === 'Custom';
  }

  private buildFallbackCamera(width: number, height: number): THREE.PerspectiveCamera {
    const cam = new THREE.PerspectiveCamera(this.fallbackFov, width / height, 0.1, 1000);
    cam.position.set(this.fallbackPos.x, this.fallbackPos.y, this.fallbackPos.z);
    cam.rotation.order = 'XYZ';
    cam.rotation.set(this.fallbackRot.x, this.fallbackRot.y, this.fallbackRot.z);
    cam.updateMatrixWorld();
    return cam;
  }
}
