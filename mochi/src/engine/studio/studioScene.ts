// Three.js interactive 3D scene engine for Studio World Builder
// Supports object placement, raycast selection, batch selection, orbit viewing,
// single-side 6-face resizing, grid toggling, and post-processing parity.

import * as THREE from 'three';
import { StudioObject, StudioSceneSnapshot, StudioVec3 } from './types';
import { TransformGizmoController, GizmoMode, GizmoSpace, GizmoTransformEvent, GizmoSnapConfig } from './transformGizmo';
import { SelectionOverlay } from './selectionOverlay';
import { StudioCameraRig } from './studioViewportInput';
import { captureRendererThumbnail } from './studioInteraction';
import { bindRegionHandles, regionHandles, regionBusy } from './terrainHandles';
import { previewRegion, animateTerrainWater, updateTerrainBrushCursor } from './terrainSelection';
import type { TransformUpdate } from './multiTransform';
import { GizmoTransformBroker } from './gizmoBroker';
import type { TerrainBrush, TerrainData } from './advancedTypes';
import { frameObjects, frameSelectionOrWorkspace } from './sceneFraming';
import { StudioSceneFxManager, applyViewportPreferences, type StudioViewportPrefsInput } from './studioSceneFx';
import { raycastMapSurface, updateMapPlacementGhost, type MapPlacementConfig } from './mapPlacement';
import { FaceResizeHandlesController } from './faceResizeHandles';
import { updateSceneEnvironment } from '../environment/SceneEnvironment';
import type { PostProcessingConfig, PostProcessingPipeline } from '../rendering/PostProcessingPipeline';
import { bindStudioScenePointer, createStudioViewportCore } from './studioSceneBootstrap';
import { syncSceneFaceHandles } from './studioSceneSync';
import { addSceneObjectEntry, updateSceneObjectEntry } from './studioSceneObjects';

export type SelectionCallback = (selectedId: string | null) => void;
export type SelectionSetCallback = (selectedIds: string[]) => void;
export type TransformCallback = (id: string, transform: GizmoTransformEvent) => void;
export type TerrainEditCallback = (id: string, terrain: TerrainData) => void;
export type TransformSetCallback = (updates: TransformUpdate[]) => void;
export type MapPlaceCallback = (pos: StudioVec3, yawRad: number, kitId: string) => void;
export type ViewportContextMenuCallback = (hitObjectId: string | null, clientX: number, clientY: number) => void;

export class StudioScene {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private pipeline: PostProcessingPipeline | null = null;
  private animId: number | null = null;

  private objectEntries: Map<string, { data: StudioObject; mesh: THREE.Object3D }> = new Map();
  private overlay: SelectionOverlay = new SelectionOverlay();
  private selectedIds: string[] = [];
  private onSelectionChange: SelectionCallback | null = null;
  private onSelectionSetChange: SelectionSetCallback | null = null;
  private onTransformChange: TransformCallback | null = null;
  private onTransformSetChange: TransformSetCallback | null = null;
  private onContextMenu: ViewportContextMenuCallback | null = null;
  private gizmo: TransformGizmoController = new TransformGizmoController();
  private isGizmoDragging = false;
  private gizmoMovedIds: Set<string> = new Set();
  private broker: GizmoTransformBroker | null = null;
  private cameraRig: StudioCameraRig | null = null;
  private detachPointer: (() => void) | null = null;
  private brush: TerrainBrush | null = null;
  private onTerrainEdit: TerrainEditCallback | null = null;
  private mapPlacement: MapPlacementConfig | null = null;
  private onMapPlace: MapPlaceCallback | null = null;
  private flyMode = false;
  private rmbNavigating = false;
  private collisionsEnabled = true;
  private onDirectDragEnd: ((id: string) => void) | null = null;
  private faceHandles: FaceResizeHandlesController = new FaceResizeHandlesController();
  private lastFrameTime = 0;
  private hasFramedScene = false;
  private fx: StudioSceneFxManager = new StudioSceneFxManager();

