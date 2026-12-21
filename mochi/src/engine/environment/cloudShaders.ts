// GLSL shaders for perspective-projected 5-octave fBm volumetric-style 3D Cloud Dome.

export const CLOUD_VERTEX_SHADER = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = clipPos.xyww;
  }
`;

export const CLOUD_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uCloudCover;
  uniform vec3 uCloudColor;
  uniform vec3 uCloudShadow;
  uniform vec3 uSunDir;
  uniform vec3 uSunTint;
  varying vec3 vDir;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = rot * p * 2.04 + vec2(17.1, 31.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    if (dir.y < -0.02) discard;
    vec2 uv = dir.xz / (max(dir.y, 0.0) + 0.24) * 1.15;
    vec2 drift = vec2(uTime * 0.018, uTime * 0.007);
    float base = fbm(uv + drift);
    float detail = fbm(uv * 2.1 - drift * 1.4);
    float density = mix(base, detail, 0.36);

    float thresh = mix(0.80, 0.22, clamp(uCloudCover, 0.0, 1.0));
    float cloud = smoothstep(thresh, thresh + 0.32, density);
    float horizonFade = smoothstep(-0.01, 0.16, dir.y);
    float alpha = cloud * horizonFade * mix(0.0, 0.90, clamp(uCloudCover * 1.35, 0.0, 1.0));
    if (alpha < 0.005) discard;

    float sunAlign = max(dot(dir, normalize(uSunDir)), 0.0);
    float silverLining = pow(sunAlign, 5.0) * (1.0 - cloud * 0.52) * 0.32;
    float shade = smoothstep(thresh, thresh + 0.42, density);
    vec3 col = mix(uCloudShadow, uCloudColor, clamp(0.38 + shade * 0.62, 0.0, 1.0));
    col += uSunTint * silverLining;
    col = clamp(col, 0.0, 0.95);
    gl_FragColor = vec4(col, alpha);
  }
`;
