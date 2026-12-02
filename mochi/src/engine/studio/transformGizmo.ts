// Three.js TransformControls wrapper managing gizmo visual state, snapping, and mode switching
// Provides translation, rotation, and scaling gizmos with 1-unit and 15-deg snapping

import * as THREE from 'three';
import { TransformControls, TransformControlsMode } from 'three/examples/jsm/controls/TransformControls.js';
import { StudioVec3 } from './types';

export type GizmoMode = 'translate' | 'rotate' | 'scale';
export type GizmoSpace = 'world' | 'local';

export interface GizmoSnapConfig {
  translation: number;
  rotationDegrees: number;
  scale: number;
}

export const DEFAULT_SNAP_CONFIG: GizmoSnapConfig = {
  translation: 1,
  rotationDegrees: 15,
  scale: 0.25
};

export interface GizmoTransformEvent {
  position: StudioVec3;
  rotation: StudioVec3;
  scale: StudioVec3;
}

export type GizmoChangeCallback = (transform: GizmoTransformEvent) => void;
export type GizmoDraggingCallback = (isDragging: boolean) => void;

type InternalGizmoHandles = {
  _gizmo?: {
    gizmo?: Record<string, THREE.Object3D>;
    picker?: Record<string, THREE.Object3D>;
  };
};

const noopRaycast = () => undefined;

function stripUniformScaleCenterHandle(controls: TransformControls | null): void {
  const internal = (controls as unknown as InternalGizmoHandles | null)?._gizmo;
  if (!internal) return;
  for (const container of [internal.gizmo?.scale, internal.picker?.scale]) {
    if (!container) continue;
    const toRemove = container.children.filter((c) => c.name === 'XYZ');
    for (const child of toRemove) {
      child.visible = false;
      child.raycast = noopRaycast;
      container.remove(child);
    }
  }
}

export class TransformGizmoController {
  private controls: TransformControls | null = null;
  private helper: THREE.Object3D | null = null;
  private attachedObject: THREE.Object3D | null = null;
  private visible = true;
  private isSnappingEnabled = false;
  private space: GizmoSpace = 'local';
  private snapConfig: GizmoSnapConfig = { ...DEFAULT_SNAP_CONFIG };
  private onChangeCallback: GizmoChangeCallback | null = null;
  private onDraggingCallback: GizmoDraggingCallback | null = null;

  private syncActiveState(): void {
    const active = this.visible && this.attachedObject !== null;
    if (this.helper) this.helper.visible = active;
    if (this.controls) {
      this.controls.enabled = active;
      if (!active) (this.controls as unknown as { axis: string | null }).axis = null;
    }
  }

  public init(
    camera: THREE.Camera,
    domElement: HTMLElement,
    scene: THREE.Scene
  ): void {
    if (domElement && !domElement.style) {
      (domElement as { style?: CSSStyleDeclaration }).style = {} as CSSStyleDeclaration;
    }
    this.controls = new TransformControls(camera, domElement);
    // Disable free-ball XYZE and screen-roll E rings for clean X/Y/Z axis rotation rings.
    this.controls.showXYZE = false;
    this.controls.showE = false;
    this.controls.setSpace(this.space);
    this.controls.setSize(1.12);
    stripUniformScaleCenterHandle(this.controls);
    this.helper = this.controls.getHelper();
    scene.add(this.helper);

    this.controls.addEventListener('change', () => {
      if (!this.controls?.dragging) return;
      if (this.attachedObject && this.onChangeCallback) {
        this.onChangeCallback({
          position: {
            x: this.attachedObject.position.x,
            y: this.attachedObject.position.y,
            z: this.attachedObject.position.z
          },
          rotation: {
            x: this.attachedObject.rotation.x,
            y: this.attachedObject.rotation.y,
            z: this.attachedObject.rotation.z
          },
          scale: {
            x: this.attachedObject.scale.x,
            y: this.attachedObject.scale.y,
            z: this.attachedObject.scale.z
          }
        });
      }
    });

    this.controls.addEventListener('dragging-changed', (event: unknown) => {
      const e = event as { value?: boolean };
      const isDragging = Boolean(e?.value);
      if (this.onDraggingCallback) {
        this.onDraggingCallback(isDragging);
      }
    });
  }

