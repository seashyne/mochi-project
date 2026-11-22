// 3D SurfaceGui renderer: mounts a plane on a Part's NormalId face and paints
// either a GuiTreeStore subtree or fallback label onto a CanvasTexture.

import * as THREE from 'three';
import type { GuiTreeStore } from '../gui/guiStore';
import type { GuiNode } from '../gui/guiTypes';
import type { SurfaceFace, SurfaceGuiDef } from '../studio/advancedTypes';

const FACE_OFFSET = 0.006;

export interface FaceTransform {
  position: [number, number, number];
  rotation: [number, number, number];
  planeSize: [number, number];
}

/**
 * Computes local position, Euler rotation, and plane dimensions (in unit-box space)
 * so the SurfaceGui sits flush on the requested face of a Part mesh.
 */
export function getFaceTransform(face: SurfaceFace): FaceTransform {
  switch (face) {
    case 'Back':
      return { position: [0, 0, -0.5 - FACE_OFFSET], rotation: [0, Math.PI, 0], planeSize: [1, 1] };
    case 'Right':
      return { position: [0.5 + FACE_OFFSET, 0, 0], rotation: [0, Math.PI / 2, 0], planeSize: [1, 1] };
    case 'Left':
      return { position: [-0.5 - FACE_OFFSET, 0, 0], rotation: [0, -Math.PI / 2, 0], planeSize: [1, 1] };
    case 'Top':
      return { position: [0, 0.5 + FACE_OFFSET, 0], rotation: [-Math.PI / 2, 0, 0], planeSize: [1, 1] };
    case 'Bottom':
      return { position: [0, -0.5 - FACE_OFFSET, 0], rotation: [Math.PI / 2, 0, 0], planeSize: [1, 1] };
    case 'Front':
    default:
      return { position: [0, 0, 0.5 + FACE_OFFSET], rotation: [0, 0, 0], planeSize: [1, 1] };
  }
}

function drawGuiSubtree(
  ctx: CanvasRenderingContext2D,
  store: GuiTreeStore,
  nodeId: string,
  parentX: number,
  parentY: number,
  parentW: number,
  parentH: number
): void {
  const children = store.arrangedChildrenOf(nodeId);
  for (const child of children) {
    drawGuiNode(ctx, store, child, parentX, parentY, parentW, parentH);
  }
}

