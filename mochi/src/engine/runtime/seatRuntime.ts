// Runtime manager for Seat & VehicleSeat mounting, Space unseating with cooldown,
// and WASD steering/throttle physics for VehicleSeats.

import type { HumanoidAvatarInstance } from '../avatar/avatarBuilder';
import { applySeatedAvatarPose } from '../avatar/avatarToolMount';
import type { CharacterPhysicsController } from '../physics';
import type { LiveNode } from './liveNode';
import type { RuntimeWorld } from './objectRegistry';
import type { RuntimeVec3 } from './types';

const UNSEAT_COOLDOWN_MS = 1200;
const NEARBY_SEAT_RADIUS = 2.6;

export class SeatRuntime {
  private occupiedSeatId: string | null = null;
  private vehicleSpeed = 0;
  private throttleFloat = 0;
  private steerFloat = 0;
  private readonly cooldownUntil = new Map<string, number>();
  private readonly changedListeners = new Map<string, Set<(prop: string) => void>>();

  constructor(private readonly world: RuntimeWorld) {}

  getOccupiedSeatId(): string | null {
    return this.occupiedSeatId;
  }

  getOccupiedSeat(): LiveNode | null {
    if (!this.occupiedSeatId) return null;
    const node = this.world.get(this.occupiedSeatId);
    if (!node || node.destroyed) {
      this.occupiedSeatId = null;
      return null;
    }
    return node;
  }

  getThrottleFloat(seatId: string): number {
    return this.occupiedSeatId === seatId ? this.throttleFloat : 0;
  }

  getSteerFloat(seatId: string): number {
    return this.occupiedSeatId === seatId ? this.steerFloat : 0;
  }

  onSeatChanged(seatId: string, cb: (prop: string) => void): () => void {
    const set = this.changedListeners.get(seatId) ?? new Set<(prop: string) => void>();
    this.changedListeners.set(seatId, set);
    set.add(cb);
    return () => {
      set.delete(cb);
    };
  }

  sit(seatNode: LiveNode, controller: CharacterPhysicsController): boolean {
    if (seatNode.destroyed) return false;
    if (seatNode.type !== 'seat' && seatNode.type !== 'vehicle_seat') return false;
    if (seatNode.def.seatDisabled === true) return false;
    if (this.occupiedSeatId === seatNode.id) return true;

    const until = this.cooldownUntil.get(seatNode.id) ?? 0;
    if (Date.now() < until) return false;

    if (this.occupiedSeatId) this.unsit(controller, false);

    this.occupiedSeatId = seatNode.id;
    this.vehicleSpeed = 0;
    this.throttleFloat = 0;
    this.steerFloat = 0;
    this.snapPlayerToSeat(seatNode, controller);
    this.emitChanged(seatNode.id, 'Occupant');
    return true;
  }

  unsit(controller: CharacterPhysicsController, jumpOut = true): boolean {
    const prevId = this.occupiedSeatId;
    if (!prevId) return false;

    this.occupiedSeatId = null;
    this.vehicleSpeed = 0;
    this.throttleFloat = 0;
    this.steerFloat = 0;
    this.cooldownUntil.set(prevId, Date.now() + UNSEAT_COOLDOWN_MS);

    const pos = controller.getPosition();
    controller.body.setPosition(pos.x, pos.y + (jumpOut ? 0.9 : 0.2), pos.z);
    controller.body.setVelocity(0, jumpOut ? 8.0 : 0, 0);
    controller.body.updateAABB();
    this.emitChanged(prevId, 'Occupant');
    this.emitChanged(prevId, 'ThrottleFloat');
    this.emitChanged(prevId, 'SteerFloat');
    return true;
  }

