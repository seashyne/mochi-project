interface GamepadInput { x: number; y: number; jump: boolean; sprint: boolean; pause: boolean }
const idle: GamepadInput = { x: 0, y: 0, jump: false, sprint: false, pause: false };

export function readGamepadInput(): GamepadInput {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return idle;
  const input = { ...idle };
  try {
    for (const pad of navigator.getGamepads()) {
      if (!pad?.connected) continue;
      const [x = 0, down = 0] = pad.axes;
      if (Math.abs(x) > 0.15) input.x += x;
      if (Math.abs(down) > 0.15) input.y -= down;
      input.jump ||= pad.buttons[0]?.pressed === true;
      input.sprint ||= pad.buttons[10]?.pressed === true;
      input.pause ||= pad.buttons[9]?.pressed === true;
    }
  } catch {
    return idle;
  }
  return input;
}