  public init(canvas: HTMLCanvasElement, onSelect?: SelectionCallback, onTransform?: TransformCallback): void {
    this.onSelectionChange = onSelect || null;
    this.onTransformChange = onTransform || null;
    const core = createStudioViewportCore(canvas);
    this.renderer = core.renderer;
    this.scene = core.scene;
    this.camera = core.camera;
    this.cameraRig = core.cameraRig;
    this.pipeline = core.pipeline;

    this.overlay.mount(this.scene);
    this.faceHandles.mount(this.scene);

    this.gizmo.init(this.camera, canvas, this.scene);
    bindRegionHandles(this.scene,this.camera,canvas);
    this.broker = new GizmoTransformBroker({
      getSelectedIds: () => this.selectedIds,
      getObject: (id) => this.objectEntries.get(id)?.data,
      getAllObjects: () => [...this.objectEntries.values()].map((e) => e.data),
      getMode: () => this.gizmo.getMode(),
      apply: (id, transform) => this.updateObject(id, transform)
    });
    this.broker.setCallbacks(
      (id, transform) => this.onTransformChange?.(id, transform),
      (updates) => this.onTransformSetChange?.(updates)
    );
    this.gizmo.onChange((transform) => {
      const changedIds = this.broker?.change(transform) ?? [];
      if (this.gizmo.getMode() === 'translate') {
        for (const id of changedIds) this.gizmoMovedIds.add(id);
      }
    });
    this.gizmo.onDragging((dragging) => {
      this.isGizmoDragging = dragging;
      if (dragging) this.gizmoMovedIds.clear();
      this.broker?.setDragging(dragging);
      if (!dragging && this.gizmo.getMode() === 'translate' && this.gizmoMovedIds.size > 0) {
        const moved = [...this.gizmoMovedIds];
        this.gizmoMovedIds.clear();
        for (const id of moved) this.onDirectDragEnd?.(id);
      }
    });
    this.attachViewportHandlers(canvas);
    this.startLoop();
  }

  public setTerrainBrush(brush: TerrainBrush | null): void {
    const changed = Boolean(this.brush) !== Boolean(brush);
    this.brush = brush;
    if (changed) this.selectObjects(this.selectedIds, true);
    previewRegion(this.scene, this.objectEntries.get(brush?.targetId ?? ''), brush);
    if (!brush || brush.mode) updateTerrainBrushCursor(this.scene, null, null);
  }
  public setMapPlacement(config: MapPlacementConfig | null): void {
    this.mapPlacement = config;
    if (!config) updateMapPlacementGhost(this.scene, null, null);
  }
  public setMapPlaceCallback(cb: MapPlaceCallback | null): void { this.onMapPlace = cb; }
  public focusWorldPoint(x: number, y: number, z: number): void { this.cameraRig?.focus({ x, y, z }, 26); }
  public pickWorldPoint(x: number, y: number, snap = 0): StudioVec3 | null { return this.renderer ? raycastMapSurface(this.camera, this.objectEntries, this.renderer.domElement, x, y, snap) : null; }
  public setTerrainEditCallback(cb: TerrainEditCallback | null): void { this.onTerrainEdit = cb; }
  public setTransformSetCallback(cb: TransformSetCallback | null): void { this.onTransformSetChange = cb; }
  public setContextMenuCallback(cb: ViewportContextMenuCallback | null): void { this.onContextMenu = cb; }
  public setPostProcessingConfig(patch: Partial<PostProcessingConfig>): void { this.pipeline?.setConfig(patch); }
  public getCameraRig(): StudioCameraRig | null { return this.cameraRig; }
  public applyPreferences(prefs: StudioViewportPrefsInput): void { applyViewportPreferences(this.scene, this.camera, this.renderer, this.cameraRig, prefs); }
  public setGridVisible(visible: boolean): void { applyViewportPreferences(this.scene, null, null, null, { showGrid: visible }); }
  public isGridVisible(): boolean { return Boolean(this.scene?.getObjectByName('StudioGroundGrid')?.visible); }
  public get gridVisible(): boolean { return this.isGridVisible(); }
  public setFlyMode(enabled: boolean): void { this.flyMode = enabled; if (!enabled) this.cameraRig?.clearKeys(); }
  public isCameraNavigating(): boolean { return this.flyMode || this.rmbNavigating; }
  public setSnapConfig(patch: Partial<GizmoSnapConfig>): void { this.gizmo.setSnapConfig(patch); }
  public getSnapConfig(): GizmoSnapConfig { return this.gizmo.getSnapConfig(); }
  public focusSelection(): void {
    if (this.cameraRig) frameSelectionOrWorkspace(this.cameraRig, this.objectEntries, this.selectedIds);
  }
  public setSelectionSetCallback(cb?: SelectionSetCallback): void { this.onSelectionSetChange = cb || null; }
  public addObject(obj: StudioObject): void { this.addObjectInternal(obj, true); }

