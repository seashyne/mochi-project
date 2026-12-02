// Viewport navigation and picking, separated from the scene graph owner so the
// StudioScene class stays small enough for the SRP line ceiling.

import * as THREE from 'three';

export { StudioCameraRig, VIEW_PRESETS } from './studioCameraRig';
export type { ViewPreset } from './studioCameraRig';

export interface StudioDragEndMeta {
  button: number;
  clientX: number;
  clientY: number;
  moved: boolean;
  cancelled: boolean;
}

export interface StudioViewportHandlers {
  /** True while the transform gizmo owns the pointer. */
  isGizmoBusy: () => boolean;
  /** Return true to suppress camera orbit for the whole drag (e.g. sculpting). */
  onPrimaryDown: (event: PointerEvent) => boolean;
  onDragMove: (event: PointerEvent) => void;
  onDragEnd: (meta?: StudioDragEndMeta) => void;
  onRightClick?: (clientX: number, clientY: number) => void;
  orbit: (dx: number, dy: number) => void;
  look?: (dx: number, dy: number) => void;
  pan: (dx: number, dy: number) => void;
  zoom: (deltaY: number) => void;
  onWheelZoom?: (event: WheelEvent) => void;
  /** WASD/QE free-flight; delivered while fly mode or right-click look is active, plus Arrow keys. */
  onKeyChange?: (key: string, down: boolean) => void;
  onKeyClear?: () => void;
  onNavigationStateChange?: (active: boolean) => void;
  flyEnabled?: () => boolean;
  isTyping?: () => boolean;
}

const ARROW_NAV_KEYS = new Set(['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'pageup', 'pagedown']);
const DRAG_THRESHOLD_PX = 4;

function defaultTyping(): boolean {
  if (typeof document === 'undefined') return false;
  const active = document.activeElement as HTMLElement | null;
  if (!active) return false;
  if (active.closest?.('[role="tree"], [role="menu"], [role="dialog"], [role="separator"]')) return true;
  return (
    active.tagName === 'INPUT' ||
    active.tagName === 'TEXTAREA' ||
    active.tagName === 'SELECT' ||
    Boolean(active.isContentEditable)
  );
}

export function attachStudioPointer(
  canvas: HTMLCanvasElement,
  handlers: StudioViewportHandlers
): () => void {
  let dragging = false;
  let activePointerId: number | null = null;
  let orbitSuppressed = false;
  let panMode = false;
  let rightLookMode = false;
  let rmbHeld = false;
  let downButton = -1;
  let downX = 0;
  let downY = 0;
  let maxDragDist = 0;
  let lastX = 0;
  let lastY = 0;

  const onPointerDown = (event: PointerEvent) => {
    if (handlers.isGizmoBusy()) return;
    dragging = true;
    activePointerId = typeof event.pointerId === 'number' ? event.pointerId : null;
    orbitSuppressed = false;
    panMode = event.button === 1 || (event.button === 0 && event.altKey);
    rightLookMode = event.button === 2 && !event.altKey;
    rmbHeld = event.button === 2;
    downButton = event.button;
    downX = event.clientX;
    downY = event.clientY;
    maxDragDist = 0;
    lastX = event.clientX;
    lastY = event.clientY;
    if (rmbHeld) handlers.onNavigationStateChange?.(true);
    if (activePointerId !== null && typeof canvas.setPointerCapture === 'function') {
      try { canvas.setPointerCapture(activePointerId); } catch { /* ignore */ }
    }
    if (!panMode && event.button === 0 && handlers.onPrimaryDown(event)) orbitSuppressed = true;
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    const dist = Math.hypot(event.clientX - downX, event.clientY - downY);
    if (dist > maxDragDist) maxDragDist = dist;
    if (handlers.isGizmoBusy()) return;
    if (panMode) handlers.pan(dx, dy);
    else if (orbitSuppressed) handlers.onDragMove(event);
    else if (rightLookMode && handlers.look) {
      if (maxDragDist >= DRAG_THRESHOLD_PX) handlers.look(dx, dy);
    } else handlers.orbit(dx, dy);
  };

  const onPointerUp = (event?: PointerEvent) => {
    if (!dragging) return;
    if (activePointerId !== null && typeof canvas.releasePointerCapture === 'function') {
      try { canvas.releasePointerCapture(activePointerId); } catch { /* ignore */ }
    }
    const hadRmb = rmbHeld;
    const button = downButton;
    const clientX = event?.clientX ?? lastX;
    const clientY = event?.clientY ?? lastY;
    const cancelled = !event || event.type === 'pointercancel' || event.type === 'blur';
    const moved = maxDragDist >= DRAG_THRESHOLD_PX;
    dragging = false;
    activePointerId = null;
    orbitSuppressed = false;
    panMode = false;
    rightLookMode = false;
    rmbHeld = false;
    downButton = -1;
    if (hadRmb) {
      handlers.onNavigationStateChange?.(false);
      if (!handlers.flyEnabled?.()) handlers.onKeyClear?.();
    }
    handlers.onDragEnd({ button, clientX, clientY, moved, cancelled });
    if (hadRmb && !cancelled && !moved) {
      handlers.onRightClick?.(clientX, clientY);
    }
  };

  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    if (handlers.onWheelZoom) handlers.onWheelZoom(event);
    else handlers.zoom(event.deltaY);
  };

  const onContextMenu = (event: MouseEvent) => event.preventDefault();

  const onKeyDown = (event: KeyboardEvent) => {
    if ((handlers.isTyping ?? defaultTyping)()) return;
    const k = event.key.toLowerCase();
    const isArrow = ARROW_NAV_KEYS.has(k);
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!isArrow && k !== 'shift' && !handlers.flyEnabled?.() && !rmbHeld) return;
    if (isArrow) event.preventDefault();
    handlers.onKeyChange?.(event.key, true);
  };
  const onKeyUp = (event: KeyboardEvent) => {
    handlers.onKeyChange?.(event.key, false);
  };
  const onBlur = () => {
    onPointerUp();
    handlers.onKeyClear?.();
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('contextmenu', onContextMenu);
  if (typeof window !== 'undefined') {
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
  }
  canvas.addEventListener('wheel', onWheel, { passive: false });

  return () => {
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('contextmenu', onContextMenu);
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    }
    canvas.removeEventListener('wheel', onWheel);
  };
}

export interface StudioPick {
  root: THREE.Object3D;
  point: THREE.Vector3;
}

function isObjectHierarchyVisible(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur.visible === false || cur.userData?.studioHelper) return false;
    cur = cur.parent;
  }
  return true;
}

export function pickStudioObject(
  camera: THREE.Camera,
  meshes: THREE.Object3D[],
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
  acceptId?: (id: string) => boolean
): StudioPick | null {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const x = ((clientX - rect.left) / rect.width) * 2 - 1;
  const y = -((clientY - rect.top) / rect.height) * 2 + 1;
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2(x, y), camera);
  const hits = raycaster.intersectObjects(meshes, true);
  for (const hit of hits) {
    if (!isObjectHierarchyVisible(hit.object)) continue;
    let root: THREE.Object3D | null = hit.object;
    while (root && !root.userData.id) root = root.parent;
    const id = root?.userData.id as string | undefined;
    if (!root || !id) continue;
    if (acceptId && !acceptId(id)) continue;
    return { root, point: hit.point.clone() };
  }
  return null;
}
