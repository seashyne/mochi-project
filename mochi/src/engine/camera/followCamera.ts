// Smooth Third-Person Follow Camera with spherical orbit, spring dampening, and yaw tracking
// Calculates camera positions relative to player character and provides camera-relative vectors

import * as THREE from 'three';

export interface FollowCameraConfig {
  target?: { x: number; y: number; z: number };
  radius?: number;
  minRadius?: number;
  maxRadius?: number;
  theta?: number;
  phi?: number;
  minPhi?: number;
  maxPhi?: number;
  smoothSpeed?: number;
  sensitivity?: number;
  heightOffset?: number;
}

export class FollowCamera {
  public target: THREE.Vector3;
  public currentPosition: THREE.Vector3;
  public radius: number;
  public minRadius: number;
  public maxRadius: number;
  public theta: number; // Yaw angle in radians
  public phi: number; // Pitch angle in radians
  public minPhi: number;
  public maxPhi: number;
  public smoothSpeed: number;
  public sensitivity: number;
  public heightOffset: number;
  public invertX = false;
  public invertY = false;
  /** Disabled while Lua sets Workspace.CurrentCamera.CameraType = Enum.CameraType.Scriptable. */
  public enabled = true;

  private isInitialized = false;
  private smoothedTarget: THREE.Vector3;

  constructor(config?: FollowCameraConfig) {
    this.target = new THREE.Vector3(
      config?.target?.x ?? 0,
      config?.target?.y ?? 1.0,
      config?.target?.z ?? 0
    );
    this.smoothedTarget = this.target.clone();
    this.radius = config?.radius ?? 7.5;
    this.minRadius = config?.minRadius ?? 2.0;
    this.maxRadius = config?.maxRadius ?? 22.0;
    this.theta = config?.theta ?? 0;
    this.phi = config?.phi ?? 1.12;
    this.minPhi = config?.minPhi ?? 0.1;
    this.maxPhi = config?.maxPhi ?? Math.PI - 0.15;
    this.smoothSpeed = config?.smoothSpeed ?? 14.0;
    this.sensitivity = config?.sensitivity ?? 0.0055;
    this.heightOffset = config?.heightOffset ?? 1.55;

    this.currentPosition = new THREE.Vector3(
      this.target.x,
      this.target.y + this.heightOffset + this.radius * Math.cos(this.phi),
      this.target.z - this.radius * Math.sin(this.phi)
    );
  }

  public setTarget(target: { x: number; y: number; z: number }): void {
    this.target.set(target.x, target.y, target.z);
    if (!this.isInitialized) {
      this.teleportToTarget();
      this.isInitialized = true;
    }
  }

  public orbit(deltaX: number, deltaY: number): void {
    if (!this.enabled) return;
    const dx = this.invertX ? -deltaX : deltaX;
    const dy = this.invertY ? -deltaY : deltaY;
    // Right-handed Three.js: moving mouse RIGHT (+dx) decreases theta so camera looks RIGHT.
    // Moving mouse UP (-dy) increases phi (camera drops lower to look UP); DOWN (+dy) looks DOWN.
    this.theta -= dx * this.sensitivity;
    this.phi = Math.max(this.minPhi, Math.min(this.maxPhi, this.phi - dy * this.sensitivity));
  }

  public steerOrbit(strafe: number, dt: number): void {
    if (this.enabled && Math.abs(strafe) > 0.25) this.theta -= strafe * dt * 1.15;
  }

  public zoom(deltaZoom: number): void {
    if (!this.enabled) return;
    this.radius = Math.max(this.minRadius, Math.min(this.maxRadius, this.radius + deltaZoom));
  }

  public getYaw(): number {
    return this.theta;
  }

  public getPitch(): number {
    return this.phi;
  }

  public getRadius(): number {
    return this.radius;
  }

  public getForwardVector(): THREE.Vector3 {
    return new THREE.Vector3(Math.sin(this.theta), 0, Math.cos(this.theta)).normalize();
  }

  public getRightVector(): THREE.Vector3 {
    // True right-handed screen-right vector: forward x up = (sin(t), 0, cos(t)) x (0, 1, 0) = (-cos(t), 0, sin(t))
    return new THREE.Vector3(-Math.cos(this.theta), 0, Math.sin(this.theta)).normalize();
  }

  public teleportToTarget(): void {
    this.smoothedTarget.copy(this.target);
    const centerY = this.smoothedTarget.y + this.heightOffset;
    const sinPhi = Math.sin(this.phi);
    const cosPhi = Math.cos(this.phi);
    const rightX = -Math.cos(this.theta) * this.shoulderOffset;
    const rightZ = Math.sin(this.theta) * this.shoulderOffset;

    this.currentPosition.set(
      this.smoothedTarget.x + rightX - this.radius * sinPhi * Math.sin(this.theta),
      centerY + this.radius * cosPhi,
      this.smoothedTarget.z + rightZ - this.radius * sinPhi * Math.cos(this.theta)
    );
  }

  public shoulderOffset = 0;

  public update(camera: THREE.PerspectiveCamera, dt: number): void {
    if (!this.enabled) return;
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
    const horizRate = 1 - Math.exp(-Math.max(4, this.smoothSpeed) * safeDt);
    const vertRate = 1 - Math.exp(-Math.max(4, this.smoothSpeed * 0.85) * safeDt);

    this.smoothedTarget.x += (this.target.x - this.smoothedTarget.x) * horizRate;
    this.smoothedTarget.y += (this.target.y - this.smoothedTarget.y) * vertRate;
    this.smoothedTarget.z += (this.target.z - this.smoothedTarget.z) * horizRate;

    const centerY = this.smoothedTarget.y + this.heightOffset;
    const sinPhi = Math.sin(this.phi);
    const cosPhi = Math.cos(this.phi);
    const rightX = -Math.cos(this.theta) * this.shoulderOffset;
    const rightZ = Math.sin(this.theta) * this.shoulderOffset;

    const desiredX = this.smoothedTarget.x + rightX - this.radius * sinPhi * Math.sin(this.theta);
    const desiredY = centerY + this.radius * cosPhi;
    const desiredZ = this.smoothedTarget.z + rightZ - this.radius * sinPhi * Math.cos(this.theta);

    this.currentPosition.set(desiredX, desiredY, desiredZ);
    camera.position.copy(this.currentPosition);
    camera.lookAt(this.smoothedTarget.x + rightX, centerY, this.smoothedTarget.z + rightZ);
  }

  public reset(theta = 0, phi = 1.12, radius = 7.5): void {
    this.theta = theta;
    this.phi = phi;
    this.radius = radius;
    this.teleportToTarget();
  }
}
