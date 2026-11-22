// Per-frame runtime coordinator for M23 3D World UI & VFX nodes:
// ProximityPrompt, BillboardGui, SurfaceGui, and Highlight.

import * as THREE from 'three';
import { defaultGuiStore, type GuiTreeStore } from '../gui/guiStore';
import {
  defaultWorldUiStore,
  type ProjectedBillboardGui,
  type ProjectedProximityPrompt,
  type ProjectedWorldUiItem,
  type WorldUiStore
} from '../gui/worldUiStore';
import type { PhysicsWorld } from '../physics';
import { HighlightController } from '../rendering/highlightRenderer';
import { SurfaceGuiController } from '../rendering/surfaceGuiRenderer';
import {
  normalizeBillboardGui,
  normalizeHighlight,
  normalizeProximityPrompt,
  normalizeSurfaceGui
} from '../studio/advancedTypes';
import type { LiveNode } from './liveNode';
import type { RuntimeWorld } from './objectRegistry';
import type { RuntimeVec3 } from './types';
import {
  advancePromptHold,
  buildProjectedSignature,
  checkPromptLineOfSight,
  collectHighlightTargets,
  projectToViewport,
  resolveAnchorPosition
} from './worldUiHelpers';
import {
  emitPromptHidden,
  emitPromptShown,
  emitPromptTriggered,
  ensureWorldGuiRoot,
  getWorldUiState,
  keyCodeToLabel
} from './worldUiState';

export interface WorldUiUpdateInput {
  dt: number;
  camera: THREE.Camera | null;
  viewportWidth: number;
  viewportHeight: number;
  playerPosition: RuntimeVec3;
  playerApi?: Record<string, unknown>;
  playerBodyId?: string;
}

export class WorldUiRuntime {
  private readonly surfaceControllers = new Map<string, SurfaceGuiController>();
  private readonly highlightControllers = new Map<string, HighlightController>();
  private readonly promptDisposers = new Map<string, () => void>();
  private readonly ownedGuiRoots = new Map<string, string>();
  private readonly camPos = new THREE.Vector3();
  private latestPlayerApi: Record<string, unknown> = {};
  private lastSignature = '__init__';

  constructor(
    private readonly world: RuntimeWorld,
    private readonly physics: PhysicsWorld,
    private readonly guiStore: GuiTreeStore = defaultGuiStore,
    private readonly worldUiStore: WorldUiStore = defaultWorldUiStore
  ) {}

  public update(input: WorldUiUpdateInput): void {
    const { dt, camera, viewportWidth, viewportHeight, playerPosition, playerBodyId } = input;
    this.latestPlayerApi = input.playerApi ?? {};
    const activeSurfaceIds = new Set<string>();
    const activeHighlightIds = new Set<string>();
    const activePromptIds = new Set<string>();
    const activeGuiNodeIds = new Set<string>();
    const projectedItems: ProjectedWorldUiItem[] = [];

    if (camera) {
      camera.updateMatrixWorld();
      camera.getWorldPosition(this.camPos);
    }

    for (const node of this.world.getAll()) {
      if (node.destroyed) continue;
      if (node.type === 'proximity_prompt') {
        activePromptIds.add(node.id);
        const item = this.tickPrompt(node, dt, camera, viewportWidth, viewportHeight, playerPosition, playerBodyId);
        if (item) projectedItems.push(item);
      } else if (node.type === 'billboard_gui') {
        activeGuiNodeIds.add(node.id);
        const item = this.tickBillboard(node, camera, viewportWidth, viewportHeight);
        if (item) projectedItems.push(item);
      } else if (node.type === 'surface_gui') {
        activeSurfaceIds.add(node.id);
        activeGuiNodeIds.add(node.id);
        this.tickSurfaceGui(node);
      } else if (node.type === 'highlight') {
        activeHighlightIds.add(node.id);
        this.tickHighlight(node);
      }
    }

    this.pruneInactive(activeSurfaceIds, activeHighlightIds, activePromptIds, activeGuiNodeIds);
    const signature = buildProjectedSignature(projectedItems);
    if (signature !== this.lastSignature) {
      this.lastSignature = signature;
      this.worldUiStore.setItems(projectedItems);
    }
  }

