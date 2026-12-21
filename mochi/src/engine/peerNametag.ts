// Floating 3D username billboard sprite rendered above remote player avatars.
// Uses a lightweight offscreen canvas texture with crisp high-DPI text and clean GPU disposal.

import * as THREE from 'three';

export interface PeerNametagHandle {
  sprite: THREE.Sprite;
  updateLabel: (label: string) => void;
  dispose: () => void;
}

const CANVAS_W = 384;
const CANVAS_H = 88;

function drawNametagCanvas(canvas: HTMLCanvasElement, rawLabel: string): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const label = (rawLabel || 'Player').trim().slice(0, 22) || 'Player';
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

  ctx.font = '700 32px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const measured = Math.min(CANVAS_W - 44, Math.max(96, Math.ceil(ctx.measureText(label).width) + 38));
  const pillW = measured;
  const pillH = 54;
  const x = (CANVAS_W - pillW) / 2;
  const y = (CANVAS_H - pillH) / 2;
  const r = pillH / 2;

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + pillW - r, y);
  ctx.quadraticCurveTo(x + pillW, y, x + pillW, y + r);
  ctx.lineTo(x + pillW, y + pillH - r);
  ctx.quadraticCurveTo(x + pillW, y + pillH, x + pillW - r, y + pillH);
  ctx.lineTo(x + r, y + pillH);
  ctx.quadraticCurveTo(x, y + pillH, x, y + pillH - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();

  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, CANVAS_W / 2, CANVAS_H / 2 + 1, pillW - 24);
}

export function createPeerNametag(username: string): PeerNametagHandle {
  const material = new THREE.SpriteMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true
  });

  let canvas: HTMLCanvasElement | null = null;
  let texture: THREE.CanvasTexture | null = null;

  const paint = (nextLabel: string) => {
    if (typeof document === 'undefined') return;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = CANVAS_W;
      canvas.height = CANVAS_H;
    }
    drawNametagCanvas(canvas, nextLabel);
    if (!texture) {
      texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      material.map = texture;
      material.needsUpdate = true;
    } else {
      texture.needsUpdate = true;
    }
  };

  paint(username);

  const sprite = new THREE.Sprite(material);
  sprite.name = 'peer_nametag';
  sprite.position.set(0, 2.72, 0);
  sprite.scale.set(2.1, 0.48, 1);
  sprite.renderOrder = 5;

  return {
    sprite,
    updateLabel: (label: string) => paint(label),
    dispose: () => {
      texture?.dispose();
      material.dispose();
    }
  };
}
