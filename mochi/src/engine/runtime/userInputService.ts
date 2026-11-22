// Lua-accessible `UserInputService`: keyboard, mouse buttons, mouse movement,
// mouse wheel, and touch pinch gestures with accurate `gameProcessed` gating
// whenever a GUI TextBox or editable DOM input has focus.

import { defaultGuiStore, type GuiTreeStore } from '../gui/guiStore';
import { lastFunction } from './luaProxyUtils';
import { normalizeKeyCode } from './worldUiState';

export interface LuaInputObject {
  UserInputType: string;
  UserInputState: string;
  KeyCode: string;
  Position: { x: number; y: number; z: number };
  Delta: { x: number; y: number; z: number };
}

type InputListener = (input: LuaInputObject, gameProcessed: boolean) => void;
type PinchListener = (
  positions: Array<{ x: number; y: number }>,
  scale: number,
  velocity: number,
  state: string,
  gameProcessed: boolean
) => void;

function isEditableDomTarget(target: EventTarget | null | undefined): boolean {
  if (!target || typeof HTMLElement === 'undefined') return false;
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function mouseButtonType(button: number): string {
  if (button === 2) return 'MouseButton2';
  if (button === 1) return 'MouseButton3';
  return 'MouseButton1';
}

export class RuntimeUserInputService {
  private readonly pressedKeys = new Set<string>();
  private readonly beganListeners = new Set<InputListener>();
  private readonly changedListeners = new Set<InputListener>();
  private readonly endedListeners = new Set<InputListener>();
  private readonly pinchListeners = new Set<PinchListener>();
  private readonly touches = new Map<number, { x: number; y: number }>();
  private mousePos = { x: 0, y: 0 };
  private pinchStartDist = 0;
  private lastPinchScale = 1;
  private lastPinchTime = 0;
  private detachDom: (() => void) | null = null;
  private cachedProxy: Record<string, unknown> | null = null;

  constructor(private readonly guiStore: GuiTreeStore = defaultGuiStore) {}

  public attach(target: EventTarget): () => void {
    this.detach();
    const onKeyDown = (e: Event) => {
      const ke = e as KeyboardEvent;
      if (ke.repeat) return;
      this.dispatchKeyDown(ke.code, this.isGameProcessed(ke.target));
    };
    const onKeyUp = (e: Event) => {
      const ke = e as KeyboardEvent;
      this.dispatchKeyUp(ke.code, this.isGameProcessed(ke.target));
    };
    const onPointerDown = (e: Event) => {
      const pe = e as PointerEvent;
      this.dispatchMouseButton(pe.button, true, pe.clientX, pe.clientY, this.isGameProcessed(pe.target));
    };
    const onPointerUp = (e: Event) => {
      const pe = e as PointerEvent;
      this.dispatchMouseButton(pe.button, false, pe.clientX, pe.clientY, this.isGameProcessed(pe.target));
    };
    const onPointerMove = (e: Event) => {
      const pe = e as PointerEvent;
      const dx = pe.clientX - this.mousePos.x;
      const dy = pe.clientY - this.mousePos.y;
      this.dispatchMouseMove(pe.clientX, pe.clientY, dx, dy, this.isGameProcessed(pe.target));
    };
    const onWheel = (e: Event) => {
      const we = e as WheelEvent;
      this.dispatchMouseWheel(we.deltaY, we.clientX, we.clientY, this.isGameProcessed(we.target));
    };
    const onTouch = (e: Event) => this.handleTouchEvent(e as TouchEvent);

    target.addEventListener('keydown', onKeyDown);
    target.addEventListener('keyup', onKeyUp);
    target.addEventListener('pointerdown', onPointerDown);
    target.addEventListener('pointerup', onPointerUp);
    target.addEventListener('pointermove', onPointerMove);
    target.addEventListener('wheel', onWheel, { passive: true });
    target.addEventListener('touchstart', onTouch, { passive: true });
    target.addEventListener('touchmove', onTouch, { passive: true });
    target.addEventListener('touchend', onTouch, { passive: true });

    this.detachDom = () => {
      target.removeEventListener('keydown', onKeyDown);
      target.removeEventListener('keyup', onKeyUp);
      target.removeEventListener('pointerdown', onPointerDown);
      target.removeEventListener('pointerup', onPointerUp);
      target.removeEventListener('pointermove', onPointerMove);
      target.removeEventListener('wheel', onWheel);
      target.removeEventListener('touchstart', onTouch);
      target.removeEventListener('touchmove', onTouch);
      target.removeEventListener('touchend', onTouch);
    };
    return () => this.detach();
  }

  public detach(): void {
    this.detachDom?.();
    this.detachDom = null;
    this.pressedKeys.clear();
    this.touches.clear();
  }

  public dispose(): void {
    this.detach();
    this.beganListeners.clear();
    this.changedListeners.clear();
    this.endedListeners.clear();
    this.pinchListeners.clear();
  }

  public isGameProcessed(target?: EventTarget | null): boolean {
    return this.guiStore.isTextInputFocused() || isEditableDomTarget(target);
  }

  public isKeyDown(keyCode: unknown): boolean {
    return this.pressedKeys.has(normalizeKeyCode(keyCode));
  }

  public getMouseLocation(): { x: number; y: number } {
    return { x: this.mousePos.x, y: this.mousePos.y };
  }

  public dispatchKeyDown(code: string, gameProcessed?: boolean): void {
    const key = normalizeKeyCode(code);
    this.pressedKeys.add(key);
    const gp = gameProcessed ?? this.isGameProcessed();
    this.emit(this.beganListeners, {
      UserInputType: 'Keyboard',
      UserInputState: 'Begin',
      KeyCode: key,
      Position: { x: 0, y: 0, z: 0 },
      Delta: { x: 0, y: 0, z: 0 }
    }, gp);
  }

  public dispatchKeyUp(code: string, gameProcessed?: boolean): void {
    const key = normalizeKeyCode(code);
    this.pressedKeys.delete(key);
    const gp = gameProcessed ?? this.isGameProcessed();
    this.emit(this.endedListeners, {
      UserInputType: 'Keyboard',
      UserInputState: 'End',
      KeyCode: key,
      Position: { x: 0, y: 0, z: 0 },
      Delta: { x: 0, y: 0, z: 0 }
    }, gp);
  }

  public dispatchMouseButton(button: number, down: boolean, x: number, y: number, gameProcessed?: boolean): void {
    this.mousePos = { x, y };
    const gp = gameProcessed ?? this.isGameProcessed();
    this.emit(down ? this.beganListeners : this.endedListeners, {
      UserInputType: mouseButtonType(button),
      UserInputState: down ? 'Begin' : 'End',
      KeyCode: 'Unknown',
      Position: { x, y, z: 0 },
      Delta: { x: 0, y: 0, z: 0 }
    }, gp);
  }

  public dispatchMouseMove(x: number, y: number, dx: number, dy: number, gameProcessed?: boolean): void {
    this.mousePos = { x, y };
    const gp = gameProcessed ?? this.isGameProcessed();
    this.emit(this.changedListeners, {
      UserInputType: 'MouseMovement',
      UserInputState: 'Change',
      KeyCode: 'Unknown',
      Position: { x, y, z: 0 },
      Delta: { x: dx, y: dy, z: 0 }
    }, gp);
  }

  public dispatchMouseWheel(deltaY: number, x = this.mousePos.x, y = this.mousePos.y, gameProcessed?: boolean): void {
    this.mousePos = { x, y };
    const wheelZ = deltaY === 0 ? 0 : deltaY < 0 ? 1 : -1;
    const gp = gameProcessed ?? this.isGameProcessed();
    this.emit(this.changedListeners, {
      UserInputType: 'MouseWheel',
      UserInputState: 'Change',
      KeyCode: 'Unknown',
      Position: { x, y, z: wheelZ },
      Delta: { x: 0, y: 0, z: wheelZ }
    }, gp);
  }

  public dispatchTouchPinch(
    positions: Array<{ x: number; y: number }>,
    scale: number,
    velocity: number,
    state: 'Begin' | 'Change' | 'End',
    gameProcessed?: boolean
  ): void {
    const gp = gameProcessed ?? this.isGameProcessed();
    for (const fn of [...this.pinchListeners]) {
      try { fn(positions, scale, velocity, state, gp); } catch { /* isolate script errors */ }
    }
  }

  public createLuaProxy(): Record<string, unknown> {
    if (this.cachedProxy) return this.cachedProxy;
    const makeSig = <T extends (...a: never[]) => void>(set: Set<T>) => {
      const connect = (...args: unknown[]) => {
        const fn = lastFunction(args) as T | undefined;
        if (!fn) return { Disconnect: () => undefined };
        set.add(fn);
        return { Disconnect: () => { set.delete(fn); } };
      };
      return { Connect: connect, connect };
    };
    const proxy: Record<string, unknown> = {
      Name: 'UserInputService',
      ClassName: 'UserInputService',
      KeyboardEnabled: true,
      MouseEnabled: true,
      TouchEnabled: typeof window !== 'undefined' && 'ontouchstart' in window,
      InputBegan: makeSig(this.beganListeners),
      InputChanged: makeSig(this.changedListeners),
      InputEnded: makeSig(this.endedListeners),
      TouchPinch: makeSig(this.pinchListeners),
      GetMouseLocation: () => this.getMouseLocation()
    };
    proxy.IsKeyDown = (...args: unknown[]) => {
      const code = args[0] === proxy ? args[1] : args[0];
      return this.isKeyDown(code);
    };
    this.cachedProxy = proxy;
    return proxy;
  }

  private emit(set: Set<InputListener>, input: LuaInputObject, gp: boolean): void {
    for (const fn of [...set]) {
      try { fn(input, gp); } catch { /* isolate script errors */ }
    }
  }

  private handleTouchEvent(event: TouchEvent): void {
    const list = event.changedTouches;
    for (let i = 0; i < list.length; i += 1) {
      const t = list[i];
      if (event.type === 'touchend') this.touches.delete(t.identifier);
      else this.touches.set(t.identifier, { x: t.clientX, y: t.clientY });
    }
    const pts = Array.from(this.touches.values());
    if (pts.length >= 2) {
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const now = performance.now();
      if (this.pinchStartDist <= 0 || event.type === 'touchstart') {
        this.pinchStartDist = Math.max(1, dist);
        this.lastPinchScale = 1;
        this.lastPinchTime = now;
        this.dispatchTouchPinch(pts.slice(0, 2), 1, 0, 'Begin', this.isGameProcessed(event.target));
      } else {
        const scale = dist / this.pinchStartDist;
        const dt = Math.max(0.001, (now - this.lastPinchTime) / 1000);
        const velocity = (scale - this.lastPinchScale) / dt;
        this.lastPinchScale = scale;
        this.lastPinchTime = now;
        this.dispatchTouchPinch(pts.slice(0, 2), scale, velocity, 'Change', this.isGameProcessed(event.target));
      }
    } else if (this.pinchStartDist > 0) {
      this.pinchStartDist = 0;
      this.dispatchTouchPinch(pts, this.lastPinchScale, 0, 'End', this.isGameProcessed(event.target));
    }
  }
}
