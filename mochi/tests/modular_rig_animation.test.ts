import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createModularRigAnimation } from '../src/engine/avatar/modularRigAnimation';
import { AnimStateMachineDef } from '../src/engine/animation/stateMachine';
import { MochiAnimationClip } from '../src/engine/animation/clip';
import { buildModularRig } from '../src/engine/avatar/modularRigBuilder';

describe('createModularRigAnimation', () => {
  it('creates an AnimationStateMachineRuntime for a modular rig', () => {
    const rig = buildModularRig([
      {
        name: 'root',
        geometry: new THREE.BoxGeometry(1, 1, 1),
        position: new THREE.Vector3(0, 0, 0),
        pivot: new THREE.Vector3(0, 0, 0),
        material: new THREE.MeshBasicMaterial()
      }
    ]);

    const definition: AnimStateMachineDef = {
      initial: 'idle',
      states: [{ id: 'idle', clipId: 'idle' }],
      transitions: []
    };

    const clips: MochiAnimationClip[] = [{
      id: 'idle',
      name: 'idle',
      duration: 1,
      loop: true,
      tracks: [{
        target: 'root',
        keyframes: [{ time: 0, position: { x: 0, y: 0, z: 0 } }]
      }]
    }];

    const runtime = createModularRigAnimation(rig, definition, clips);
    expect(runtime.state).toBe('idle');
    expect(runtime.clipId).toBe('idle');
  });
});