function drawGuiNode(
  ctx: CanvasRenderingContext2D,
  store: GuiTreeStore,
  node: GuiNode,
  px: number,
  py: number,
  pw: number,
  ph: number
): void {
  if (!node.visible) return;
  const w = node.size.xScale * pw + node.size.xOffset;
  const h = node.size.yScale * ph + node.size.yOffset;
  const x = px + node.position.xScale * pw + node.position.xOffset - node.anchor.x * w;
  const y = py + node.position.yScale * ph + node.position.yOffset - node.anchor.y * h;

  const alpha = Math.max(0, Math.min(1, 1 - node.backgroundTransparency));
  if (alpha > 0.01) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = node.background;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  if (node.text && (node.className === 'TextLabel' || node.className === 'TextButton' || node.className === 'TextBox')) {
    ctx.save();
    ctx.fillStyle = node.textColor;
    const fontSize = node.textScaled ? Math.max(10, Math.floor(h * 0.6)) : node.textSize;
    ctx.font = `600 ${fontSize}px sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = node.xAlign === 'Left' ? 'left' : node.xAlign === 'Right' ? 'right' : 'center';
    const tx = node.xAlign === 'Left' ? x + 6 : node.xAlign === 'Right' ? x + w - 6 : x + w / 2;
    const ty = node.yAlign === 'Top' ? y + fontSize / 2 + 4 : node.yAlign === 'Bottom' ? y + h - fontSize / 2 - 4 : y + h / 2;
    ctx.fillText(node.text, tx, ty, Math.max(1, w - 12));
    ctx.restore();
  }

  drawGuiSubtree(ctx, store, node.id, x, y, w, h);
}

export class SurfaceGuiController {
  private host: THREE.Object3D | null = null;
  private mesh: THREE.Mesh | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private texture: THREE.CanvasTexture | null = null;
  private material: THREE.MeshBasicMaterial | null = null;
  private lastGuiVersion = -1;
  private lastKey = '';

  public sync(
    host: THREE.Object3D | null,
    def: SurfaceGuiDef,
    guiStore?: GuiTreeStore,
    guiRootId?: string
  ): void {
    if (!host || !def.enabled) {
      if (this.mesh) this.mesh.visible = false;
      return;
    }

    const [cw, ch] = def.canvasSize;
    const guiVersion = guiStore?.version ?? 0;
    const key = `${def.face}:${cw}x${ch}:${def.text ?? ''}:${def.backgroundColor ?? ''}:${def.textColor ?? ''}:${guiRootId ?? ''}`;

    if (this.host !== host) {
      this.clear();
      this.host = host;
      this.buildPlane(host, def);
    }

    if (this.mesh) {
      this.mesh.visible = true;
      const transform = getFaceTransform(def.face);
      this.mesh.position.set(...transform.position);
      this.mesh.rotation.set(...transform.rotation);
    }

    if (key !== this.lastKey || guiVersion !== this.lastGuiVersion) {
      this.lastKey = key;
      this.lastGuiVersion = guiVersion;
      this.paint(def, guiStore, guiRootId);
    }
  }

  public getMesh(): THREE.Mesh | null {
    return this.mesh;
  }

  public getTexture(): THREE.CanvasTexture | null {
    return this.texture;
  }

  private buildPlane(host: THREE.Object3D, def: SurfaceGuiDef): void {
    const transform = getFaceTransform(def.face);
    const geometry = new THREE.PlaneGeometry(transform.planeSize[0], transform.planeSize[1]);
    if (typeof document !== 'undefined') {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(16, Math.round(def.canvasSize[0]));
      canvas.height = Math.max(16, Math.round(def.canvasSize[1]));
      this.canvas = canvas;
      this.texture = new THREE.CanvasTexture(canvas);
      this.texture.colorSpace = THREE.SRGBColorSpace;
    }
    this.material = new THREE.MeshBasicMaterial({
      map: this.texture,
      color: this.texture ? 0xffffff : new THREE.Color(def.backgroundColor ?? '#1e293b'),
      transparent: true,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -1
    });
    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.name = '__mochi_surface_gui';
    this.mesh.position.set(...transform.position);
    this.mesh.rotation.set(...transform.rotation);
    this.mesh.raycast = () => undefined;
    host.add(this.mesh);
  }

  private paint(def: SurfaceGuiDef, guiStore?: GuiTreeStore, guiRootId?: string): void {
    if (!this.canvas || !this.texture) return;
    const width = Math.max(16, Math.round(def.canvasSize[0]));
    const height = Math.max(16, Math.round(def.canvasSize[1]));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    const ctx = this.canvas.getContext?.('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);

    if (def.backgroundColor) {
      ctx.fillStyle = def.backgroundColor;
      ctx.fillRect(0, 0, width, height);
    }

    const hasChildren = Boolean(guiStore && guiRootId && guiStore.childrenOf(guiRootId).length > 0);
    if (hasChildren && guiStore && guiRootId) {
      drawGuiSubtree(ctx, guiStore, guiRootId, 0, 0, width, height);
    } else if (def.text) {
      ctx.fillStyle = def.textColor ?? '#ffffff';
      ctx.font = `700 ${Math.max(18, Math.floor(height * 0.14))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.text, width / 2, height / 2, Math.max(1, width - 24));
    }
    this.texture.needsUpdate = true;
  }

  public clear(): void {
    if (this.host && this.mesh) this.host.remove(this.mesh);
    this.mesh?.geometry.dispose();
    this.material?.dispose();
    this.texture?.dispose();
    this.mesh = null;
    this.material = null;
    this.texture = null;
    this.canvas = null;
    this.host = null;
    this.lastKey = '';
    this.lastGuiVersion = -1;
  }

  public dispose(): void {
    this.clear();
  }
}
