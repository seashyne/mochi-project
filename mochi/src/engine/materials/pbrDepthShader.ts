// Real-time PBR surface depth enhancement for MeshStandardMaterial:
// - Steep Parallax Occlusion Mapping (POM) from heightMap with distance fade
// - Directional micro self-shadowing from primary sun light along height relief
// - Height/normal cavity relief + direct-light crevice AO darkening
// - World-space 2-octave macro variation to eliminate large-surface tiling grids
// - Physically plausible roughness safety floor (prevents plastic glare on grass/dirt)

import * as THREE from 'three';
import { getMaterialSurfaceProfile, type MaterialSurfaceProfile } from './materialPresets';

export interface PbrDepthOptions {
  presetId?: string | null;
  category?: string | null;
  heightMap?: THREE.Texture | null;
  hasNormalMap?: boolean;
  hasAoMap?: boolean;
  isReflectiveOverride?: boolean;
}

const VERTEX_DECL = `
#include <common>
varying vec3 vMochiWorldPos;
`;

const VERTEX_WORLD_POS = `
#include <project_vertex>
vec4 mochiWp = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
  mochiWp = batchingMatrix * mochiWp;
#endif
#ifdef USE_INSTANCING
  mochiWp = instanceMatrix * mochiWp;
#endif
vMochiWorldPos = ( modelMatrix * mochiWp ).xyz;
`;

const FRAGMENT_HELPERS = `
#include <common>
varying vec3 vMochiWorldPos;
uniform float uMochiParallax;
uniform float uMochiCavity;
uniform float uMochiMacro;
uniform float uMochiMinRough;
#ifdef MOCHI_HEIGHT_MAP
  uniform sampler2D uMochiHeightMap;
#endif

float mochiHash21( vec2 p ) {
  p = fract( p * vec2( 123.34, 456.21 ) );
  p += dot( p, p + 45.32 );
  return fract( p.x * p.y );
}

float mochiValueNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  float a = mochiHash21( i );
  float b = mochiHash21( i + vec2( 1.0, 0.0 ) );
  float c = mochiHash21( i + vec2( 0.0, 1.0 ) );
  float d = mochiHash21( i + vec2( 1.0, 1.0 ) );
  return mix( mix( a, b, u.x ), mix( c, d, u.x ), u.y );
}

#ifdef MOCHI_HEIGHT_MAP
mat3 mochiBuildTbn( vec3 eyePos, vec3 surfNorm, vec2 uv ) {
  vec3 q0 = dFdx( eyePos );
  vec3 q1 = dFdy( eyePos );
  vec2 st0 = dFdx( uv );
  vec2 st1 = dFdy( uv );
  vec3 q1perp = cross( q1, surfNorm );
  vec3 q0perp = cross( surfNorm, q0 );
  vec3 T = q1perp * st0.x + q0perp * st1.x;
  vec3 B = q1perp * st0.y + q0perp * st1.y;
  float det = max( dot( T, T ), dot( B, B ) );
  float invMax = det > 1e-10 ? inversesqrt( det ) : 0.0;
  return mat3( T * invMax, B * invMax, surfNorm );
}

float mochiSampleHeight( vec2 uv, vec2 dx, vec2 dy ) {
#if __VERSION__ >= 300
  return textureGrad( uMochiHeightMap, uv, dx, dy ).r;
#else
  return texture2D( uMochiHeightMap, uv ).r;
#endif
}

vec3 mochiParallaxOcclude( vec2 baseUv, vec3 tsView, float scale, vec2 dx, vec2 dy ) {
  float viewZ = max( abs( tsView.z ), 0.28 );
  float numLayers = mix( 14.0, 6.0, clamp( abs( tsView.z ), 0.0, 1.0 ) );
  float layerDepth = 1.0 / numLayers;
  vec2 deltaUv = -( tsView.xy / viewZ ) * scale / numLayers;
  vec2 curUv = baseUv;
  float curDepth = 0.0;
  float h = mochiSampleHeight( curUv, dx, dy );
  float depthSample = 1.0 - h;
  for ( int i = 0; i < 14; i++ ) {
    if ( float( i ) >= numLayers || curDepth >= depthSample ) break;
    curUv += deltaUv;
    curDepth += layerDepth;
    h = mochiSampleHeight( curUv, dx, dy );
    depthSample = 1.0 - h;
  }
  vec2 prevUv = curUv - deltaUv;
  float afterDiff = depthSample - curDepth;
  float prevH = mochiSampleHeight( prevUv, dx, dy );
  float beforeDiff = ( 1.0 - prevH ) - ( curDepth - layerDepth );
  float denom = afterDiff - beforeDiff;
  float weight = abs( denom ) > 1e-4 ? clamp( afterDiff / denom, 0.0, 1.0 ) : 0.0;
  vec2 finalUv = mix( curUv, prevUv, weight );
  float finalH = mix( h, prevH, weight );
  return vec3( finalUv, finalH );
}

float mochiMicroShadow( vec2 uv, float h0, vec3 tsLight, float scale, vec2 dx, vec2 dy ) {
  if ( tsLight.z <= 0.04 || scale <= 0.0005 ) return 1.0;
  vec2 dir = ( tsLight.xy / max( tsLight.z, 0.28 ) ) * scale;
  float h1 = mochiSampleHeight( uv + dir * 0.42, dx, dy );
  float h2 = mochiSampleHeight( uv + dir * 0.92, dx, dy );
  float occ = max( ( h1 - h0 - 0.035 ) * 2.4, ( h2 - h0 - 0.06 ) * 1.9 );
  return clamp( 1.0 - max( occ, 0.0 ) * 0.58, 0.36, 1.0 );
}
#endif
`;

