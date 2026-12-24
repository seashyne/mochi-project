import {
  applyPlayerCameraInput, renderPlayerFrame, stepPlayerControls, type PlayerFrameContext
} from '../src/components/player/playerFrameStep';

export function stepPlayerFrame(context: PlayerFrameContext): void {
  const mode = applyPlayerCameraInput(context);
  const { seated } = stepPlayerControls(context);
  renderPlayerFrame(context, mode, seated);
}
