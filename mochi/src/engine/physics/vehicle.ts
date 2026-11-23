// 4-wheel raycast vehicle physics solver: spring-damper suspension, pitch/roll
// torque, forward drive traction, steering yaw, brake damping, and lateral tire grip.
// Backed by `step_vehicle_suspension` in the Rust kernel with a pure TS reference.

import type { RigidBody } from './body';
import { IDENTITY_MATRIX, rotate } from './oriented';
import type { PhysicsVec3 } from './types';
import { getWasmKernel } from './wasmPhysics';
import type { PhysicsWorld } from './world';

export interface VehicleSuspensionParams {
  invMass: number;
  invInertia: number;
  restLength: number;
  springK: number;
  damperC: number;
  throttleForce: number;
  steerYawRate: number;
  brakeDamping: number;
  lateralGrip: number;
}

export interface VehicleStepResult {
  groundedWheels: number;
  compressions: [number, number, number, number];
}

/** Pure TypeScript reference for `step_vehicle_suspension` in `crates/mochi-kernel/src/solver.rs`. */
export function stepVehicleSuspensionTs(
  vel: Float32Array,
  wheelOffsets: Float32Array,
  wheelHitDists: Float32Array,
  params: VehicleSuspensionParams,
  forwardXz: [number, number],
  dt: number
): VehicleStepResult {
  const compressions: [number, number, number, number] = [0, 0, 0, 0];
  if (dt <= 0) return { groundedWheels: 0, compressions };

  const restLen = Math.max(1e-4, params.restLength);
  let grounded = 0;

  for (let w = 0; w < 4; w++) {
    const d = wheelHitDists[w];
    if (d >= 0 && d < restLen) {
      grounded += 1;
      const comp = Math.max(0, restLen - d);
      compressions[w] = Math.min(1, comp / restLen);
      const rx = wheelOffsets[w * 3];
      const rz = wheelOffsets[w * 3 + 2];
      const vWheelY = vel[1] + (vel[3] * rz - vel[5] * rx);
      const fSusp = Math.max(0, params.springK * comp - params.damperC * vWheelY);
      vel[1] += fSusp * params.invMass * dt;
      vel[3] += rz * fSusp * params.invInertia * dt;
      vel[5] -= rx * fSusp * params.invInertia * dt;
    }
  }

  if (grounded > 0) {
    const traction = grounded * 0.25;
    const fx = forwardXz[0];
    const fz = forwardXz[1];
    vel[0] += fx * params.throttleForce * params.invMass * traction * dt;
    vel[2] += fz * params.throttleForce * params.invMass * traction * dt;

    const rx = -fz;
    const rz = fx;
    const latSpeed = vel[0] * rx + vel[2] * rz;
    const latKill = Math.min(0.95, params.lateralGrip * traction * dt);
    vel[0] -= rx * latSpeed * latKill;
    vel[2] -= rz * latSpeed * latKill;

    if (params.brakeDamping > 0) {
      const brakeMul = 1 - Math.min(0.95, params.brakeDamping * traction * dt);
      vel[0] *= brakeMul;
      vel[2] *= brakeMul;
    }
    vel[4] = params.steerYawRate * traction;
  }

  return { groundedWheels: grounded, compressions };
}

/** WASM kernel bridge for `step_vehicle_suspension`. Returns null if WASM is not loaded. */
export function stepVehicleSuspensionWasm(
  vel: Float32Array,
  wheelOffsets: Float32Array,
  wheelHitDists: Float32Array,
  params: VehicleSuspensionParams,
  forwardXz: [number, number],
  dt: number
): VehicleStepResult | null {
  const kernel = getWasmKernel();
  if (!kernel || typeof kernel.step_vehicle_suspension !== 'function' || dt <= 0) {
    return null;
  }

  kernel.scratch_reset();
  const velPtr = kernel.scratch_alloc(6 * 4, 4);
  const offPtr = kernel.scratch_alloc(12 * 4, 4);
  const distPtr = kernel.scratch_alloc(4 * 4, 4);
  const paramPtr = kernel.scratch_alloc(9 * 4, 4);
  const fwdPtr = kernel.scratch_alloc(2 * 4, 4);
  const compPtr = kernel.scratch_alloc(4 * 4, 4);

  const mem = kernel.memory.buffer;
  new Float32Array(mem, velPtr, 6).set(vel);
  new Float32Array(mem, offPtr, 12).set(wheelOffsets);
  new Float32Array(mem, distPtr, 4).set(wheelHitDists);
  new Float32Array(mem, paramPtr, 9).set([
    params.invMass,
    params.invInertia,
    params.restLength,
    params.springK,
    params.damperC,
    params.throttleForce,
    params.steerYawRate,
    params.brakeDamping,
    params.lateralGrip
  ]);
  new Float32Array(mem, fwdPtr, 2).set(forwardXz);

  const grounded = kernel.step_vehicle_suspension(
    velPtr,
    offPtr,
    distPtr,
    paramPtr,
    fwdPtr,
    dt,
    compPtr
  );

  vel.set(new Float32Array(kernel.memory.buffer, velPtr, 6));
  const comp = new Float32Array(kernel.memory.buffer, compPtr, 4);
  return {
    groundedWheels: grounded,
    compressions: [comp[0], comp[1], comp[2], comp[3]]
  };
}

