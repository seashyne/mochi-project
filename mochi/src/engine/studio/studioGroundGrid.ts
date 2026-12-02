// Anti-z-fighting, fwidth()-anti-aliased Studio ground grid mesh.
// Uses a filled PlaneGeometry + ShaderMaterial with polygonOffset so WebGL2
// depth bias actually engages (unlike GL_LINES / GridHelper).

import * as THREE from 'three';

const GRID_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldPos = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const GRID_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uCameraPos;
  uniform vec3 uMinorColor;
  uniform vec3 uMajorColor;
  uniform float uFadeStart;
  uniform float uFadeEnd;
  varying vec3 vWorldPos;

  float gridLineFactor(vec2 coord, float spacing, float thickness) {
    vec2 scaled = coord / spacing;
    vec2 grid = abs(fract(scaled - 0.5) - 0.5) / max(fwidth(scaled), vec2(0.0005));
    float line = min(grid.x, grid.y);
    return 1.0 - min(line / thickness, 1.0);
  }

  void main() {
    vec2 xz = vWorldPos.xz;
    float minor = gridLineFactor(xz, 1.0, 1.15);
    float major = gridLineFactor(xz, 8.0, 1.45);
    float lineAlpha = max(minor * 0.42, major * 0.78);
    if (lineAlpha < 0.01) discard;

    float edge = max(abs(xz.x), abs(xz.y));
    float borderFade = 1.0 - smoothstep(30.5, 32.0, edge);
    float distFade = 1.0 - smoothstep(uFadeStart, uFadeEnd, length(uCameraPos - vWorldPos));
    float alpha = lineAlpha * borderFade * distFade;
    if (alpha < 0.005) discard;

    vec3 col = mix(uMinorColor, uMajorColor, clamp(major, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
  }
`;

const noopRaycast = () => undefined;

export function createStudioGroundGrid(): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(64, 64);
  geometry.rotateX(-Math.PI / 2);

  const material = new THREE.ShaderMaterial({
    vertexShader: GRID_VERTEX_SHADER,
    fragmentShader: GRID_FRAGMENT_SHADER,
    uniforms: {
      uCameraPos: { value: new THREE.Vector3(0, 12, 22) },
      uMinorColor: { value: new THREE.Color(0x5c6472) },
      uMajorColor: { value: new THREE.Color(0x4e6688) },
      uFadeStart: { value: 48.0 },
      uFadeEnd: { value: 230.0 }
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'StudioGroundGrid';
  mesh.position.y = 0.004;
  mesh.renderOrder = 1;
  mesh.visible = false;
  mesh.raycast = noopRaycast;
  mesh.userData = { studioHelper: true, isEditorHelper: true };
  return mesh;
}

export function updateStudioGroundGrid(scene: THREE.Scene, camera: THREE.Camera | null): void {
  if (!camera) return;
  const grid = scene.getObjectByName('StudioGroundGrid') as THREE.Mesh | undefined;
  if (!grid || !grid.visible) return;
  const mat = grid.material;
  if (mat instanceof THREE.ShaderMaterial && mat.uniforms?.uCameraPos) {
    (mat.uniforms.uCameraPos.value as THREE.Vector3).copy(camera.position);
  }
  const dist = camera.position.length();
  grid.position.y = Math.min(0.025, 0.004 + dist * 0.00008);
}
