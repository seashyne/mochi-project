// Lua API bindings for M23 3D World UI & VFX nodes:
// ProximityPrompt, BillboardGui, SurfaceGui, and Highlight.

import { defaultGuiStore, type GuiTreeStore } from '../gui/guiStore';
import {
  clampNumber,
  normalizeBillboardGui,
  normalizeHighlight,
  normalizeProximityPrompt,
  normalizeSurfaceGui,
  type SurfaceFace
} from '../studio/advancedTypes';
import type { LiveNode } from './liveNode';
import { createGuiProxy } from './luaGuiApi';
import type { RuntimeApiDeps } from './luaNodeApi';
import { defineAlias, lastFunction } from './luaProxyUtils';
import { notifyChanged } from './nodeSignals';
import { parseColor, toVec3 } from './types';
import {
  applyWorldUiInitProps,
  emitPromptTriggered,
  ensureWorldGuiRoot,
  getWorldUiState,
  normalizeKeyCode
} from './worldUiState';

export { applyWorldUiInitProps };

const VALID_FACES: Record<string, SurfaceFace> = {
  front: 'Front',
  back: 'Back',
  left: 'Left',
  right: 'Right',
  top: 'Top',
  bottom: 'Bottom'
};

function makeSignal<T extends unknown[]>(set: Set<(...args: T) => void>): Record<string, unknown> {
  const connect = (...args: unknown[]) => {
    const fn = lastFunction(args) as ((...a: T) => void) | undefined;
    if (!fn) return { Disconnect: () => undefined };
    set.add(fn);
    return { Disconnect: () => { set.delete(fn); } };
  };
  return { Connect: connect, connect };
}

function parse2DSize(value: unknown, fallback: [number, number]): [number, number] {
  if (Array.isArray(value)) {
    return [clampNumber(value[0], 1, 2048, fallback[0]), clampNumber(value[1], 1, 2048, fallback[1])];
  }
  if (value && typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    if (rec.xOffset !== undefined || rec.xScale !== undefined || rec.yOffset !== undefined || rec.yScale !== undefined) {
      const w = (Number(rec.xScale) || 0) * 40 + (Number(rec.xOffset) || 0);
      const h = (Number(rec.yScale) || 0) * 40 + (Number(rec.yOffset) || 0);
      return [clampNumber(w || fallback[0], 1, 2048, fallback[0]), clampNumber(h || fallback[1], 1, 2048, fallback[1])];
    }
    if (rec.x !== undefined || rec.y !== undefined) {
      return [clampNumber(rec.x, 1, 2048, fallback[0]), clampNumber(rec.y, 1, 2048, fallback[1])];
    }
  }
  return fallback;
}

function mergeGuiChildrenLookups(
  proxy: Record<string, unknown>,
  node: LiveNode,
  store: GuiTreeStore
): void {
  const baseFind = proxy.FindFirstChild as ((name: unknown, recursive?: unknown) => unknown) | undefined;
  const baseChildren = proxy.GetChildren as (() => unknown[]) | undefined;
  proxy.FindFirstChild = (name: unknown, recursive?: unknown) => {
    const liveMatch = baseFind?.(name, recursive);
    if (liveMatch !== undefined) return liveMatch;
    const rootId = ensureWorldGuiRoot(node, store, proxy);
    const wanted = String(name ?? '');
    const guiMatch = store.childrenOf(rootId).find((item) => item.name === wanted);
    return guiMatch ? createGuiProxy(store, guiMatch) : undefined;
  };
  proxy.WaitForChild = proxy.FindFirstChild;
  proxy.findFirstChild = proxy.FindFirstChild;
  proxy.GetChildren = () => {
    const live = baseChildren ? baseChildren() : [];
    const rootId = ensureWorldGuiRoot(node, store, proxy);
    const gui = store.childrenOf(rootId).map((child) => createGuiProxy(store, child));
    return [...live, ...gui];
  };
}

export interface WorldUiApiHelpers {
  resolveNode: (value: unknown) => LiveNode | undefined;
  wrapNode: (node: LiveNode) => Record<string, unknown>;
  guiStore?: GuiTreeStore;
}

