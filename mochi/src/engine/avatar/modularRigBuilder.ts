import * as THREE from 'three';
import { ModularRig, RigPartDefinition } from './modularRig';
import { RigidBody } from '../physics/body';
import { PhysicsWorld } from '../physics/world';

export function buildModularRig(
  definitions: RigPartDefinition[]
): ModularRig {
  const root = new THREE.Group();
  root.name = 'modular_rig';

  const parts: Record<string, THREE.Group> = {};
  const physicsBodies: Record<string, RigidBody> = {};

  // Build hierarchy
  for (const def of definitions) {
    const group = new THREE.Group();
    group.name = def.name;
    group.position.copy(def.position);

    const mesh = new THREE.Mesh(def.geometry, def.material);
    mesh.castShadow = true;
    group.add(mesh);

    parts[def.name] = group;
  }

  // Attach parts to parents
  for (const def of definitions) {
    if (def.parent) {
      parts[def.parent].add(parts[def.name]);
    } else {
      root.add(parts[def.name]);
    }
  }

  // Initialize physics bodies
  root.updateMatrixWorld(true);
  for (const def of definitions) {
    if (def.physicsOptions) {
      const worldPos = new THREE.Vector3();
      parts[def.name].getWorldPosition(worldPos);
      
      const body = new RigidBody({
        ...def.physicsOptions,
        position: { x: worldPos.x, y: worldPos.y, z: worldPos.z }
      });
      physicsBodies[def.name] = body;
    }
  }

  return {
    root,
    parts,
    physicsBodies,
    addToWorld: (world: PhysicsWorld) => {
      for (const body of Object.values(physicsBodies)) {
        world.addBody(body);
      }
    },
    removeFromWorld: (world: PhysicsWorld) => {
      for (const body of Object.values(physicsBodies)) {
        world.removeBody(body.id);
      }
    },
    dispose: () => {
      root.clear();
    }
  };
}
