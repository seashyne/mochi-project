import type { InputController } from '../../engine/inputController';
import { interpolateCharacterPosition } from '../../engine/physics/characterInterpolation';
import type { RuntimeEngine } from '../../engine/runtimeEngine';
import type { MountedWorldHandle } from './playWorldLoader';
import {
  applyPlayerCameraInput, renderPlayerFrame, stepPlayerControls, type PlayerFrameContext
} from './playerFrameStep';

interface PlayerFrameOptions extends Pick<PlayerFrameContext,
  'playerBody' | 'controller' | 'followCamera' | 'avatar' | 'localPos' | 'multiplayer' | 'runtime' |
  'fallRespawn' | 'onFallRespawn' | 'emote'
> {
  getWorld(): MountedWorldHandle | null;
  getCapabilities(): PlayerFrameContext['experienceCapabilities'];
  getCameraMode(): PlayerFrameContext['cameraLockMode'];
  getVoiceClient(): PlayerFrameContext['voiceClient'];
  beforeRender?(dt: number): void;
}

/** Binds one input sample to the simulation and keeps camera and avatar rendering on their frame clock. */
export function bindPlayerFrameLoop(engine: RuntimeEngine, input: InputController, options: PlayerFrameOptions) {
  const previous = { ...options.playerBody.position };
  const renderPos = { ...previous };
  let state = input.poll(false);
  let cameraMode: ReturnType<typeof applyPlayerCameraInput> = 'free';
  let seated = false;
  let pausedVelocity: PlayerFrameContext['pausedVelocity'] = null;
  const worldUpdate: PlayerFrameContext['worldUpdate'] = pos => options.getWorld()?.update(pos) ?? true;

  const stopPhysics = engine.onBeforePhysics(dt => {
    Object.assign(previous, options.playerBody.position);
    options.runtime?.prePhysics();
    const world = options.getWorld();
    world?.tick(dt);
    const worldReady = world?.isReady() ?? true;
    // Read the tap every tick even if the key is held. A tap survives frames with no physics.
    const tap = input.takeQueuedJump();
    ({ seated, pausedVelocity } = stepPlayerControls(
      { ...options, state, dt, pausedVelocity, worldReady, worldUpdate },
      tap || state.actions.jump
    ));
  });
  const stopRender = engine.onBeforeRender((deltaSec, alpha) => {
    options.beforeRender?.(deltaSec);
    const dt = Math.max(0.001, Math.min(0.05, deltaSec));
    interpolateCharacterPosition(renderPos, previous, options.playerBody.position, alpha);
    renderPlayerFrame({
      ...options, dt, renderPos, voiceClient: options.getVoiceClient(),
      experienceCapabilities: options.getCapabilities()
    }, cameraMode, seated);
  });
  return {
    get state() { return state; },
    readInput(dt: number) {
      state = input.poll(false);
      cameraMode = applyPlayerCameraInput({
        state, dt, followCamera: options.followCamera, cameraLockMode: options.getCameraMode(),
        experienceCapabilities: options.getCapabilities()
      });
    },
    dispose() {
      stopPhysics();
      stopRender();
    }
  };
}
