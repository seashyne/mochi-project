// Kinematic Character Controller with multi-probe ground detection, coyote time,
// jump buffering, ground snapping, and moving-platform riding.
// Ground probes ignore the character's own body, so contact is reported even
// when the capsule rests exactly on a surface without penetrating it.

import { PhysicsVec3 } from './types';
import { RigidBody } from './body';
import { PhysicsWorld } from './world';
import { Vec3Math } from './math';
import {
  computeBounceVelocityY,
  computeCameraRelativeVelocity,
  computeGroundAccelRates,
  stepTrussClimbing,
  type ClimbState
} from './characterSurfacePhysics';

export { computeCameraRelativeVelocity };

export interface CharacterControllerConfig {
  walkSpeed?: number;
  sprintMultiplier?: number;
  jumpVelocity?: number;
  coyoteDurationSec?: number;
  jumpBufferSec?: number;
  groundRayLength?: number;
  groundSnapDistance?: number;
  /** cos(maxSlope): 0.7 is roughly a 45 degree walkable limit. */
  minGroundNormalY?: number;
}

const DOWN: PhysicsVec3 = { x: 0, y: -1, z: 0 };
const GROUND_SKIN = 0.05;
const PROBE_SPREAD = 0.6;

export class CharacterPhysicsController {
  public body: RigidBody;
  private world: PhysicsWorld;
  private config: Required<CharacterControllerConfig>;

  private isGrounded = false;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private standingOnBodyId: string | null = null;
  private spawnPoint: PhysicsVec3;
  private facingAngle = 0;
  private lastAirFallSpeed = 0;
  private climbState: ClimbState = { active: false, normal: null, cooldown: 0, lastVerticalDir: 0 };

  constructor(body: RigidBody, world: PhysicsWorld, config?: CharacterControllerConfig) {
    this.body = body;
    this.world = world;
    this.spawnPoint = Vec3Math.clone(body.position);
    this.config = {
      walkSpeed: config?.walkSpeed ?? 7.5,
      sprintMultiplier: config?.sprintMultiplier ?? 1.55,
      jumpVelocity: config?.jumpVelocity ?? 10.5,
      coyoteDurationSec: config?.coyoteDurationSec ?? 0.15,
      jumpBufferSec: config?.jumpBufferSec ?? 0.15,
      groundRayLength: config?.groundRayLength ?? 0.3,
      groundSnapDistance: config?.groundSnapDistance ?? 0.2,
      minGroundNormalY: config?.minGroundNormalY ?? 0.7
    };
  }

  public setSpawnPoint(pos: PhysicsVec3): void {
    this.spawnPoint = Vec3Math.clone(pos);
  }

  public respawn(): void {
    this.body.setPosition(this.spawnPoint.x, this.spawnPoint.y + 0.5, this.spawnPoint.z);
    this.body.setVelocity(0, 0, 0);
    this.isGrounded = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.standingOnBodyId = null;
    this.facingAngle = 0;
    this.lastAirFallSpeed = 0;
    this.climbState = { active: false, normal: null, cooldown: 0, lastVerticalDir: 0 };
  }