const FRAGMENT_UV_SETUP = `
vec2 mochiBaseUv = vec2( 0.0 );
#if defined( USE_MAP )
  mochiBaseUv = vMapUv;
#elif defined( USE_NORMALMAP )
  mochiBaseUv = vNormalMapUv;
#elif defined( USE_UV )
  mochiBaseUv = vUv;
#endif
vec2 mochiUv = mochiBaseUv;
float mochiHeight = 0.5;
float mochiPomFade = 0.0;
mat3 mochiTbn = mat3( 1.0 );
#ifdef MOCHI_HEIGHT_MAP
  vec2 mochiUvDx = dFdx( mochiBaseUv );
  vec2 mochiUvDy = dFdy( mochiBaseUv );
  #ifdef FLAT_SHADED
    vec3 mochiGeomN = normalize( cross( dFdx( vViewPosition ), dFdy( vViewPosition ) ) );
  #else
    vec3 mochiGeomN = normalize( vNormal ) * ( gl_FrontFacing ? 1.0 : -1.0 );
  #endif
  mochiTbn = mochiBuildTbn( -vViewPosition, mochiGeomN, mochiBaseUv );
  mochiPomFade = 1.0 - smoothstep( 16.0, 46.0, length( vViewPosition ) );
  if ( uMochiParallax > 0.0005 && mochiPomFade > 0.01 ) {
    vec3 mochiViewDir = normalize( vViewPosition );
    vec3 mochiTsView = vec3(
      dot( mochiViewDir, mochiTbn[ 0 ] ),
      dot( mochiViewDir, mochiTbn[ 1 ] ),
      dot( mochiViewDir, mochiTbn[ 2 ] )
    );
    vec3 mochiPom = mochiParallaxOcclude( mochiBaseUv, mochiTsView, uMochiParallax * mochiPomFade, mochiUvDx, mochiUvDy );
    mochiUv = mochiPom.xy;
    mochiHeight = mochiPom.z;
  } else {
    mochiHeight = mochiSampleHeight( mochiBaseUv, mochiUvDx, mochiUvDy );
  }
#endif
`;

const FRAGMENT_MACRO_DIFFUSE = `
float mochiMacroMask = 0.5;
if ( uMochiMacro > 0.001 ) {
  vec2 mp = vMochiWorldPos.xz + vec2( vMochiWorldPos.y * 0.65, -vMochiWorldPos.y * 0.45 );
  float n1 = mochiValueNoise( mp * 0.14 );
  float n2 = mochiValueNoise( mp * 0.042 + vec2( 17.3, 9.1 ) );
  mochiMacroMask = n1 * 0.62 + n2 * 0.38;
  float shade = 1.0 + ( mochiMacroMask - 0.5 ) * 2.0 * uMochiMacro;
  vec3 tint = mix( vec3( 0.96, 1.0, 1.03 ), vec3( 1.05, 1.01, 0.95 ), n2 );
  diffuseColor.rgb *= shade * mix( vec3( 1.0 ), tint, min( 1.0, uMochiMacro * 4.5 ) );
}
`;

const FRAGMENT_ROUGHNESS_ADJUST = `
if ( uMochiMacro > 0.001 ) {
  roughnessFactor = clamp( roughnessFactor + ( 0.5 - mochiMacroMask ) * uMochiMacro * 0.55, 0.04, 1.0 );
}
roughnessFactor = max( roughnessFactor, uMochiMinRough );
`;

