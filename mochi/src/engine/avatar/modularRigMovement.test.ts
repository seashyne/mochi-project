import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { ModularRigMovementController } from './modularRigMovement';
import { ModularRig } from './modularRig';
import { PhysicsWorld } from '../physics/world';
import { RigidBody } from '../physics/body';

describe('ModularRigMovementController', () => {
  it('should sync rig parts with physics bodies', () => {
    const world = new PhysicsWorld();
    const rootBody = new RigidBody({ shape: { type: 'sphere', radius: 1 }, id: 'root', type: 'dynamic' });
    world.addBody(rootBody);

    const rig: ModularRig = {
      root: new THREE.Group(),
      parts: {
        root: new THREE.Group(),
      },
      physicsBodies: {
        root: rootBody,
      },
      addToWorld: vi.fn(),
      removeFromWorld: vi.fn(),
      dispose: vi.fn(),
    };

    const controller = new ModularRigMovementController(rig, world, 'root');
    
    // Simulate physics movement
    rootBody.setPosition(1, 2, 3);
    rootBody.setRotation(0.1, 0.2, 0.3);

    // Update controller to sync
    controller.update({ x: 0, y: 0 }, false, false, 0.016);

    expect(rig.parts.root.position.x).toBe(1);
    expect(rig.parts.root.position.y).toBe(2);
    expect(rig.parts.root.position.z).toBe(3);
    expect(rig.parts.root.rotation.x).toBe(0.1);
    expect(rig.parts.root.rotation.y).toBe(0.2);
    expect(rig.parts.root.rotation.z).toBe(0.3);
  });
});
