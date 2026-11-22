import * as THREE from 'three';
import { RigidBody } from '../physics/body';
import { RigidBodyOptions } from '../physics/types';
import { PhysicsWorld } from '../physics/world';

export interface RigPartDefinition {
  name: string;
  geometry: THREE.BufferGeometry;
  position: THREE.Vector3;
  pivot: THREE.Vector3;
  parent?: string; // name of parent part
  material: THREE.Material;
  physicsOptions?: RigidBodyOptions;
}

export interface ModularRig {
  root: THREE.Group;
  parts: Record<string, THREE.Group>;
  physicsBodies: Record<string, RigidBody>;
  addToWorld: (world: PhysicsWorld) => void;
  removeFromWorld: (world: PhysicsWorld) => void;
  dispose: () => void;
}