  public replaceAll(objects: StudioObject[]): void {
    this.clearAll(true);
    objects.forEach((obj) => this.addObjectInternal(obj, false));
    const meshes = [...this.objectEntries.values()].map((entry) => entry.mesh);
    if (this.brush?.mode) previewRegion(this.scene, this.objectEntries.get(this.brush.targetId ?? ''), this.brush);
    if (!this.hasFramedScene && this.cameraRig) this.hasFramedScene = frameObjects(this.cameraRig, meshes);
  }

  private addObjectInternal(obj: StudioObject, select: boolean): void {
    if (!this.scene) return;
    addSceneObjectEntry(this.scene, this.objectEntries, this.fx, obj);
    if (select) this.selectObject(obj.id);
  }

  public updateObject(id: string, updates: Partial<StudioObject>): void {
    if (!this.scene) return;
    updateSceneObjectEntry(this.scene, this.objectEntries, this.fx, this.gizmo, this.overlay, this.brush ? [] : this.selectedIds, id, updates);
    if (this.brush?.mode && id === this.brush.targetId) previewRegion(this.scene, this.objectEntries.get(id), this.brush);
  }

  public removeObject(id: string): void {
    const entry = this.objectEntries.get(id);
    if (!entry || !this.scene) return;
    this.fx.removeObject(id);
    this.scene.remove(entry.mesh);
    this.objectEntries.delete(id);
    if (this.selectedIds.includes(id)) this.selectObjects(this.selectedIds.filter((curr) => curr !== id));
  }

  public selectObject(id: string | null): void { this.selectObjects(id ? [id] : []); }

  public selectObjects(ids: string[], silent = false): void {
    if (!this.scene) return;
    const unique = Array.from(new Set(ids)).filter((id) => this.objectEntries.has(id));
    const changed = unique.length !== this.selectedIds.length || unique.some((id, index) => this.selectedIds[index] !== id);
    this.selectedIds = unique;

    const targets = unique.map((id) => this.objectEntries.get(id)?.mesh).filter((mesh): mesh is THREE.Object3D => Boolean(mesh));
    this.overlay.show(this.brush ? [] : targets);

    const primary = unique[0] ? this.objectEntries.get(unique[0])?.mesh : null;
    if (primary && !this.brush) this.gizmo.attach(primary);
    else this.gizmo.detach();
    this.syncFaceHandles();

    if (changed && !silent && this.onSelectionChange) this.onSelectionChange(unique[0] ?? null);
    if (changed && !silent && this.onSelectionSetChange) this.onSelectionSetChange([...unique]);
  }

  public toggleSelection(id: string): void {
    this.selectObjects(this.selectedIds.includes(id) ? this.selectedIds.filter((curr) => curr !== id) : [...this.selectedIds, id]);
  }
  public clearSelection(): void { this.selectObjects([]); }
  public getSelectedId(): string | null { return this.selectedIds[0] ?? null; }
  public getSelectedIds(): string[] { return [...this.selectedIds]; }
  public getRenderer(): THREE.WebGLRenderer | null { return this.renderer; }
  public getScene(): THREE.Scene | null { return this.scene; }
  public captureThumbnail(maxWidth = 320, maxHeight = 180): string | null { return captureRendererThumbnail(this.renderer, this.scene, this.camera, maxWidth, maxHeight); }
  public setGizmoMode(mode: GizmoMode): void { this.gizmo.setMode(mode); this.syncFaceHandles(); }
  public getGizmoMode(): GizmoMode { return this.gizmo.getMode(); }
  public setGizmoSpace(space: GizmoSpace): void { this.gizmo.setSpace(space); }
  public getGizmoSpace(): GizmoSpace { return this.gizmo.getSpace(); }
  public setCollisionsEnabled(enabled: boolean): void { this.collisionsEnabled = enabled; }
  public isCollisionsEnabled(): boolean { return this.collisionsEnabled; }
  public setDirectDragEndCallback(cb: ((id: string) => void) | null): void { this.onDirectDragEnd = cb; }
  public setGizmoSnapping(enabled: boolean): void { this.gizmo.setSnapping(enabled); }
  public isGizmoSnapping(): boolean { return this.gizmo.isSnapping(); }

  private syncFaceHandles(): void {
    syncSceneFaceHandles(this.objectEntries, this.brush ? [] : this.selectedIds, this.gizmo, this.faceHandles, this.camera);
  }