  public getSurfaceController(nodeId: string): SurfaceGuiController | undefined {
    return this.surfaceControllers.get(nodeId);
  }

  public getHighlightController(nodeId: string): HighlightController | undefined {
    return this.highlightControllers.get(nodeId);
  }

  public dispose(): void {
    for (const ctrl of this.surfaceControllers.values()) ctrl.dispose();
    for (const ctrl of this.highlightControllers.values()) ctrl.dispose();
    for (const dispose of this.promptDisposers.values()) dispose();
    for (const rootId of this.ownedGuiRoots.values()) this.guiStore.destroy(rootId);
    this.surfaceControllers.clear();
    this.highlightControllers.clear();
    this.promptDisposers.clear();
    this.ownedGuiRoots.clear();
    this.lastSignature = '__init__';
    this.worldUiStore.reset();
  }

  private resolveHost(node: LiveNode): LiveNode {
    const state = getWorldUiState(node);
    const adorneeId = state.adorneeNodeId ?? node.def.highlight?.adorneeId;
    if (adorneeId) {
      const adornee = this.world.get(adorneeId);
      if (adornee && !adornee.destroyed) return adornee;
    }
    return node.parent && !node.parent.destroyed ? node.parent : node;
  }

  private tickPrompt(
    node: LiveNode,
    dt: number,
    camera: THREE.Camera | null,
    viewportWidth: number,
    viewportHeight: number,
    playerPosition: RuntimeVec3,
    playerBodyId?: string
  ): ProjectedProximityPrompt | null {
    const def = (node.def.proximityPrompt ??= normalizeProximityPrompt(node.def.proximityPrompt));
    const state = getWorldUiState(node);
    const host = this.resolveHost(node);
    const anchor = resolveAnchorPosition(this.world, host);
    const distance = Math.hypot(
      anchor.x - playerPosition.x,
      anchor.y - playerPosition.y,
      anchor.z - playerPosition.z
    );
    const screen = camera && viewportWidth > 0 && viewportHeight > 0
      ? projectToViewport(anchor, camera, viewportWidth, viewportHeight)
      : null;
    const losOk = !def.requiresLineOfSight || checkPromptLineOfSight(this.physics, playerPosition, anchor, host, playerBodyId);
    const visible = def.enabled && distance <= def.maxDistance && losOk && screen !== null;

    if (visible && !state.wasVisible) {
      state.wasVisible = true;
      emitPromptShown(node);
    } else if (!visible && state.wasVisible) {
      state.wasVisible = false;
      state.holding = false;
      state.holdElapsed = 0;
      emitPromptHidden(node);
    }

    if (!this.promptDisposers.has(node.id)) {
      this.promptDisposers.set(node.id, this.worldUiStore.registerPromptActions(node.id, {
        trigger: () => { if (state.wasVisible && def.enabled) emitPromptTriggered(node, this.latestPlayerApi); },
        beginHold: () => {
          if (!state.wasVisible || !def.enabled) return;
          if (def.holdDuration <= 0) emitPromptTriggered(node, this.latestPlayerApi);
          else { state.holding = true; state.holdElapsed = 0; }
        },
        endHold: () => { state.holding = false; state.holdElapsed = 0; }
      }));
    }

    if (visible && advancePromptHold(state, def.holdDuration, dt)) {
      emitPromptTriggered(node, this.latestPlayerApi);
    }

    if (!visible || !screen) return null;
    const holdProgress = def.holdDuration > 0 ? Math.min(1, state.holdElapsed / def.holdDuration) : 0;
    return {
      kind: 'proximity_prompt',
      id: node.id,
      objectText: def.objectText,
      actionText: def.actionText,
      keyboardKeyCode: def.keyboardKeyCode,
      keyLabel: keyCodeToLabel(def.keyboardKeyCode),
      screenX: screen.x,
      screenY: screen.y,
      distance,
      maxDistance: def.maxDistance,
      holdDuration: def.holdDuration,
      holdProgress,
      visible: true
    };
  }

