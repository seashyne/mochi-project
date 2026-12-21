// GLSL shaders and deterministic starfield geometry for AtmosphereSkyLayer.

import * as THREE from 'three';

export const ATMO_VERTEX_SHADER = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = clipPos.xyww;
  }
`;

export const ATMO_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunDir;
  uniform vec3 uMieColor;
  uniform float uMieStrength;
  uniform float uOpacity;
  uniform vec3 uFogColor;
  uniform float uFogMix;
  varying vec3 vDir;

  void main() {
    vec3 dir = normalize(vDir);
    float y = dir.y;
    vec3 sky = y >= 0.0
      ? mix(uHorizonColor, uZenithColor, pow(clamp(y, 0.0, 1.0), 0.52))
      : mix(uHorizonColor, uGroundColor, pow(clamp(-y, 0.0, 1.0), 0.62));

    // Luminous aerial mist right along the horizon so third-person vistas feel deep and airy.
    float horizonHalo = exp(-pow((y + 0.02) / 0.16, 2.0));
    sky = mix(sky, uHorizonColor * 1.04, horizonHalo * 0.28);

    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float horizonBand = 1.0 - smoothstep(0.0, 0.48, abs(y));
    float mie = pow(sunDot, 10.0) * 0.6 + pow(sunDot, 3.0) * horizonBand * 0.38;
    sky = clamp(sky + uMieColor * mie * uMieStrength, 0.0, 0.96);

    // Blend horizon & lower sky toward active scene fog so distant terrain dissolves cleanly.
    if (uFogMix > 0.001) {
      float fogBand = (1.0 - smoothstep(-0.08, 0.28, y)) * clamp(uFogMix, 0.0, 1.0);
      sky = mix(sky, uFogColor, fogBand * 0.92);
    }

    // Fade smoothly toward horizon glow when HDRI skybox is active underneath
    float alpha = clamp(uOpacity, 0.0, 1.0);
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(sky, alpha);
  }
`;

export const STAR_VERTEX_SHADER = /* glsl */ `
  attribute float aPhase;
  attribute float aSize;
  attribute vec3 aColor;
  uniform float uTime;
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vColor = aColor;
    float twinkle = 0.65 + 0.35 * sin(uTime * 1.9 + aPhase);
    vAlpha = uOpacity * twinkle;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize;
    vec4 clipPos = projectionMatrix * mvPos;
    gl_Position = clipPos.xyww;
  }
`;

export const STAR_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 c = gl_PointCoord - vec2(0.5);
    float dist = length(c);
    if (dist > 0.5) discard;
    float soft = smoothstep(0.5, 0.05, dist);
    gl_FragColor = vec4(vColor, soft * vAlpha);
  }
`;

export function buildStarfieldGeometry(count: number, radius: number): THREE.BufferGeometry {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const sizes = new Float32Array(count);

  const palette = [
    new THREE.Color('#dbeafe'),
    new THREE.Color('#ffffff'),
    new THREE.Color('#fef3c7'),
    new THREE.Color('#bfdbfe')
  ];

  // Deterministic LCG so star positions never jitter across frames or tests
  let seed = 133791;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    const u = rand();
    const v = 0.05 + rand() * 0.95; // upper sky hemisphere above horizon
    const theta = u * Math.PI * 2;
    const sinPhi = Math.sqrt(Math.max(0, 1 - v * v));
    positions[i * 3] = Math.cos(theta) * sinPhi * radius;
    positions[i * 3 + 1] = v * radius;
    positions[i * 3 + 2] = Math.sin(theta) * sinPhi * radius;

    const c = palette[i % palette.length];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    phases[i] = rand() * Math.PI * 2;
    sizes[i] = 1.4 + rand() * 2.2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  return geo;
}
