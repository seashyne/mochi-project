
export interface ProximityPrompt {
  id: string;
  enabled: boolean;
  objectText: string;
  actionText: string;
  maxDistance: number;
}

export interface BillboardGui {
  id: string;
  enabled: boolean;
  size: [number, number];
  studsOffset: [number, number, number];
}

export interface SurfaceGui {
  id: string;
  enabled: boolean;
  face: string; // "Top", "Bottom", etc.
  canvasSize: [number, number];
}

export interface Highlight {
  id: string;
  enabled: boolean;
  fillColor: string;
  outlineColor: string;
  fillTransparency: number;
  outlineTransparency: number;
}

export type WorldUiComponent = ProximityPrompt | BillboardGui | SurfaceGui | Highlight;