function attachAdornee(
  proxy: Record<string, unknown>,
  node: LiveNode,
  deps: RuntimeApiDeps,
  helpers: WorldUiApiHelpers,
  onSyncId?: (id: string | undefined) => void
): void {
  const state = getWorldUiState(node);
  defineAlias(
    proxy,
    ['Adornee', 'adornee'],
    () => {
      const target = state.adorneeNodeId ? deps.world.get(state.adorneeNodeId) : undefined;
      return target ? helpers.wrapNode(target) : undefined;
    },
    (value) => {
      const resolved = helpers.resolveNode(value);
      state.adorneeNodeId = resolved ? resolved.id : null;
      onSyncId?.(resolved?.id);
      notifyChanged(node, 'Adornee');
    }
  );
}

/** Binds ProximityPrompt, BillboardGui, SurfaceGui, or Highlight Lua surface onto a node proxy. */
export function attachWorldUiApi(
  proxy: Record<string, unknown>,
  node: LiveNode,
  deps: RuntimeApiDeps,
  helpers: WorldUiApiHelpers
): void {
  const store = helpers.guiStore ?? defaultGuiStore;
  const state = getWorldUiState(node);

  if (node.type === 'proximity_prompt') {
    const def = (node.def.proximityPrompt = normalizeProximityPrompt(node.def.proximityPrompt));
    defineAlias(proxy, ['Enabled', 'enabled'], () => def.enabled, (v) => { def.enabled = Boolean(v); notifyChanged(node, 'Enabled'); });
    defineAlias(proxy, ['ActionText', 'actionText'], () => def.actionText, (v) => { def.actionText = String(v ?? '').slice(0, 64); notifyChanged(node, 'ActionText'); });
    defineAlias(proxy, ['ObjectText', 'objectText'], () => def.objectText, (v) => { def.objectText = String(v ?? '').slice(0, 64); notifyChanged(node, 'ObjectText'); });
    defineAlias(proxy, ['MaxActivationDistance', 'maxDistance'], () => def.maxDistance, (v) => { def.maxDistance = clampNumber(v, 0, 100, def.maxDistance); notifyChanged(node, 'MaxActivationDistance'); });
    defineAlias(proxy, ['HoldDuration', 'holdDuration'], () => def.holdDuration, (v) => { def.holdDuration = clampNumber(v, 0, 10, def.holdDuration); notifyChanged(node, 'HoldDuration'); });
    defineAlias(proxy, ['KeyboardKeyCode', 'keyboardKeyCode'], () => def.keyboardKeyCode, (v) => { def.keyboardKeyCode = normalizeKeyCode(v); notifyChanged(node, 'KeyboardKeyCode'); });
    defineAlias(proxy, ['RequiresLineOfSight', 'requiresLineOfSight'], () => def.requiresLineOfSight, (v) => { def.requiresLineOfSight = Boolean(v); notifyChanged(node, 'RequiresLineOfSight'); });
    proxy.Triggered = makeSignal(state.triggeredHandlers);
    proxy.PromptShown = makeSignal(state.shownHandlers);
    proxy.PromptHidden = makeSignal(state.hiddenHandlers);
    proxy.InputHoldBegin = () => {
      if (!def.enabled) return;
      if (def.holdDuration <= 0) {
        emitPromptTriggered(node, deps.playerApi ?? {});
      } else {
        state.holding = true;
        state.holdElapsed = 0;
      }
    };
    proxy.InputHoldEnd = () => { state.holding = false; state.holdElapsed = 0; };
    proxy.Trigger = () => { if (def.enabled) emitPromptTriggered(node, deps.playerApi ?? {}); };
    return;
  }

  if (node.type === 'billboard_gui') {
    const def = (node.def.billboardGui = normalizeBillboardGui(node.def.billboardGui));
    ensureWorldGuiRoot(node, store, proxy);
    defineAlias(proxy, ['Enabled', 'enabled'], () => def.enabled, (v) => { def.enabled = Boolean(v); notifyChanged(node, 'Enabled'); });
    defineAlias(proxy, ['Size', 'size'], () => ({ xScale: 0, xOffset: def.size[0], yScale: 0, yOffset: def.size[1] }), (v) => { def.size = parse2DSize(v, def.size); notifyChanged(node, 'Size'); });
    defineAlias(proxy, ['StudsOffset', 'studsOffset'], () => ({ x: def.studsOffset[0], y: def.studsOffset[1], z: def.studsOffset[2] }), (v) => {
      const vec = Array.isArray(v) ? { x: Number(v[0]) || 0, y: Number(v[1]) || 0, z: Number(v[2]) || 0 } : toVec3(v);
      def.studsOffset = [vec.x, vec.y, vec.z];
      notifyChanged(node, 'StudsOffset');
    });
    defineAlias(proxy, ['MaxDistance', 'maxDistance'], () => def.maxDistance, (v) => { def.maxDistance = clampNumber(v, 1, 1000, def.maxDistance); notifyChanged(node, 'MaxDistance'); });
    defineAlias(proxy, ['AlwaysOnTop', 'alwaysOnTop'], () => def.alwaysOnTop, (v) => { def.alwaysOnTop = Boolean(v); notifyChanged(node, 'AlwaysOnTop'); });
    defineAlias(proxy, ['Text', 'text'], () => def.text ?? '', (v) => { def.text = String(v ?? '').slice(0, 256); notifyChanged(node, 'Text'); });
    attachAdornee(proxy, node, deps, helpers);
    mergeGuiChildrenLookups(proxy, node, store);
    return;
  }

  if (node.type === 'surface_gui') {
    const def = (node.def.surfaceGui = normalizeSurfaceGui(node.def.surfaceGui));
    ensureWorldGuiRoot(node, store, proxy);
    defineAlias(proxy, ['Enabled', 'enabled'], () => def.enabled, (v) => { def.enabled = Boolean(v); notifyChanged(node, 'Enabled'); });
    defineAlias(proxy, ['Face', 'face'], () => def.face, (v) => {
      const face = VALID_FACES[String(v ?? '').trim().toLowerCase()];
      if (face) { def.face = face; notifyChanged(node, 'Face'); }
    });
    defineAlias(proxy, ['CanvasSize', 'canvasSize'], () => ({ x: def.canvasSize[0], y: def.canvasSize[1] }), (v) => { def.canvasSize = parse2DSize(v, def.canvasSize); notifyChanged(node, 'CanvasSize'); });
    defineAlias(proxy, ['PixelsPerStud', 'pixelsPerStud'], () => def.pixelsPerStud, (v) => { def.pixelsPerStud = clampNumber(v, 1, 500, def.pixelsPerStud); notifyChanged(node, 'PixelsPerStud'); });
    defineAlias(proxy, ['Text', 'text'], () => def.text ?? '', (v) => { def.text = String(v ?? '').slice(0, 512); notifyChanged(node, 'Text'); });
    defineAlias(proxy, ['BackgroundColor3', 'backgroundColor'], () => def.backgroundColor ?? '#1e293b', (v) => { def.backgroundColor = parseColor(v, '#1e293b'); notifyChanged(node, 'BackgroundColor3'); });
    defineAlias(proxy, ['TextColor3', 'textColor'], () => def.textColor ?? '#ffffff', (v) => { def.textColor = parseColor(v, '#ffffff'); notifyChanged(node, 'TextColor3'); });
    attachAdornee(proxy, node, deps, helpers);
    mergeGuiChildrenLookups(proxy, node, store);
    return;
  }

  if (node.type === 'highlight') {
    const def = (node.def.highlight = normalizeHighlight(node.def.highlight));
    if (def.adorneeId && !state.adorneeNodeId) state.adorneeNodeId = def.adorneeId;
    defineAlias(proxy, ['Enabled', 'enabled'], () => def.enabled, (v) => { def.enabled = Boolean(v); notifyChanged(node, 'Enabled'); });
    defineAlias(proxy, ['FillColor', 'fillColor'], () => def.fillColor, (v) => { def.fillColor = parseColor(v, def.fillColor); notifyChanged(node, 'FillColor'); });
    defineAlias(proxy, ['OutlineColor', 'outlineColor'], () => def.outlineColor, (v) => { def.outlineColor = parseColor(v, def.outlineColor); notifyChanged(node, 'OutlineColor'); });
    defineAlias(proxy, ['FillTransparency', 'fillTransparency'], () => def.fillTransparency, (v) => { def.fillTransparency = clampNumber(v, 0, 1, def.fillTransparency); notifyChanged(node, 'FillTransparency'); });
    defineAlias(proxy, ['OutlineTransparency', 'outlineTransparency'], () => def.outlineTransparency, (v) => { def.outlineTransparency = clampNumber(v, 0, 1, def.outlineTransparency); notifyChanged(node, 'OutlineTransparency'); });
    defineAlias(proxy, ['DepthMode', 'depthMode'], () => def.depthMode, (v) => { def.depthMode = String(v ?? '').toLowerCase() === 'occluded' ? 'Occluded' : 'AlwaysOnTop'; notifyChanged(node, 'DepthMode'); });
    attachAdornee(proxy, node, deps, helpers, (id) => { def.adorneeId = id; });
  }
}
