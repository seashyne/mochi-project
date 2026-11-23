// 3D Dynamic Light object schema, flicker simulation, presets, and Three.js builder.

import * as THREE from 'three';

export type LightKind = 'point' | 'spot';
export type LightFlickerMode = 'none' | 'candle' | 'pulse' | 'strobe';

export interface LightDef {
  kind: LightKind;
  color: string;
  intensity: number;
  range: number;
  decay: number;
  angle: number; // Radians for SpotLight cone
  penumbra: number; // 0..1 edge softness for SpotLight
  castShadow: boolean;
  flicker: LightFlickerMode;
  enabled: boolean;
}

export const DEFAULT_LIGHT: LightDef = {
  kind: 'point',
  color: '#ffd699',
  intensity: 14,
  range: 24,
  decay: 1.6,
  angle: 0.6,
  penumbra: 0.35,
  castShadow: false,
  flicker: 'none',
  enabled: true
};

export interface LightPreset {
  id: string;
  label: string;
  def: LightDef;
}

export const LIGHT_PRESETS: LightPreset[] = [
  {
    id: 'torch',
    label: 'Warm Torch',
    def: { ...DEFAULT_LIGHT, kind: 'point', color: '#ff9440', intensity: 18, range: 18, flicker: 'candle' }
  },
  {
    id: 'lamp',
    label: 'Streetlamp',
    def: { ...DEFAULT_LIGHT, kind: 'spot', color: '#fff0cc', intensity: 28, range: 32, angle: 0.75, penumbra: 0.45, flicker: 'none' }
  },
  {
    id: 'neon',
    label: 'Neon Cyan',
    def: { ...DEFAULT_LIGHT, kind: 'point', color: '#22d3ee', intensity: 22, range: 22, flicker: 'pulse' }
  },
  {
    id: 'spot',
    label: 'Stage Spot',
    def: { ...DEFAULT_LIGHT, kind: 'spot', color: '#ffffff', intensity: 40, range: 45, angle: 0.48, penumbra: 0.3, flicker: 'none' }
  },
  {
    id: 'alarm',
    label: 'Alarm Strobe',
    def: { ...DEFAULT_LIGHT, kind: 'point', color: '#ef4444', intensity: 30, range: 26, flicker: 'strobe' }
  }
];

const VALID_FLICKERS = new Set<LightFlickerMode>(['none', 'candle', 'pulse', 'strobe']);

function clamp(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.min(max, Math.max(min, n));
}

export function normalizeLight(raw: unknown): LightDef {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_LIGHT };
  const rec = raw as Record<string, unknown>;
  return {
    kind: rec.kind === 'spot' ? 'spot' : 'point',
    color: typeof rec.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(rec.color) ? rec.color : DEFAULT_LIGHT.color,
    intensity: clamp(rec.intensity, 0, 200, DEFAULT_LIGHT.intensity),
    range: clamp(rec.range, 1, 200, DEFAULT_LIGHT.range),
    decay: clamp(rec.decay, 0, 4, DEFAULT_LIGHT.decay),
    angle: clamp(rec.angle, 0.1, 1.5, DEFAULT_LIGHT.angle),
    penumbra: clamp(rec.penumbra, 0, 1, DEFAULT_LIGHT.penumbra),
    castShadow: rec.castShadow === true,
    flicker: VALID_FLICKERS.has(rec.flicker as LightFlickerMode) ? (rec.flicker as LightFlickerMode) : 'none',
    enabled: rec.enabled !== false
  };
}

/** Pure deterministic flicker curve used by both StudioScene and PlaytestRuntime. */
export function evaluateLightFlicker(baseIntensity: number, mode: LightFlickerMode, timeSec: number): number {
  if (baseIntensity <= 0) return 0;
  switch (mode) {
    case 'candle':
      return baseIntensity * (0.85 + 0.12 * Math.sin(timeSec * 13.7) + 0.08 * Math.sin(timeSec * 29.3));
    case 'pulse':
      return baseIntensity * (0.55 + 0.45 * (0.5 + 0.5 * Math.sin(timeSec * 3.2)));
    case 'strobe':
      return Math.sin(timeSec * 12) > 0.2 ? baseIntensity * 1.25 : baseIntensity * 0.05;
    case 'none':
    default:
      return baseIntensity;
  }
}

/** Builds a real Three.js PointLight/SpotLight paired with an editor visual gizmo. */
export function buildLightObject(rawDef?: LightDef, showHelper = true): THREE.Group {
  const def = normalizeLight(rawDef);
  const group = new THREE.Group();
  const color = new THREE.Color(def.color);
  const activeIntensity = def.enabled ? def.intensity : 0;

  let light: THREE.PointLight | THREE.SpotLight;
  if (def.kind === 'spot') {
    const spot = new THREE.SpotLight(color, activeIntensity, def.range, def.angle, def.penumbra, def.decay);
    spot.castShadow = def.castShadow;
    const target = new THREE.Object3D();
    target.position.set(0, -6, 0);
    group.add(target);
    spot.target = target;
    light = spot;
  } else {
    const point = new THREE.PointLight(color, activeIntensity, def.range, def.decay);
    point.castShadow = def.castShadow;
    light = point;
  }
  light.name = '__mochi_dynamic_light';
  light.userData = { lightDef: def };
  group.add(light);

  if (showHelper) {
    const helper = new THREE.Group();
    helper.name = '__mochi_light_helper';
    helper.userData = { studioHelper: true };
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 12, 10),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: def.enabled ? 1.1 : 0.15,
        roughness: 0.2
      })
    );
    helper.add(bulb);
    if (def.kind === 'spot') {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(Math.tan(def.angle) * 0.9, 1.1, 14, 1, true),
        new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.45 })
      );
      cone.position.y = -0.65;
      helper.add(cone);
    } else {
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.45, 0.025, 8, 20),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5 })
      );
      halo.rotation.x = Math.PI / 2;
      helper.add(halo);
    }
    group.add(helper);
  }
  return group;
}

/** Updates every animated light inside a scene graph for the given clock time. */
export function animateSceneLights(scene: THREE.Scene, timeSec: number): void {
  scene.traverse((obj) => {
    if (obj.name !== '__mochi_dynamic_light') return;
    const def = obj.userData?.lightDef as LightDef | undefined;
    if (!def) return;
    const light = obj as THREE.PointLight | THREE.SpotLight;
    light.intensity = def.enabled ? evaluateLightFlicker(def.intensity, def.flicker, timeSec) : 0;
  });
}
