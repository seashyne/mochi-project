import { ModularRig } from './modularRig';
import { AnimationStateMachineRuntime } from '../animation/stateMachineRuntime';
import { AnimStateMachineDef } from '../animation/stateMachine';
import { MochiAnimationClip } from '../animation/clip';
import { createMeshResolver } from '../animation/animationPlayer';

export function createModularRigAnimation(
  rig: ModularRig,
  definition: AnimStateMachineDef,
  clips: MochiAnimationClip[]
): AnimationStateMachineRuntime {
  const meshes = Object.values(rig.parts);
  for (const [name, mesh] of Object.entries(rig.parts)) {
    (mesh.userData as { id?: string }).id = name;
  }
  const resolve = createMeshResolver(meshes);
  
  return new AnimationStateMachineRuntime(
    rig.root,
    definition,
    clips,
    resolve
  );
}
