import { PHYSICS_STEP_SECONDS } from '../physics/fixedStep';
import { interpolateCharacterPosition } from '../physics/characterInterpolation';
import type { PhysicsWorld } from '../physics/world';
import type { PlaytestPlayer } from './playtestPlayer';
import type { RuntimeWorld } from './objectRegistry';
import type { SeatRuntime } from './seatRuntime';

export class PlaytestPhysicsStep {
  private accumulator = 0;
  private previous = { x: 0, y: 0, z: 0 };
  readonly displayPosition = { x: 0, y: 0, z: 0 };

  reset(player?: PlaytestPlayer): void {
    this.accumulator = 0;
    if (player) {
      Object.assign(this.previous, player.getPosition());
      Object.assign(this.displayPosition, this.previous);
    }
  }

  advance(dt: number, physics: PhysicsWorld, world: RuntimeWorld, player: PlaytestPlayer,
    yaw: number, seats: SeatRuntime | null
  ): void {
    this.accumulator += dt;
    while (this.accumulator >= PHYSICS_STEP_SECONDS) {
      Object.assign(this.previous, player.getPosition());
      world.applyAuthoritativeTransforms();
      player.stepInput(PHYSICS_STEP_SECONDS, yaw, seats);
      physics.step(PHYSICS_STEP_SECONDS);
      this.accumulator -= PHYSICS_STEP_SECONDS;
    }
    world.syncFromPhysics();
    interpolateCharacterPosition(this.displayPosition, this.previous, player.getPosition(),
      this.accumulator / PHYSICS_STEP_SECONDS);
  }
}