export interface RaycastVehicleConfig {
  restLength?: number;
  springK?: number;
  damperC?: number;
  engineForce?: number;
  maxSteerYawRate?: number;
  lateralGrip?: number;
  wheelOffsets?: [PhysicsVec3, PhysicsVec3, PhysicsVec3, PhysicsVec3];
}

export class RaycastVehicle {
  public throttle = 0;
  public steer = 0;
  public brake = 0;
  public useKernel = true;
  public readonly wheelOffsets: [PhysicsVec3, PhysicsVec3, PhysicsVec3, PhysicsVec3];
  public readonly restLength: number;
  public readonly springK: number;
  public readonly damperC: number;
  public readonly engineForce: number;
  public readonly maxSteerYawRate: number;
  public readonly lateralGrip: number;

  constructor(
    public readonly chassis: RigidBody,
    config: RaycastVehicleConfig = {}
  ) {
    const hx = chassis.shape.type === 'box' ? chassis.shape.halfExtents.x * 0.85 : 1.1;
    const hy = chassis.shape.type === 'box' ? -chassis.shape.halfExtents.y * 0.5 : -0.4;
    const hz = chassis.shape.type === 'box' ? chassis.shape.halfExtents.z * 0.8 : 1.6;
    this.wheelOffsets = config.wheelOffsets ?? [
      { x: -hx, y: hy, z: hz },
      { x: hx, y: hy, z: hz },
      { x: -hx, y: hy, z: -hz },
      { x: hx, y: hy, z: -hz }
    ];
    this.restLength = config.restLength ?? 1.25;
    this.springK = config.springK ?? 48;
    this.damperC = config.damperC ?? 6.5;
    this.engineForce = config.engineForce ?? 28;
    this.maxSteerYawRate = config.maxSteerYawRate ?? 2.2;
    this.lateralGrip = config.lateralGrip ?? 7.5;
  }

  public step(world: PhysicsWorld, dt: number): VehicleStepResult {
    const rot = this.chassis.getRotationMatrix() ?? IDENTITY_MATRIX;
    const worldOffsets = new Float32Array(12);
    const rays = this.wheelOffsets.map((local, i) => {
      const wOff = rotate(rot, local);
      worldOffsets[i * 3] = wOff.x;
      worldOffsets[i * 3 + 1] = wOff.y;
      worldOffsets[i * 3 + 2] = wOff.z;
      return {
        origin: {
          x: this.chassis.position.x + wOff.x,
          y: this.chassis.position.y + wOff.y,
          z: this.chassis.position.z + wOff.z
        },
        direction: { x: 0, y: -1, z: 0 },
        maxDistance: this.restLength
      };
    });

    const hits = world.raycastBatch(rays, { ignoreBodyId: this.chassis.id });
    const hitDists = new Float32Array(4);
    for (let i = 0; i < 4; i++) {
      hitDists[i] = hits[i]?.hit ? hits[i].distance : -1;
    }

    const yaw = this.chassis.rotation.y;
    const forwardXz: [number, number] = [Math.sin(yaw), Math.cos(yaw)];
    const vel = new Float32Array([
      this.chassis.velocity.x,
      this.chassis.velocity.y,
      this.chassis.velocity.z,
      this.chassis.angularVelocity.x,
      this.chassis.angularVelocity.y,
      this.chassis.angularVelocity.z
    ]);

    const params: VehicleSuspensionParams = {
      invMass: this.chassis.invMass,
      invInertia: this.chassis.invInertia,
      restLength: this.restLength,
      springK: this.springK,
      damperC: this.damperC,
      throttleForce: Math.max(-1, Math.min(1, this.throttle)) * this.engineForce,
      steerYawRate: Math.max(-1, Math.min(1, this.steer)) * this.maxSteerYawRate,
      brakeDamping: Math.max(0, Math.min(1, this.brake)) * 10,
      lateralGrip: this.lateralGrip
    };

    const res =
      (this.useKernel && stepVehicleSuspensionWasm(vel, worldOffsets, hitDists, params, forwardXz, dt)) ||
      stepVehicleSuspensionTs(vel, worldOffsets, hitDists, params, forwardXz, dt);

    this.chassis.setVelocity(vel[0], vel[1], vel[2]);
    this.chassis.angularVelocity.x = vel[3];
    this.chassis.angularVelocity.y = vel[4];
    this.chassis.angularVelocity.z = vel[5];
    return res;
  }
}