  public attach(object: THREE.Object3D): void {
    if (!this.controls) return;
    this.attachedObject = object;
    this.controls.attach(object);
    this.syncActiveState();
  }

  public detach(): void {
    if (!this.controls) return;
    this.attachedObject = null;
    this.controls.detach();
    this.syncActiveState();
  }

  public setMode(mode: GizmoMode): void {
    if (!this.controls) return;
    this.controls.setMode(mode as TransformControlsMode);
    // In Scale fallback, expose only single X/Y/Z handles so uniform XYZ never resizes all axes at once.
    const singleAxisOnly = mode === 'scale';
    this.controls.showXY = !singleAxisOnly;
    this.controls.showYZ = !singleAxisOnly;
    this.controls.showXZ = !singleAxisOnly;
    stripUniformScaleCenterHandle(this.controls);
  }

  public hasScaleCenterHandle(): boolean {
    const internal = (this.controls as unknown as InternalGizmoHandles | null)?._gizmo;
    if (!internal) return false;
    return [internal.gizmo?.scale, internal.picker?.scale].some(
      (group) => Boolean(group?.children.some((c) => c.name === 'XYZ'))
    );
  }

  public getMode(): GizmoMode {
    if (!this.controls) return 'translate';
    return this.controls.getMode() as GizmoMode;
  }

  public setSpace(space: GizmoSpace): void {
    this.space = space;
    this.controls?.setSpace(space);
  }

  public getSpace(): GizmoSpace {
    return this.space;
  }

  public toggleSpace(): GizmoSpace {
    const next: GizmoSpace = this.space === 'world' ? 'local' : 'world';
    this.setSpace(next);
    return next;
  }

  public setVisible(visible: boolean): void {
    this.visible = visible;
    this.syncActiveState();
  }

  public isEnabled(): boolean {
    return Boolean(this.controls?.enabled);
  }

  public setSnapping(enabled: boolean): void {
    this.isSnappingEnabled = enabled;
    if (!this.controls) return;
    if (enabled) {
      this.controls.setTranslationSnap(this.snapConfig.translation);
      this.controls.setRotationSnap(THREE.MathUtils.degToRad(this.snapConfig.rotationDegrees));
      this.controls.setScaleSnap(this.snapConfig.scale);
    } else {
      this.controls.setTranslationSnap(null);
      this.controls.setRotationSnap(null);
      this.controls.setScaleSnap(null);
    }
  }

  public setSnapConfig(patch: Partial<GizmoSnapConfig>): void {
    this.snapConfig = {
      translation: Math.max(0.1, Math.min(16, patch.translation ?? this.snapConfig.translation)),
      rotationDegrees: Math.max(1, Math.min(90, patch.rotationDegrees ?? this.snapConfig.rotationDegrees)),
      scale: Math.max(0.05, Math.min(4, patch.scale ?? this.snapConfig.scale))
    };
    this.setSnapping(this.isSnappingEnabled);
  }

  public getSnapConfig(): GizmoSnapConfig {
    return { ...this.snapConfig };
  }

  public isSnapping(): boolean {
    return this.isSnappingEnabled;
  }

  public isDragging(): boolean {
    return Boolean(this.controls?.dragging);
  }

  public isHovered(): boolean {
    return Boolean(this.controls && this.controls.axis !== null);
  }

  public getAxis(): string | null {
    return this.controls?.axis ?? null;
  }

  public isShowXYZE(): boolean {
    return Boolean(this.controls?.showXYZE);
  }

  public isShowE(): boolean {
    return Boolean(this.controls?.showE);
  }

  public onChange(callback: GizmoChangeCallback): void {
    this.onChangeCallback = callback;
  }

  public onDragging(callback: GizmoDraggingCallback): void {
    this.onDraggingCallback = callback;
  }

  public dispose(scene?: THREE.Scene | null): void {
    if (this.helper && scene) {
      scene.remove(this.helper);
    }
    if (this.controls) {
      this.controls.detach();
      this.controls.dispose();
      this.controls = null;
    }
    this.helper = null;
    this.attachedObject = null;
  }
}
