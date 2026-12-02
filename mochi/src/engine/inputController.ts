// Unified Input Controller for Keyboard, Mouse/Pointer-Lock, Wheel Zoom, Touch, and Gamepad.
// Protects against stuck keys on blur, chat input bleed, and browser right-click menus.

export interface NormalizedInputState {
  axes: {
    x: number;
    y: number;
  };
  actions: {
    jump: boolean;
    sprint: boolean;
    pause: boolean;
  };
  pointer: {
    isDown: boolean;
    isLocked: boolean;
    x: number;
    y: number;
    dx: number;
    dy: number;
    wheelDelta: number;
  };
}

const GAMEPLAY_PREVENT_DEFAULT_KEYS = new Set([
  'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'
]);

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export class InputController {
  private activeKeys = new Set<string>();
  private pointerDown = false;
  private activePointerId: number | null = null;
  private pointerX = 0;
  private pointerY = 0;
  private pointerDeltaX = 0;
  private pointerDeltaY = 0;
  private wheelDelta = 0;
  private targetElement: HTMLElement | Window | null = null;
  private isAttached = false;

  // Virtual touch controls
  private virtualJoystickX = 0;
  private virtualJoystickY = 0;
  private virtualJump = false;
  private virtualSprint = false;

  private isPointerLocked(): boolean {
    if (typeof document === 'undefined' || !this.targetElement || this.targetElement === window) {
      return false;
    }
    return document.pointerLockElement === this.targetElement;
  }

  private clearInputs = () => {
    this.activeKeys.clear();
    this.pointerDown = false;
    this.activePointerId = null;
    this.pointerDeltaX = 0;
    this.pointerDeltaY = 0;
    this.wheelDelta = 0;
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (isTypingTarget(e.target)) return;
    if (GAMEPLAY_PREVENT_DEFAULT_KEYS.has(e.code)) e.preventDefault();
    this.activeKeys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.activeKeys.delete(e.code);
  };

  private onContextMenu = (e: Event) => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent) => {
    if (isTypingTarget(e.target)) return;
    e.preventDefault();
    this.wheelDelta += Math.sign(e.deltaY) * Math.min(1.5, Math.max(0.45, Math.abs(e.deltaY) / 100));
  };

  private onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.button !== 2) return;
    this.pointerDown = true;
    this.activePointerId = e.pointerId;
    this.pointerX = e.clientX;
    this.pointerY = e.clientY;
    this.pointerDeltaX = 0;
    this.pointerDeltaY = 0;
    if (this.targetElement instanceof HTMLElement && typeof this.targetElement.setPointerCapture === 'function') {
      try {
        this.targetElement.setPointerCapture(e.pointerId);
      } catch {
        /* ignore synthetic pointer events without active pointer */
      }
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    const locked = this.isPointerLocked();
    if (locked || this.pointerDown) {
      const hasMovement = typeof e.movementX === 'number' && typeof e.movementY === 'number';
      this.pointerDeltaX += locked || hasMovement ? e.movementX : e.clientX - this.pointerX;
      this.pointerDeltaY += locked || hasMovement ? e.movementY : e.clientY - this.pointerY;
    }
    this.pointerX = e.clientX;
    this.pointerY = e.clientY;
  };

  private onPointerUp = (e: PointerEvent) => {
    this.pointerDown = false;
    if (
      this.activePointerId !== null &&
      this.targetElement instanceof HTMLElement &&
      typeof this.targetElement.hasPointerCapture === 'function' &&
      this.targetElement.hasPointerCapture(e.pointerId)
    ) {
      try {
        this.targetElement.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
    this.activePointerId = null;
  };

  private onTouchStart = (e: TouchEvent) => {
    if (e.touches.length > 0) {
      this.pointerDown = true;
      const touch = e.touches[0];
      this.pointerX = touch.clientX;
      this.pointerY = touch.clientY;
      this.pointerDeltaX = 0;
      this.pointerDeltaY = 0;
    }
  };

  private onTouchMove = (e: TouchEvent) => {
    if (this.pointerDown && e.touches.length > 0) {
      const touch = e.touches[0];
      this.pointerDeltaX += touch.clientX - this.pointerX;
      this.pointerDeltaY += touch.clientY - this.pointerY;
      this.pointerX = touch.clientX;
      this.pointerY = touch.clientY;
    }
  };

  private onTouchEnd = () => {
    this.pointerDown = false;
  };

  private onVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.hidden) this.clearInputs();
  };

  public attach(element: HTMLElement | Window = window): void {
    if (this.isAttached) return;
    this.targetElement = element;
    this.isAttached = true;

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clearInputs);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }

    if (element && 'addEventListener' in element) {
      element.addEventListener('contextmenu', this.onContextMenu as EventListener);
      element.addEventListener('wheel', this.onWheel as EventListener, { passive: false });
      element.addEventListener('pointerdown', this.onPointerDown as EventListener);
      element.addEventListener('pointermove', this.onPointerMove as EventListener);
      element.addEventListener('pointerup', this.onPointerUp as EventListener);
      element.addEventListener('pointercancel', this.onPointerUp as EventListener);
      element.addEventListener('touchstart', this.onTouchStart as EventListener, { passive: true });
      element.addEventListener('touchmove', this.onTouchMove as EventListener, { passive: true });
      element.addEventListener('touchend', this.onTouchEnd as EventListener);
    }
  }

  public detach(): void {
    if (!this.isAttached) return;
    this.isAttached = false;

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clearInputs);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }

    if (this.targetElement && 'removeEventListener' in this.targetElement) {
      this.targetElement.removeEventListener('contextmenu', this.onContextMenu as EventListener);
      this.targetElement.removeEventListener('wheel', this.onWheel as EventListener);
      this.targetElement.removeEventListener('pointerdown', this.onPointerDown as EventListener);
      this.targetElement.removeEventListener('pointermove', this.onPointerMove as EventListener);
      this.targetElement.removeEventListener('pointerup', this.onPointerUp as EventListener);
      this.targetElement.removeEventListener('pointercancel', this.onPointerUp as EventListener);
      this.targetElement.removeEventListener('touchstart', this.onTouchStart as EventListener);
      this.targetElement.removeEventListener('touchmove', this.onTouchMove as EventListener);
      this.targetElement.removeEventListener('touchend', this.onTouchEnd as EventListener);
    }

    this.clearInputs();
    this.resetVirtualControls();
  }

  public setVirtualJoystick(x: number, y: number): void {
    this.virtualJoystickX = Math.max(-1, Math.min(1, x));
    this.virtualJoystickY = Math.max(-1, Math.min(1, y));
  }

  public setVirtualAction(action: 'jump' | 'sprint' | 'pause', active: boolean): void {
    if (action === 'jump') this.virtualJump = active;
    if (action === 'sprint') this.virtualSprint = active;
  }

  public resetVirtualControls(): void {
    this.virtualJoystickX = 0;
    this.virtualJoystickY = 0;
    this.virtualJump = false;
    this.virtualSprint = false;
  }

  public poll(): NormalizedInputState {
    let axisX = 0;
    let axisY = 0;

    if (this.activeKeys.has('KeyA') || this.activeKeys.has('ArrowLeft')) axisX -= 1;
    if (this.activeKeys.has('KeyD') || this.activeKeys.has('ArrowRight')) axisX += 1;
    if (this.activeKeys.has('KeyW') || this.activeKeys.has('ArrowUp')) axisY += 1;
    if (this.activeKeys.has('KeyS') || this.activeKeys.has('ArrowDown')) axisY -= 1;

    axisX += this.virtualJoystickX;
    axisY += this.virtualJoystickY;

    let jump = this.activeKeys.has('Space') || this.virtualJump;
    let sprint = this.activeKeys.has('ShiftLeft') || this.activeKeys.has('ShiftRight') || this.virtualSprint;
    let pause = this.activeKeys.has('Escape');

    let zoomDelta = this.wheelDelta;
    if (this.activeKeys.has('KeyI')) zoomDelta -= 0.25;
    if (this.activeKeys.has('KeyO')) zoomDelta += 0.25;
    this.wheelDelta = 0;

    if (typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function') {
      try {
        const gamepads = navigator.getGamepads();
        for (let i = 0; i < gamepads.length; i++) {
          const pad = gamepads[i];
          if (!pad || !pad.connected) continue;
          if (pad.axes.length >= 2) {
            const padX = pad.axes[0];
            const padY = -pad.axes[1];
            if (Math.abs(padX) > 0.15) axisX += padX;
            if (Math.abs(padY) > 0.15) axisY += padY;
          }
          if (pad.buttons.length > 0 && pad.buttons[0]?.pressed) jump = true;
          if (pad.buttons.length > 10 && pad.buttons[10]?.pressed) sprint = true;
          if (pad.buttons.length > 9 && pad.buttons[9]?.pressed) pause = true;
        }
      } catch {
        /* ignore gamepad error */
      }
    }

    const dx = this.pointerDeltaX;
    const dy = this.pointerDeltaY;
    this.pointerDeltaX = 0;
    this.pointerDeltaY = 0;

    return {
      axes: {
        x: Math.max(-1, Math.min(1, axisX)),
        y: Math.max(-1, Math.min(1, axisY))
      },
      actions: { jump, sprint, pause },
      pointer: {
        isDown: this.pointerDown,
        isLocked: this.isPointerLocked(),
        x: this.pointerX,
        y: this.pointerY,
        dx,
        dy,
        wheelDelta: zoomDelta
      }
    };
  }
}

export const defaultInputController = new InputController();