  public update(
    moveAxes: { x: number; y: number },
    wantsJump: boolean,
    isSprinting: boolean,
    dt: number,
    cameraYaw = 0
  ): void {
    this.checkGrounded(dt);

    // Compute desired horizontal velocity with camera-relative orientation
    const currentSpeed = isSprinting ? this.config.walkSpeed * this.config.sprintMultiplier : this.config.walkSpeed;
    const { vx: targetVx, vz: targetVz, facingAngle } = computeCameraRelativeVelocity(
      { forward: moveAxes.y, strafe: moveAxes.x },
      cameraYaw,
      currentSpeed
    );

    const climb = stepTrussClimbing({
      world: this.world, body: this.body, state: this.climbState, moveAxes,
      targetVx, targetVz, facingAngle: this.facingAngle, wantsJump, isGrounded: this.isGrounded,
      jumpVelocity: this.config.jumpVelocity, walkSpeed: this.config.walkSpeed,
      halfHeight: this.halfHeight(), horizontalRadius: this.horizontalRadius(), dt
    });
    if (climb.climbing || climb.jumpedOff) {
      this.facingAngle = climb.facingAngle;
      this.isGrounded = false;
      this.standingOnBodyId = null;
      this.coyoteTimer = 0;
      this.lastAirFallSpeed = 0;
      if (climb.jumpedOff) this.jumpBufferTimer = 0;
      return;
    }

    if (moveAxes.x !== 0 || moveAxes.y !== 0) this.facingAngle = facingAngle;

    // Horizontal grip scales with the standing body's surface friction (Ice slides, Rubber grips)
    const isStopping = targetVx === 0 && targetVz === 0;
    const standingBody = this.isGrounded && this.standingOnBodyId ? this.world.getBody(this.standingOnBodyId) : undefined;
    const rates = computeGroundAccelRates(standingBody?.material.friction ?? 0.5);
    const accelRate = this.isGrounded ? (isStopping ? rates.brake : rates.accel) : 10.0;
    this.body.velocity.x += (targetVx - this.body.velocity.x) * Math.min(1.0, accelRate * dt);
    this.body.velocity.z += (targetVz - this.body.velocity.z) * Math.min(1.0, accelRate * dt);

    // Platform riding: inherit moving platform velocity if standing on one
    if (standingBody && standingBody.type === 'kinematic') {
      this.body.position.x += standingBody.velocity.x * dt;
      this.body.position.y += standingBody.velocity.y * dt;
      this.body.position.z += standingBody.velocity.z * dt;
      this.body.updateAABB();
    }

    // Jump handling with coyote time and input buffering
    this.jumpBufferTimer = wantsJump
      ? this.config.jumpBufferSec
      : Math.max(0, this.jumpBufferTimer - dt);

    if (this.jumpBufferTimer > 0 && (this.isGrounded || this.coyoteTimer > 0)) {
      this.body.velocity.y = this.config.jumpVelocity;
      this.isGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
    }

    if (!this.isGrounded) {
      this.lastAirFallSpeed = this.body.velocity.y < 0 ? -this.body.velocity.y : 0;
    }
  }

  /** Launch velocity for a jump, in metres per second. */
  public getJumpVelocity(): number {
    return this.config.jumpVelocity;
  }

  /**
   * Sets the launch velocity. `Humanoid.JumpPower` maps onto this; the mapping lives in
   * the Lua layer because the unit a script uses is not the unit the physics uses.
   */
  public setJumpVelocity(value: number): void {
    if (!Number.isFinite(value) || value <= 0) return;
    this.config.jumpVelocity = value;
  }

  public applyConfig(patch: Partial<CharacterControllerConfig>): void {
    if (patch.walkSpeed !== undefined && Number.isFinite(patch.walkSpeed) && patch.walkSpeed > 0) this.config.walkSpeed = patch.walkSpeed;
    if (patch.sprintMultiplier !== undefined && Number.isFinite(patch.sprintMultiplier) && patch.sprintMultiplier >= 1) this.config.sprintMultiplier = patch.sprintMultiplier;
    if (patch.jumpVelocity !== undefined && Number.isFinite(patch.jumpVelocity) && patch.jumpVelocity > 0) this.config.jumpVelocity = patch.jumpVelocity;
    if (patch.minGroundNormalY !== undefined && Number.isFinite(patch.minGroundNormalY)) this.config.minGroundNormalY = patch.minGroundNormalY;
  }

  public applyJumpPadImpulse(verticalVelocity = 18.0): void {
    this.body.velocity.y = verticalVelocity;
    this.isGrounded = false;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
  }

  public getGrounded(): boolean {
    return this.isGrounded;
  }

  public getClimbing(): boolean {
    return this.climbState.active;
  }

  public getPosition(): PhysicsVec3 {
    return this.body.position;
  }

  public getFacingAngle(): number {
    return this.facingAngle;
  }

  public setFacingAngle(angle: number): void {
    this.facingAngle = angle;
  }