  tryEnterNearbySeat(pos: RuntimeVec3, controller: CharacterPhysicsController): boolean {
    let best: LiveNode | null = null;
    let bestDistSq = NEARBY_SEAT_RADIUS * NEARBY_SEAT_RADIUS;
    for (const node of this.world.getAll()) {
      if (node.destroyed || (node.type !== 'seat' && node.type !== 'vehicle_seat')) continue;
      if (node.def.seatDisabled === true || node.def.serviceId !== 'workspace') continue;
      const dx = node.position.x - pos.x;
      const dy = node.position.y - pos.y;
      const dz = node.position.z - pos.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq <= bestDistSq) {
        best = node;
        bestDistSq = distSq;
      }
    }
    return best ? this.sit(best, controller) : false;
  }

  /**
   * Steps seating or vehicle driving physics. Returns true when seated so the caller skips walk input.
   */
  stepSeatedFrame(
    dt: number,
    axes: { x: number; y: number },
    wantsJump: boolean,
    controller: CharacterPhysicsController,
    avatar?: HumanoidAvatarInstance | null
  ): boolean {
    const seat = this.getOccupiedSeat();
    if (!seat || seat.def.seatDisabled === true) {
      if (this.occupiedSeatId) this.unsit(controller, false);
      return false;
    }

    if (wantsJump) {
      this.unsit(controller, true);
      return false;
    }

    if (seat.type === 'vehicle_seat') {
      this.stepVehicleDrive(seat, dt, axes);
    }
    this.snapPlayerToSeat(seat, controller);
    if (avatar) {
      avatar.root.position.set(
        controller.body.position.x,
        controller.body.position.y,
        controller.body.position.z
      );
      avatar.root.rotation.y = seat.rotation.y;
      applySeatedAvatarPose(avatar);
    }
    return true;
  }

  dispose(): void {
    this.occupiedSeatId = null;
    this.vehicleSpeed = 0;
    this.changedListeners.clear();
    this.cooldownUntil.clear();
  }

  private snapPlayerToSeat(seat: LiveNode, controller: CharacterPhysicsController): void {
    const seatHeight = Math.max(0.2, seat.scale.y || 0.4);
    controller.body.setPosition(
      seat.position.x,
      seat.position.y + seatHeight * 0.5 + 0.55,
      seat.position.z
    );
    controller.body.setVelocity(0, 0, 0);
    controller.body.updateAABB();
    controller.setFacingAngle(seat.rotation.y);
  }

  private stepVehicleDrive(
    seat: LiveNode,
    dt: number,
    axes: { x: number; y: number }
  ): void {
    const prevThrottle = this.throttleFloat;
    const prevSteer = this.steerFloat;
    const throttle = Math.max(-1, Math.min(1, axes.y));
    const steer = Math.max(-1, Math.min(1, -axes.x));
    this.throttleFloat = throttle;
    this.steerFloat = steer;

    const maxSpeed = seat.def.maxSpeed ?? 28;
    const torque = seat.def.torque ?? 18;
    const turnSpeed = seat.def.turnSpeed ?? 2.4;

    const targetSpeed = throttle * maxSpeed;
    const accel = Math.abs(throttle) > 0.05 ? torque : Math.max(6, torque * 0.5);
    this.vehicleSpeed += (targetSpeed - this.vehicleSpeed) * Math.min(1, accel * dt * 0.25);
    if (Math.abs(this.vehicleSpeed) < 0.02 && Math.abs(throttle) < 0.05) this.vehicleSpeed = 0;

    const steerDir = Math.abs(this.vehicleSpeed) > 0.25 ? Math.sign(this.vehicleSpeed) : 1;
    const dYaw = steer * turnSpeed * steerDir * dt;
    const nextYaw = seat.rotation.y + dYaw;
    const dx = Math.sin(nextYaw) * this.vehicleSpeed * dt;
    const dz = Math.cos(nextYaw) * this.vehicleSpeed * dt;

    moveVehicleAssembly(seat, dx, dz, dYaw);

    if (prevThrottle !== this.throttleFloat) this.emitChanged(seat.id, 'ThrottleFloat');
    if (prevSteer !== this.steerFloat) this.emitChanged(seat.id, 'SteerFloat');
  }

  private emitChanged(seatId: string, prop: string): void {
    this.changedListeners.get(seatId)?.forEach((cb) => cb(prop));
  }
}

function moveVehicleAssembly(seat: LiveNode, dx: number, dz: number, dYaw: number): void {
  const pivotX = seat.position.x;
  const pivotZ = seat.position.z;
  const cos = Math.cos(dYaw);
  const sin = Math.sin(dYaw);

  const transformNode = (node: LiveNode) => {
    const relX = node.position.x - pivotX;
    const relZ = node.position.z - pivotZ;
    const rotX = relX * cos + relZ * sin;
    const rotZ = -relX * sin + relZ * cos;
    node.setPosition(pivotX + rotX + dx, node.position.y, pivotZ + rotZ + dz);
    node.setRotation(node.rotation.x, node.rotation.y + dYaw, node.rotation.z);
  };

  const visit = (root: LiveNode) => {
    transformNode(root);
    for (const child of root.children) visit(child);
  };

  if (seat.parent && seat.parent.type === 'model') {
    for (const part of seat.parent.children) visit(part);
  } else {
    visit(seat);
  }
}