  public exportSnapshot(title: string): StudioSceneSnapshot {
    return { version: '1.0.0', title, objects: Array.from(this.objectEntries.values()).map((e) => e.data), createdAt: new Date().toISOString() };
  }
  public importSnapshot(snapshot: StudioSceneSnapshot): void { this.replaceAll(snapshot.objects); }

  public clearAll(silent = false): void {
    this.selectObjects([], silent);
    this.fx.clear();
    this.objectEntries.forEach((e) => this.scene?.remove(e.mesh));
    this.objectEntries.clear();
  }

  public resize(width: number, height: number): void {
    if (!this.camera || !this.renderer) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.pipeline?.setSize(width, height);
  }

  public destroy(): void {
    if (this.animId !== null && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(this.animId);
    this.detachPointer?.(); this.detachPointer = null;
    this.gizmoMovedIds.clear();
    regionHandles(this.scene)?.dispose(); this.faceHandles.dispose(this.scene); this.gizmo.dispose(this.scene);
    previewRegion(this.scene);
    this.clearAll(true); this.overlay.dispose();
    this.pipeline?.dispose(); this.pipeline = null;
    this.renderer?.dispose(); this.scene?.clear();
    this.hasFramedScene = false;
  }

  private attachViewportHandlers(canvas: HTMLCanvasElement): void {
    this.detachPointer = bindStudioScenePointer({
      canvas, getScene: () => this.scene, getCamera: () => this.camera, getEntries: () => this.objectEntries, getSelectedIds: () => this.selectedIds,
      getBrush: () => this.brush, getMapPlacement: () => this.mapPlacement,
      onMapPlace: (pos, yawRad, kitId) => this.onMapPlace?.(pos, yawRad, kitId),
      getGizmoMode: () => this.gizmo.getMode(),
      getSnapStep: () => (this.gizmo.isSnapping() ? this.gizmo.getSnapConfig().translation : null),
      getScaleSnapStep: () => (this.gizmo.isSnapping() ? this.gizmo.getSnapConfig().scale : null),
      isCollisionsEnabled: () => this.collisionsEnabled,
      getFaceHandles: () => this.faceHandles,
      onFaceResize: (id, tr) => { this.updateObject(id, tr); this.onTransformChange?.(id, tr); },
      onFaceResizeSet: (updates) => { updates.forEach((u) => this.updateObject(u.id, u.transform)); this.onTransformSetChange?.(updates); },
      onDirectDrag: (id, position) => {
        const entry = this.objectEntries.get(id);
        if (!entry) return;
        const tr = { position, rotation: { ...entry.data.rotation }, scale: { ...entry.data.scale } };
        this.updateObject(id, tr); this.onTransformChange?.(id, tr);
      },
      onDirectDragEnd: (id) => this.onDirectDragEnd?.(id),
      onContextMenu: (hitId, x, y) => this.onContextMenu?.(hitId, x, y),
      isGizmoBusy: () => regionBusy(this.scene) || this.gizmo.isHovered() || this.gizmo.isDragging() || this.isGizmoDragging,
      onDragEnd: () => { this.isGizmoDragging = false; },
      getCameraRig: () => this.cameraRig, isFlyMode: () => this.flyMode,
      onNavigationStateChange: (active) => { this.rmbNavigating = active; },
      onSelectSingle: (id) => this.selectObjects([id]), onToggleSelect: (id) => this.toggleSelection(id),
      onClearSelect: () => this.clearSelection(),
      onTerrainUpdate: (id, terrain) => { if (this.onTerrainEdit) this.onTerrainEdit(id, terrain); else this.updateObject(id, { terrain }); }
    });
  }

  private startLoop(): void {
    const tick = (now?: number) => {
      if (typeof requestAnimationFrame !== 'undefined') this.animId = requestAnimationFrame(tick);
      const dt = this.lastFrameTime && now ? (now - this.lastFrameTime) / 1000 : 0;
      this.lastFrameTime = now ?? 0;
      this.cameraRig?.advance(dt);
      if (this.scene && now) {
        animateTerrainWater(this.scene, now * 0.001);
        this.fx.update(dt, this.scene, this.camera);
        updateSceneEnvironment(this.scene, dt, this.camera?.position, this.cameraRig?.target);
      }
      this.overlay.update();
      this.syncFaceHandles();
      if (this.pipeline && this.scene && this.camera) this.pipeline.render();
      else if (this.renderer && this.scene && this.camera) this.renderer.render(this.scene, this.camera);
    };
    tick();
  }
}
