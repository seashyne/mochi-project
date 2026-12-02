// Studio-standard orbit, free-look, cursor-directed dolly zoom, pan, and WASD/QE/Arrow fly camera rig.
import * as THREE from 'three';

export type ViewPreset = 'top' | 'front' | 'right' | 'iso';
export const VIEW_PRESETS: ViewPreset[] = ['iso', 'top', 'front', 'right'];

export interface CameraRigState {
  phi: number;
  theta: number;
  radius: number;
  target: { x: number; y: number; z: number };
}

const FLY_KEYS = new Set(['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'pageup', 'pagedown']);
const ARROW_KEYS = new Set(['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'pageup', 'pagedown']);
const MIN_RADIUS = 4.5;
const MAX_RADIUS = 220;

export class StudioCameraRig {
  private phi = Math.PI / 4;
  private theta = Math.PI / 4;
  private radius = 22;
  private readonly keys = new Set<string>();
  private shiftSlow = false;
  private flySpeed = 12;
  private orbitSensitivity = 1;
  private invertOrbitY = false;
  readonly target = new THREE.Vector3(0, 2, 0);

  // Reversible offsets prevent permanent target drift when reversing dollyZoom across bounds or off-center rays.
  private readonly nearDollyOffset = new THREE.Vector3();
  private readonly farDollyOffset = new THREE.Vector3();
  private readonly cursorAimOffset = new THREE.Vector3();
  private cursorAimSpan = 0;

  constructor(private readonly camera: THREE.PerspectiveCamera) {
    this.update();
  }

  private clearCursorAimOffset(): void {
    this.cursorAimOffset.set(0, 0, 0);
    this.cursorAimSpan = 0;
  }

  private clearAllDollyOffsets(): void {
    this.nearDollyOffset.set(0, 0, 0);
    this.farDollyOffset.set(0, 0, 0);
    this.clearCursorAimOffset();
  }

  setPreferences(prefs: { orbitSensitivity?: number; flySpeed?: number; invertOrbitY?: boolean }): void {
    if (typeof prefs.orbitSensitivity === 'number' && Number.isFinite(prefs.orbitSensitivity)) {
      this.orbitSensitivity = Math.max(0.4, Math.min(2.0, prefs.orbitSensitivity));
    }
    if (typeof prefs.flySpeed === 'number' && Number.isFinite(prefs.flySpeed)) {
      this.flySpeed = Math.max(4, Math.min(36, prefs.flySpeed));
    }
    if (typeof prefs.invertOrbitY === 'boolean') {
      this.invertOrbitY = prefs.invertOrbitY;
    }
  }

  getState(): CameraRigState {
    return {
      phi: this.phi, theta: this.theta, radius: this.radius,
      target: { x: this.target.x, y: this.target.y, z: this.target.z }
    };
  }

  /** Orbits around the current focus target (`F` / `Alt+Drag` / empty-space left drag). */
  orbit(dx: number, dy: number): void {
    this.clearCursorAimOffset();
    const step = 0.008 * this.orbitSensitivity;
    const ySign = this.invertOrbitY ? -1 : 1;
    this.theta -= dx * step;
    this.phi = Math.max(0.1, Math.min(Math.PI - 0.15, this.phi - dy * step * ySign));
    this.update();
  }

  /** Pivots the view smoothly around the camera's own eye (Studio RMB mouse look). */
  look(dx: number, dy: number): void {
    this.clearAllDollyOffsets();
    const step = 0.0055 * this.orbitSensitivity;
    const ySign = this.invertOrbitY ? -1 : 1;
    const eye = this.camera.position.clone();
    this.theta -= dx * step;
    this.phi = Math.max(0.08, Math.min(Math.PI - 0.08, this.phi - dy * step * ySign));
    const sinPhi = Math.sin(this.phi);
    const offsetX = this.radius * sinPhi * Math.sin(this.theta);
    const offsetY = this.radius * Math.cos(this.phi);
    const offsetZ = this.radius * sinPhi * Math.cos(this.theta);
    this.target.set(eye.x - offsetX, eye.y - offsetY, eye.z - offsetZ);
    this.update();
  }

  /** Pure spherical zoom (keeps unit contract [2..200]). */
  zoom(deltaY: number): void {
    const clamped = Math.max(-600, Math.min(600, deltaY));
    const next = deltaY <= -5000 ? 2 : deltaY >= 5000 ? 200 : this.radius * Math.exp(clamped * 0.0012);
    this.radius = Math.max(2, Math.min(200, next));
    this.update();
  }

  /** Continuous cursor-aimed dolly zoom with reversible bound & aim offsets. */
  dollyZoom(deltaY: number, rayDir?: THREE.Vector3 | null, fine = false): void {
    if (!Number.isFinite(deltaY) || deltaY === 0) return;
    const clamped = Math.max(-240, Math.min(240, deltaY));
    const dir = clamped < 0 ? -1 : 1;
    const mag = Math.max(0.08, Math.min(24, (Math.abs(clamped) / 100) * Math.max(1.2, this.radius * 0.14))) * (fine ? 0.25 : 1);
    const aim = rayDir && rayDir.lengthSq() > 1e-8 ? rayDir.clone().normalize() : this.getForwardVector();

    if (dir < 0) {
      let rem = mag;
      const farLen = this.farDollyOffset.length();
      if (farLen > 1e-6) {
        const step = Math.min(rem, farLen);
        this.target.addScaledVector(this.farDollyOffset, -step / farLen);
        this.farDollyOffset.multiplyScalar(Math.max(0, (farLen - step) / farLen));
        rem -= step;
      }
      if (rem > 1e-6 && this.radius > MIN_RADIUS) {
        const nextRadius = Math.max(MIN_RADIUS, this.radius - rem);
        const delta = this.radius - nextRadius;
        if (rayDir && rayDir.lengthSq() > 1e-8) {
          const forward = this.getForwardVector();
          const nudge = aim.clone().addScaledVector(forward, -1).multiplyScalar(delta * 0.45);
          this.target.add(nudge);
          this.cursorAimOffset.add(nudge);
          this.cursorAimSpan += delta;
        }
        this.radius = nextRadius;
        rem -= delta;
      }
      if (rem > 1e-6) {
        this.target.addScaledVector(aim, rem);
        this.nearDollyOffset.addScaledVector(aim, rem);
      }
    } else {
      let rem = mag;
      const nearLen = this.nearDollyOffset.length();
      if (nearLen > 1e-6) {
        const step = Math.min(rem, nearLen);
        this.target.addScaledVector(this.nearDollyOffset, -step / nearLen);
        this.nearDollyOffset.multiplyScalar(Math.max(0, (nearLen - step) / nearLen));
        rem -= step;
      }
      if (rem > 1e-6 && this.radius < MAX_RADIUS) {
        const nextRadius = Math.min(MAX_RADIUS, this.radius + rem);
        const delta = nextRadius - this.radius;
        if (this.cursorAimSpan > 1e-6) {
          const frac = Math.min(1, delta / this.cursorAimSpan);
          this.target.addScaledVector(this.cursorAimOffset, -frac);
          this.cursorAimOffset.multiplyScalar(1 - frac);
          this.cursorAimSpan = Math.max(0, this.cursorAimSpan - delta);
        }
        this.radius = nextRadius;
        rem -= delta;
      }
      if (rem > 1e-6) {
        this.target.addScaledVector(aim, -rem);
        this.farDollyOffset.addScaledVector(aim, -rem);
      }
    }
    this.update();
  }

  pan(dx: number, dy: number): void {
    this.clearAllDollyOffsets();
    const scale = Math.max(4, this.radius) * 0.0018;
    const rightX = Math.cos(this.theta);
    const rightZ = -Math.sin(this.theta);
    const cosPhi = Math.cos(this.phi);
    const sinPhi = Math.sin(this.phi);
    const upX = -cosPhi * Math.sin(this.theta);
    const upY = sinPhi;
    const upZ = -cosPhi * Math.cos(this.theta);
    this.target.x += (-dx * rightX + dy * upX) * scale;
    this.target.y += dy * upY * scale;
    this.target.z += (-dx * rightZ + dy * upZ) * scale;
    this.update();
  }

  focus(point: { x: number; y: number; z: number }, radius?: number): void {
    this.clearAllDollyOffsets();
    this.target.set(point.x, point.y, point.z);
    if (radius !== undefined) this.radius = Math.max(3, Math.min(120, radius));
    this.update();
  }

  setView(preset: ViewPreset): void {
    this.clearCursorAimOffset();
    if (preset === 'top') { this.phi = 0.12; this.theta = 0; }
    else if (preset === 'front') { this.phi = Math.PI / 2 - 0.06; this.theta = 0; }
    else if (preset === 'right') { this.phi = Math.PI / 2 - 0.06; this.theta = Math.PI / 2; }
    else { this.phi = Math.PI / 4; this.theta = Math.PI / 4; }
    this.update();
  }

  setKey(key: string, down: boolean): void {
    const normalized = key.toLowerCase();
    if (normalized === 'shift') { this.shiftSlow = down; return; }
    if (!FLY_KEYS.has(normalized)) return;
    if (down) this.keys.add(normalized);
    else this.keys.delete(normalized);
  }

  isArrowNavigationKey(key: string): boolean {
    return ARROW_KEYS.has(key.toLowerCase());
  }

  clearKeys(): void {
    this.keys.clear();
    this.shiftSlow = false;
  }

  private getForwardVector(): THREE.Vector3 {
    const sinPhi = Math.sin(this.phi);
    return new THREE.Vector3(-sinPhi * Math.sin(this.theta), -Math.cos(this.phi), -sinPhi * Math.cos(this.theta)).normalize();
  }

  /** Called every frame; advances smooth WASD/QE/Arrow navigation at configurable speed. */
  advance(dt: number): void {
    if (this.keys.size === 0) return;
    this.clearAllDollyOffsets();
    const speedScale = this.shiftSlow ? 0.32 : 1;
    const step = Math.min(Math.max(dt, 0), 0.1) * this.flySpeed * speedScale;
    const sinPhi = Math.sin(this.phi);
    const cosPhi = Math.cos(this.phi);
    const fx = -sinPhi * Math.sin(this.theta);
    const fy = -cosPhi;
    const fz = -sinPhi * Math.cos(this.theta);
    const rx = Math.cos(this.theta);
    const rz = -Math.sin(this.theta);
    const move3 = (axis: number, x: number, y: number, z: number) => {
      this.target.x += axis * x * step;
      this.target.y += axis * y * step;
      this.target.z += axis * z * step;
    };
    if (this.keys.has('w') || this.keys.has('arrowup')) move3(1, fx, fy, fz);
    if (this.keys.has('s') || this.keys.has('arrowdown')) move3(-1, fx, fy, fz);
    if (this.keys.has('d') || this.keys.has('arrowright')) move3(1, rx, 0, rz);
    if (this.keys.has('a') || this.keys.has('arrowleft')) move3(-1, rx, 0, rz);
    if (this.keys.has('e') || this.keys.has('pageup')) this.target.y += step;
    if (this.keys.has('q') || this.keys.has('pagedown')) this.target.y -= step;
    this.update();
  }

  update(): void {
    const sinPhi = Math.sin(this.phi);
    this.camera.position.x = this.target.x + this.radius * sinPhi * Math.sin(this.theta);
    this.camera.position.y = this.target.y + this.radius * Math.cos(this.phi);
    this.camera.position.z = this.target.z + this.radius * sinPhi * Math.cos(this.theta);
    this.camera.lookAt(this.target);
  }
}
