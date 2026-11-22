// Per-node runtime state, keycode helpers, detached GUI roots, and prompt signal
// emitters shared between the Lua World UI API and WorldUiRuntime.

import { defaultGuiStore, type GuiTreeStore } from '../gui/guiStore';
import type { LiveNode } from './liveNode';
import { registerExternalGuiHost } from './luaGuiApi';
import { readProp } from './types';

export interface WorldUiNodeState {
  triggeredHandlers: Set<(player: Record<string, unknown>) => void>;
  shownHandlers: Set<() => void>;
  hiddenHandlers: Set<() => void>;
  holding: boolean;
  holdElapsed: number;
  wasVisible: boolean;
  guiRootId: string | null;
  adorneeNodeId: string | null;
}

const nodeStates = new WeakMap<LiveNode, WorldUiNodeState>();

export const WORLD_UI_INIT_PROPS = [
  'Enabled', 'ActionText', 'ObjectText', 'MaxActivationDistance', 'HoldDuration',
  'KeyboardKeyCode', 'RequiresLineOfSight', 'StudsOffset', 'MaxDistance', 'AlwaysOnTop',
  'Face', 'CanvasSize', 'PixelsPerStud', 'Adornee', 'Text', 'BackgroundColor3', 'TextColor3',
  'FillColor', 'OutlineColor', 'FillTransparency', 'OutlineTransparency', 'DepthMode'
] as const;

export function getWorldUiState(node: LiveNode): WorldUiNodeState {
  let state = nodeStates.get(node);
  if (!state) {
    state = {
      triggeredHandlers: new Set(),
      shownHandlers: new Set(),
      hiddenHandlers: new Set(),
      holding: false,
      holdElapsed: 0,
      wasVisible: false,
      guiRootId: null,
      adorneeNodeId: node.def.highlight?.adorneeId ?? null
    };
    nodeStates.set(node, state);
  }
  return state;
}

export function normalizeKeyCode(raw: unknown): string {
  const str = String(raw ?? '').trim();
  if (!str) return 'KeyE';
  if (/^[a-zA-Z]$/.test(str)) return `Key${str.toUpperCase()}`;
  if (/^[0-9]$/.test(str)) return `Digit${str}`;
  return str;
}

export function keyCodeToLabel(code: string): string {
  if (code.startsWith('Key') && code.length === 4) return code.slice(3).toUpperCase();
  if (code.startsWith('Digit') && code.length === 6) return code.slice(5);
  if (code === 'Space') return 'SPACE';
  if (code === 'Enter') return 'ENTER';
  if (code.startsWith('Shift')) return 'SHIFT';
  if (code.startsWith('Control')) return 'CTRL';
  return code.toUpperCase().slice(0, 6);
}

/** Ensures a detached container Frame in GuiTreeStore exists for a BillboardGui or SurfaceGui. */
export function ensureWorldGuiRoot(
  node: LiveNode,
  store: GuiTreeStore = defaultGuiStore,
  proxy?: Record<string, unknown>
): string {
  const state = getWorldUiState(node);
  if (state.guiRootId && store.get(state.guiRootId)) {
    if (proxy) registerExternalGuiHost(proxy, state.guiRootId);
    return state.guiRootId;
  }
  const container = store.create('Frame', `${node.name}_Root`);
  store.update(container.id, {
    size: { xScale: 1, xOffset: 0, yScale: 1, yOffset: 0 },
    position: { xScale: 0, xOffset: 0, yScale: 0, yOffset: 0 },
    backgroundTransparency: 1,
    visible: true
  });
  state.guiRootId = container.id;
  const targetProxy = proxy ?? node.luaProxy;
  if (targetProxy) registerExternalGuiHost(targetProxy, container.id);
  return container.id;
}

function invokeHandlers<T extends unknown[]>(
  node: LiveNode,
  handlers: Set<(...args: T) => void>,
  ...args: T
): void {
  for (const fn of [...handlers]) {
    try {
      fn(...args);
    } catch (error) {
      if (node.onError) node.onError(error);
      else console.error(`WorldUI handler failed on ${node.name}:`, error);
    }
  }
}

export function emitPromptTriggered(node: LiveNode, playerApi: Record<string, unknown>): void {
  invokeHandlers(node, getWorldUiState(node).triggeredHandlers, playerApi);
}

export function emitPromptShown(node: LiveNode): void {
  invokeHandlers(node, getWorldUiState(node).shownHandlers);
}

export function emitPromptHidden(node: LiveNode): void {
  invokeHandlers(node, getWorldUiState(node).hiddenHandlers);
}

export function applyWorldUiInitProps(
  proxy: Record<string, unknown>,
  props: unknown,
  nodeType?: string
): void {
  if (!props || typeof props !== 'object') return;
  for (const key of WORLD_UI_INIT_PROPS) {
    const val = readProp(props, key);
    if (val !== undefined) proxy[key] = val;
  }
  if (nodeType === 'billboard_gui') {
    const sizeVal = readProp(props, 'Size') ?? readProp(props, 'size');
    if (sizeVal !== undefined) proxy.Size = sizeVal;
  }
}
