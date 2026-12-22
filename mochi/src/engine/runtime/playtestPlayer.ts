// Playable character for a session: physics body, WASD/space input, and the
// RuntimePlayerHandle surface that Lua scripts are allowed to drive.

import * as THREE from 'three';
import { buildHumanoidAvatar, type HumanoidAvatarInstance } from '../avatar/avatarBuilder';
import { applyAppearance, type AppliedLayers } from '../avatar/assetRenderer';
import type { AvatarAssetDescriptor } from '../../api/avatarAssetsTypes';
import { CharacterPhysicsController, PhysicsWorld, RigidBody } from '../physics';
import { createPlayerRigidBody, PLAYER_RADIUS } from './playerBody';
import type { BackpackRuntime } from './backpackRuntime';
import type { SeatRuntime } from './seatRuntime';
import { RuntimePlayerHandle, RuntimeVec3 } from './types';

export const PLAYER_BODY_ID = 'playtest_player';

const MOVEMENT_KEYS: Readonly<Record<string, string>> = {
  KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', Space: ' ',
  ShiftLeft: 'shiftleft', ShiftRight: 'shiftright'
};

function gameplayKey(event: KeyboardEvent): string {
  return MOVEMENT_KEYS[event.code] ?? event.key.toLowerCase();
}

export class PlaytestPlayer implements RuntimePlayerHandle {
  readonly id = PLAYER_BODY_ID;
  readonly name: string;
  readonly body: RigidBody;
  readonly controller: CharacterPhysicsController;
  readonly avatar: HumanoidAvatarInstance;
  readonly mesh: THREE.Group;

  private readonly keys = new Set<string>();
  private readonly maxHealth = 100;
  private health = 100;
  private jumpQueued = false;
  private spawn: RuntimeVec3;
  private backpackRef: BackpackRuntime | null = null;
  private readonly layers: AppliedLayers | null;

