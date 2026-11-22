import { ModularRig } from './modularRig';
import { PhysicsWorld } from '../physics/world';
import { CharacterPhysicsController, CharacterControllerConfig } from '../physics/characterController';

export class ModularRigMovementController {
  private rig: ModularRig;
  private controller: CharacterPhysicsController;

  constructor(
    rig: ModularRig,
    world: PhysicsWorld,
    rootBodyId: string,
    config?: CharacterControllerConfig
  ) {
    this.rig = rig;

    const rootBody = rig.physicsBodies[rootBodyId];
    if (!rootBody) {
      throw new Error(`Root body ${rootBodyId} not found in rig`);
    }

    this.controller = new CharacterPhysicsController(rootBody, world, config);
  }

  public update(
    moveAxes: { x: number; y: number },
    wantsJump: boolean,
    isSprinting: boolean,
    dt: number,
    cameraYaw = 0
  ): void {
    // 1. Update the root character controller
    this.controller.update(moveAxes, wantsJump, isSprinting, dt, cameraYaw);

    // 2. Synchronize rig parts with the physics bodies
    this.syncRigParts();
  }

  private syncRigParts(): void {
    for (const [partName, partGroup] of Object.entries(this.rig.parts)) {
      const body = this.rig.physicsBodies[partName];
      if (body) {
        partGroup.position.set(body.position.x, body.position.y, body.position.z);
        partGroup.rotation.set(body.rotation.x, body.rotation.y, body.rotation.z);
      }
    }
  }

  public getPosition() {
    return this.controller.getPosition();
  }

  public getGrounded() {
    return this.controller.getGrounded();
  }
}
