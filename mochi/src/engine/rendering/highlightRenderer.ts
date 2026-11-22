// 3D Highlight VFX controller for Parts and Models.
// Builds a translucent fill overlay and an inverted-hull outline around every
// mesh inside the target Object3D, honouring DepthMode (AlwaysOnTop vs Occluded).

import * as THREE from 'three';
import type { HighlightDef } from '../studio/advancedTypes';

const HIGHLIGHT_TAG = '__mochi_highlight_overlay';

interface OverlayPair {
  source: THREE.Mesh;
  fill: THREE.Mesh;
  outline: THREE.Mesh;
}

export class HighlightController {
  private targets: THREE.Object3D[] = [];
  private pairs: OverlayPair[] = [];
  private fillMat: THREE.MeshBasicMaterial | null = null;
  private outlineMat: THREE.MeshBasicMaterial | null = null;
  private lastDef: HighlightDef | null = null;

  public sync(target: THREE.Object3D | THREE.Object3D[] | null, def: HighlightDef): void {
    const nextTargets = !target ? [] : Array.isArray(target) ? target.filter(Boolean) : [target];
    if (nextTargets.length === 0 || !def.enabled) {
      this.clear();
      this.lastDef = { ...def };
      return;
    }

    const sameTargets =
      nextTargets.length === this.targets.length &&
      nextTargets.every((item, index) => item === this.targets[index]);

    if (!sameTargets) {
      this.clear();
      this.targets = nextTargets;
      this.buildOverlays(nextTargets, def);
    } else {
      this.updateMaterials(def);
    }
    this.lastDef = { ...def };
  }

  public getOverlayCount(): number {
    return this.pairs.length;
  }

  public getActiveTarget(): THREE.Object3D | null {
    return this.targets[0] ?? null;
  }

  public getLastDef(): HighlightDef | null {
    return this.lastDef ? { ...this.lastDef } : null;
  }

  private buildOverlays(targets: THREE.Object3D[], def: HighlightDef): void {
    const depthTest = def.depthMode === 'Occluded';
    const fillOpacity = Math.max(0, Math.min(1, 1 - def.fillTransparency));
    const outlineOpacity = Math.max(0, Math.min(1, 1 - def.outlineTransparency));

    this.fillMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(def.fillColor),
      transparent: true,
      opacity: fillOpacity,
      depthTest,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });

    this.outlineMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(def.outlineColor),
      transparent: outlineOpacity < 1,
      opacity: outlineOpacity,
      side: THREE.BackSide,
      depthTest,
      depthWrite: false
    });

    const seen = new Set<THREE.Mesh>();
    const meshes: THREE.Mesh[] = [];
    for (const root of targets) {
      root.traverse((child) => {
        if ((child as THREE.Mesh).isMesh && !child.userData?.[HIGHLIGHT_TAG]) {
          const mesh = child as THREE.Mesh;
          if (!seen.has(mesh)) {
            seen.add(mesh);
            meshes.push(mesh);
          }
        }
      });
    }

    const renderOrder = def.depthMode === 'AlwaysOnTop' ? 998 : 2;
    for (const source of meshes) {
      const fill = new THREE.Mesh(source.geometry, this.fillMat);
      fill.userData = { [HIGHLIGHT_TAG]: 'fill' };
      fill.renderOrder = renderOrder + 1;
      fill.raycast = () => undefined;
      fill.visible = fillOpacity > 0.001;

      const outline = new THREE.Mesh(source.geometry, this.outlineMat);
      outline.userData = { [HIGHLIGHT_TAG]: 'outline' };
      outline.scale.setScalar(1.045);
      outline.renderOrder = renderOrder;
      outline.raycast = () => undefined;
      outline.visible = outlineOpacity > 0.001;

      source.add(outline);
      source.add(fill);
      this.pairs.push({ source, fill, outline });
    }
  }

  private updateMaterials(def: HighlightDef): void {
    const depthTest = def.depthMode === 'Occluded';
    const fillOpacity = Math.max(0, Math.min(1, 1 - def.fillTransparency));
    const outlineOpacity = Math.max(0, Math.min(1, 1 - def.outlineTransparency));
    const renderOrder = def.depthMode === 'AlwaysOnTop' ? 998 : 2;

    if (this.fillMat) {
      this.fillMat.color.set(def.fillColor);
      this.fillMat.opacity = fillOpacity;
      this.fillMat.depthTest = depthTest;
      this.fillMat.needsUpdate = true;
    }
    if (this.outlineMat) {
      this.outlineMat.color.set(def.outlineColor);
      this.outlineMat.opacity = outlineOpacity;
      this.outlineMat.transparent = outlineOpacity < 1;
      this.outlineMat.depthTest = depthTest;
      this.outlineMat.needsUpdate = true;
    }
    for (const pair of this.pairs) {
      pair.outline.renderOrder = renderOrder;
      pair.fill.renderOrder = renderOrder + 1;
      pair.fill.visible = fillOpacity > 0.001;
      pair.outline.visible = outlineOpacity > 0.001;
    }
  }

  public clear(): void {
    for (const pair of this.pairs) {
      pair.source.remove(pair.fill);
      pair.source.remove(pair.outline);
    }
    this.pairs = [];
    this.fillMat?.dispose();
    this.outlineMat?.dispose();
    this.fillMat = null;
    this.outlineMat = null;
    this.targets = [];
  }

  public dispose(): void {
    this.clear();
  }
}