  private halfHeight(): number {
    if (this.body.shape.type === 'box') return this.body.shape.halfExtents.y;
    if (this.body.shape.type === 'sphere') return this.body.shape.radius;
    if (this.body.shape.type === 'cylinder') return this.body.shape.halfHeight;
    return 1.0;
  }

  private horizontalRadius(): number {
    if (this.body.shape.type === 'box') {
      return Math.max(this.body.shape.halfExtents.x, this.body.shape.halfExtents.z);
    }
    if (this.body.shape.type === 'sphere') return this.body.shape.radius;
    if (this.body.shape.type === 'cylinder') return this.body.shape.radius;
    return 1.0;
  }

  /** Highest walkable surface under the five probe points, or null. */
  private probeGround(extraLength = 0): { bodyId: string | null; distance: number } | null {
    const pos = this.body.position;
    const originY = pos.y - this.halfHeight() + GROUND_SKIN;
    const spread = this.horizontalRadius() * PROBE_SPREAD;
    const maxDist = this.config.groundRayLength + GROUND_SKIN + extraLength;
    const rays = [
      { origin: { x: pos.x, y: originY, z: pos.z }, direction: DOWN, maxDistance: maxDist },
      { origin: { x: pos.x + spread, y: originY, z: pos.z }, direction: DOWN, maxDistance: maxDist },
      { origin: { x: pos.x - spread, y: originY, z: pos.z }, direction: DOWN, maxDistance: maxDist },
      { origin: { x: pos.x, y: originY, z: pos.z + spread }, direction: DOWN, maxDistance: maxDist },
      { origin: { x: pos.x, y: originY, z: pos.z - spread }, direction: DOWN, maxDistance: maxDist }
    ];

    const hits = this.world.raycastBatch(rays, { ignoreBodyId: this.body.id, ignorePassThrough: true });
    let best: { bodyId: string | null; distance: number } | null = null;
    for (const hit of hits) {
      if (!hit.hit || hit.bodyId === this.body.id) continue;
      if (hit.normal.y < this.config.minGroundNormalY) continue;
      if (!best || hit.distance < best.distance) {
        best = { bodyId: hit.bodyId, distance: hit.distance };
      }
    }
    return best;
  }

  private checkGrounded(dt: number): void {
    const rising = this.body.velocity.y > 0.1;
    const contact = this.probeGround();

    if (contact && !rising) {
      this.stand(contact.bodyId);
      return;
    }

    // Walking off a small ledge: snap down instead of going airborne for a frame.
    if (!rising && this.snapToGround()) return;

    this.isGrounded = false;
    this.standingOnBodyId = null;
    this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
  }

  private snapToGround(): boolean {
    const contact = this.probeGround(this.config.groundSnapDistance);
    if (!contact) return false;

    const drop = contact.distance - (this.config.groundRayLength + GROUND_SKIN);
    if (drop <= 0) {
      this.stand(contact.bodyId);
      return true;
    }
    if (drop > this.config.groundSnapDistance) return false;

    const impact = Math.max(this.lastAirFallSpeed, -this.body.velocity.y);
    this.body.position.y -= drop;
    this.body.velocity.y = 0;
    this.body.updateAABB();
    this.stand(contact.bodyId, impact);
    return true;
  }

  private stand(
    bodyId: string | null,
    impact = Math.max(this.lastAirFallSpeed, -this.body.velocity.y)
  ): void {
    if (!this.isGrounded && bodyId) {
      const surface = this.world.getBody(bodyId);
      const bounceVy = surface ? computeBounceVelocityY(impact, surface.material.restitution) : null;
      if (bounceVy !== null) {
        this.body.velocity.y = bounceVy;
        this.isGrounded = false;
        this.standingOnBodyId = null;
        this.coyoteTimer = 0;
        this.lastAirFallSpeed = 0;
        return;
      }
    }
    if (this.body.velocity.y < 0) this.body.velocity.y = 0;
    this.isGrounded = true;
    this.standingOnBodyId = bodyId;
    this.coyoteTimer = this.config.coyoteDurationSec;
    this.lastAirFallSpeed = 0;
  }
}