  private tickBillboard(
    node: LiveNode,
    camera: THREE.Camera | null,
    viewportWidth: number,
    viewportHeight: number
  ): ProjectedBillboardGui | null {
    const def = (node.def.billboardGui ??= normalizeBillboardGui(node.def.billboardGui));
    const guiRootId = ensureWorldGuiRoot(node, this.guiStore);
    this.ownedGuiRoots.set(node.id, guiRootId);
    if (!def.enabled || !camera || viewportWidth <= 0 || viewportHeight <= 0) return null;

    const host = this.resolveHost(node);
    const anchor = resolveAnchorPosition(this.world, host);
    anchor.x += def.studsOffset[0];
    anchor.y += def.studsOffset[1];
    anchor.z += def.studsOffset[2];
    const distance = anchor.distanceTo(this.camPos);
    if (distance > def.maxDistance) return null;

    const screen = projectToViewport(anchor, camera, viewportWidth, viewportHeight);
    if (!screen) return null;

    const fadeStart = def.maxDistance * 0.85;
    const opacity = distance > fadeStart
      ? Math.max(0, 1 - (distance - fadeStart) / Math.max(0.01, def.maxDistance - fadeStart))
      : 1;
    return {
      kind: 'billboard_gui',
      id: node.id,
      screenX: screen.x,
      screenY: screen.y,
      width: def.size[0],
      height: def.size[1],
      distance,
      opacity,
      alwaysOnTop: def.alwaysOnTop,
      guiRootId,
      fallbackText: def.text,
      visible: true
    };
  }

  private tickSurfaceGui(node: LiveNode): void {
    const def = (node.def.surfaceGui ??= normalizeSurfaceGui(node.def.surfaceGui));
    const guiRootId = ensureWorldGuiRoot(node, this.guiStore);
    this.ownedGuiRoots.set(node.id, guiRootId);
    const host = this.resolveHost(node);
    let ctrl = this.surfaceControllers.get(node.id);
    if (!ctrl) {
      ctrl = new SurfaceGuiController();
      this.surfaceControllers.set(node.id, ctrl);
    }
    ctrl.sync(host === node ? null : host.mesh, def, this.guiStore, guiRootId);
  }

  private tickHighlight(node: LiveNode): void {
    const def = (node.def.highlight ??= normalizeHighlight(node.def.highlight));
    const host = this.resolveHost(node);
    let ctrl = this.highlightControllers.get(node.id);
    if (!ctrl) {
      ctrl = new HighlightController();
      this.highlightControllers.set(node.id, ctrl);
    }
    const targets = host === node ? null : collectHighlightTargets(host);
    ctrl.sync(targets, def);
  }

  private pruneInactive(
    activeSurfaceIds: Set<string>,
    activeHighlightIds: Set<string>,
    activePromptIds: Set<string>,
    activeGuiNodeIds: Set<string>
  ): void {
    for (const [id, ctrl] of this.surfaceControllers) {
      if (!activeSurfaceIds.has(id)) { ctrl.dispose(); this.surfaceControllers.delete(id); }
    }
    for (const [id, ctrl] of this.highlightControllers) {
      if (!activeHighlightIds.has(id)) { ctrl.dispose(); this.highlightControllers.delete(id); }
    }
    for (const [id, dispose] of this.promptDisposers) {
      if (!activePromptIds.has(id)) { dispose(); this.promptDisposers.delete(id); }
    }
    for (const [id, rootId] of this.ownedGuiRoots) {
      if (!activeGuiNodeIds.has(id)) { this.guiStore.destroy(rootId); this.ownedGuiRoots.delete(id); }
    }
  }
}