const FRAGMENT_CAVITY_AND_SHADOW = `
float mochiCavity = 1.0;
#ifdef MOCHI_HEIGHT_MAP
  mochiCavity = mix( 1.0 - uMochiCavity, 1.0, smoothstep( 0.06, 0.82, mochiHeight ) );
  #if NUM_DIR_LIGHTS > 0
    vec3 mochiL = normalize( directionalLights[ 0 ].direction );
    vec3 mochiTsLight = vec3(
      dot( mochiL, mochiTbn[ 0 ] ),
      dot( mochiL, mochiTbn[ 1 ] ),
      dot( mochiL, mochiTbn[ 2 ] )
    );
    float mochiMicroSh = mochiMicroShadow( mochiUv, mochiHeight, mochiTsLight, uMochiParallax * max( mochiPomFade, 0.35 ), mochiUvDx, mochiUvDy );
    reflectedLight.directDiffuse *= mochiMicroSh;
    reflectedLight.directSpecular *= mochiMicroSh;
  #endif
#elif defined( USE_NORMALMAP_TANGENTSPACE )
  float mochiSlope = clamp( dot( normal, nonPerturbedNormal ), 0.0, 1.0 );
  mochiCavity = mix( 1.0 - uMochiCavity * 0.55, 1.0, smoothstep( 0.58, 0.985, mochiSlope ) );
#endif
reflectedLight.indirectDiffuse *= mochiCavity;
reflectedLight.directDiffuse *= mix( 0.62, 1.0, mochiCavity );
reflectedLight.directSpecular *= mix( 0.45, 1.0, mochiCavity );
#ifdef USE_AOMAP
  float mochiDirectAo = mix( 0.58, 1.0, clamp( ambientOcclusion, 0.0, 1.0 ) );
  reflectedLight.directDiffuse *= mochiDirectAo;
  reflectedLight.directSpecular *= mix( 0.4, 1.0, clamp( ambientOcclusion, 0.0, 1.0 ) );
#endif
`;

function replaceIncludeWithPomUv(chunk: string, fromUv: string): string {
  return chunk.replace(new RegExp(`\\b${fromUv}\\b`, 'g'), 'mochiUv');
}

export function resolveDepthProfile(options: PbrDepthOptions): MaterialSurfaceProfile {
  return getMaterialSurfaceProfile(options.presetId, options.category);
}

/**
 * Enhances a PBR MeshStandardMaterial with POM depth, directional micro-shadows,
 * cavity AO relief, macro anti-tiling variation, and matte roughness guards.
 */
export function applyPbrDepthEnhancement(
  mat: THREE.MeshStandardMaterial,
  options: PbrDepthOptions
): void {
  const profile = resolveDepthProfile(options);
  if (options.hasNormalMap && mat.normalMap) {
    mat.normalScale.set(profile.normalStrength, profile.normalStrength);
  }
  if (options.hasAoMap && mat.aoMap) {
    mat.aoMap.channel = 0;
    mat.aoMapIntensity = profile.aoIntensity;
  }

  const heightMap = options.heightMap ?? null;
  const hasHeight = Boolean(heightMap && profile.parallaxScale > 0);
  const minRough = options.isReflectiveOverride ? 0.04 : profile.minRoughness;
  const cacheKey = hasHeight ? 'mochi-pbr-pom-v1' : 'mochi-pbr-depth-v1';

  mat.userData.__mochiPbrDepth = {
    cacheKey,
    hasHeight,
    parallaxScale: hasHeight ? profile.parallaxScale : 0,
    normalStrength: profile.normalStrength,
    cavityStrength: profile.cavityStrength,
    macroVariation: profile.macroVariation,
    minRoughness: minRough
  };

  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uMochiParallax = { value: hasHeight ? profile.parallaxScale : 0 };
    shader.uniforms.uMochiCavity = { value: profile.cavityStrength };
    shader.uniforms.uMochiMacro = { value: profile.macroVariation };
    shader.uniforms.uMochiMinRough = { value: minRough };
    if (hasHeight && heightMap) {
      shader.uniforms.uMochiHeightMap = { value: heightMap };
    }

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', VERTEX_DECL)
      .replace('#include <project_vertex>', VERTEX_WORLD_POS);

    const helpersBlock = hasHeight
      ? `#define MOCHI_HEIGHT_MAP\n${FRAGMENT_HELPERS}`
      : FRAGMENT_HELPERS;

    let fs = shader.fragmentShader
      .replace('#include <common>', helpersBlock)
      .replace(
        '#include <map_fragment>',
        `${FRAGMENT_UV_SETUP}\n${hasHeight ? replaceIncludeWithPomUv(THREE.ShaderChunk.map_fragment, 'vMapUv') : '#include <map_fragment>'}\n${FRAGMENT_MACRO_DIFFUSE}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `${hasHeight ? replaceIncludeWithPomUv(THREE.ShaderChunk.roughnessmap_fragment, 'vRoughnessMapUv') : '#include <roughnessmap_fragment>'}\n${FRAGMENT_ROUGHNESS_ADJUST}`
      )
      .replace('#include <aomap_fragment>', `${hasHeight ? replaceIncludeWithPomUv(THREE.ShaderChunk.aomap_fragment, 'vAoMapUv') : '#include <aomap_fragment>'}\n${FRAGMENT_CAVITY_AND_SHADOW}`);

    if (hasHeight) {
      fs = fs
        .replace('#include <metalnessmap_fragment>', replaceIncludeWithPomUv(THREE.ShaderChunk.metalnessmap_fragment, 'vMetalnessMapUv'))
        .replace('#include <normal_fragment_maps>', replaceIncludeWithPomUv(THREE.ShaderChunk.normal_fragment_maps, 'vNormalMapUv'));
    }

    shader.fragmentShader = fs;
  };
}