  constructor(
    physics: PhysicsWorld,
    scene: THREE.Scene,
    spawn: RuntimeVec3,
    name = 'Creator',
    descriptors: AvatarAssetDescriptor[] = []
  ) {
    this.name = name;
    this.spawn = { ...spawn };
    this.body = createPlayerRigidBody(PLAYER_BODY_ID, { ...spawn, y: spawn.y + 1 });
    physics.addBody(this.body);
    this.controller = new CharacterPhysicsController(this.body, physics);
    this.controller.setSpawnPoint({ x: spawn.x, y: spawn.y + 1, z: spawn.z });

    this.avatar = buildHumanoidAvatar();
    this.layers = descriptors.length > 0 ? applyAppearance(this.avatar, descriptors) : null;
    this.mesh = new THREE.Group();
    this.avatar.root.scale.setScalar(0.75);
    this.avatar.root.position.set(0, -PLAYER_RADIUS, 0);
    this.mesh.add(this.avatar.root);
    this.mesh.position.set(spawn.x, spawn.y + 1, spawn.z);
    scene.add(this.mesh);

    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.handleKeyDown);
      window.addEventListener('keyup', this.handleKeyUp);
      window.addEventListener('blur', this.handleBlur);
    }
  }

  private handleBlur = (): void => {
    this.keys.clear();
    this.jumpQueued = false;
  };

  bindBackpack(backpack: BackpackRuntime | null): void {
    this.backpackRef = backpack;
  }

  getPosition(): RuntimeVec3 {
    return this.controller.getPosition();
  }

  setPosition(x: number, y: number, z: number): void {
    this.body.setPosition(x, y, z);
    this.body.setVelocity(0, 0, 0);
    this.body.updateAABB();
    this.mesh.position.set(x, y, z);
  }

  moveSwept(dx: number, dy: number, dz: number): number {
    const fraction = this.controller.moveSwept(dx, dy, dz);
    const p = this.body.position;
    this.mesh.position.set(p.x, p.y, p.z);
    return fraction;
  }

  setVelocity(x: number, y: number, z: number): void {
    this.body.setVelocity(x, y, z);
  }

  getVelocity(): RuntimeVec3 {
    return { ...this.body.velocity };
  }

  applyImpulse(x: number, y: number, z: number): void {
    this.body.applyImpulse({ x, y, z });
  }

  respawn(): void {
    this.controller.respawn();
    this.health = this.maxHealth;
  }

  damage(amount: number): void {
    this.health = Math.max(0, this.health - Math.abs(Number(amount) || 0));
    if (this.health <= 0) this.respawn();
  }

  heal(amount: number): void {
    this.health = Math.min(this.maxHealth, this.health + Math.abs(Number(amount) || 0));
  }

  getHealth(): number {
    return this.health;
  }

  setHealth(value: number): void {
    this.health = Math.max(0, Math.min(this.maxHealth, Number(value) || 0));
  }

  getMaxHealth(): number {
    return this.maxHealth;
  }

  setSpawnPoint(position: RuntimeVec3): void {
    this.spawn = { ...position };
    this.controller.setSpawnPoint({ x: position.x, y: position.y + 1, z: position.z });
  }

  getSpawnPoint(): RuntimeVec3 {
    return { ...this.spawn };
  }

  getJumpVelocity(): number {
    return this.controller.getJumpVelocity();
  }

  setJumpVelocity(value: number): void {
    this.controller.setJumpVelocity(value);
  }

  jump(): void {
    // The same queue the space bar fills, so a scripted jump gets the same buffering
    // and coyote time as a pressed one.
    this.jumpQueued = true;
  }

  isSwimKeyHeld(): boolean {
    return this.keys.has(' ') || this.jumpQueued;
  }

  getMoveAxes(): { x: number; y: number } {
    return {
      x: (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0) - (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0),
      y: (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0) - (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0)
    };
  }

  private lastSeated = false;

  stepInput(dt: number, cameraYaw: number, seats?: SeatRuntime | null): void {
    const axes = this.getMoveAxes();
    const seated = Boolean(seats?.stepSeatedFrame(dt, axes, this.jumpQueued, this.controller, null));
    this.lastSeated = seated;
    if (!seated) {
      const sprint = this.keys.has('shiftleft') || this.keys.has('shiftright') || this.keys.has('shift');
      this.controller.update(axes, this.jumpQueued, sprint, dt, cameraYaw);
    }
    this.jumpQueued = false;
  }

  syncVisual(dt: number, p = this.controller.getPosition()): void {
    this.mesh.position.set(p.x, p.y, p.z);
    const targetYaw = this.controller.getFacingAngle();
    let diff = ((targetYaw - this.mesh.rotation.y + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    this.mesh.rotation.y += diff * (1 - Math.exp(-16 * Math.min(Math.max(dt, 0.001), 0.05)));
    if (!this.lastSeated) {
      const horizSpeed = Math.hypot(this.body.velocity.x, this.body.velocity.z);
      if (!this.controller.getGrounded() && Math.abs(this.body.velocity.y) > 0.6) this.avatar.setJumpPose(true);
      else this.avatar.stepWalkCycle(horizSpeed, dt);
    }
  }

  update(dt: number, cameraYaw: number, seats?: SeatRuntime | null): void {
    this.stepInput(dt, cameraYaw, seats);
    this.syncVisual(dt);
  }

  dispose(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.handleKeyDown);
      window.removeEventListener('keyup', this.handleKeyUp);
      window.removeEventListener('blur', this.handleBlur);
    }
    this.keys.clear();
    this.backpackRef = null;
    this.layers?.dispose();
    this.avatar.dispose();
    this.mesh.removeFromParent();
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target as HTMLElement | null;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target?.isContentEditable) {
      return;
    }
    const key = gameplayKey(event);
    if (key === ' ' || key.startsWith('arrow')) event.preventDefault();
    if (key === ' ' && !this.keys.has(' ')) this.jumpQueued = true;
    if (this.backpackRef && key >= '1' && key <= '9') this.backpackRef.equipSlot(Number(key) - 1);
    else if (this.backpackRef && key === 'f') this.backpackRef.activateEquipped();
    else if (this.backpackRef && key === 'q') this.backpackRef.dropEquipped(this.getPosition(), this.controller.getFacingAngle());
    this.keys.add(key);
  };

  private handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(gameplayKey(event));
  };
}
