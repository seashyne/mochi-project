import { terrainMaps, surfaceUniforms, shadeMaps, shadeRough, shadeNormal } from './terrainTexture';
import type { MeshStandardMaterial } from 'three';

// Object-space grain stays fixed to the terrain during camera motion, without a UV atlas.
// The same material factory is used by the editor, the player and streaming chunks.
const shade = `
varying vec3 vTerrainPosition;
float terrainHash(vec2 cell) {
  vec3 h = fract(vec3(cell.xyx) * vec3(.1171, .1323, .1087));
  h += dot(h, h.yzx + 31.31);
  return fract((h.x + h.z) * h.y);
}
float terrainNoise(vec2 p) {
  vec2 cell = floor(p);
  vec2 frac = fract(p);
  vec2 f = frac * frac * (3.0 - 2.0 * frac);
  return mix(mix(terrainHash(cell), terrainHash(cell + vec2(1,0)), f.x),
             mix(terrainHash(cell + vec2(0,1)), terrainHash(cell + vec2(1)), f.x), f.y);
}
`;

export function addTerrainGrain(material: MeshStandardMaterial) {
  material.customProgramCacheKey = () => 'mochi-terrain-surface-1';
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vTerrainPosition;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vTerrainPosition = position;'
    );
    const tiles = terrainMaps();
    if(tiles) {
      shader.uniforms.groundColor={value:tiles.albedo};
      shader.uniforms.groundNormal={value:tiles.normal};
      shader.uniforms.groundRough={value:tiles.rough};
      shader.vertexShader='attribute float groundLayer; varying float vLayer; varying vec3 vGroundNormal;\n' +
        shader.vertexShader.replace('vTerrainPosition = position;', 'vTerrainPosition = position; vGroundNormal = normal; vLayer = groundLayer;');
    }
    shader.fragmentShader = (tiles ? surfaceUniforms : '') + shade + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      ${tiles?shadeMaps:''}
      vec2 sampleXZ = vTerrainPosition.xz + vec2(.57, .71) * vTerrainPosition.y;
      float largePatch = terrainNoise(sampleXZ * .22) - .5;
      float grain = terrainNoise(sampleXZ * 3.2) - .5;
      float fade = 1.0 - smoothstep(.13, .46, length(fwidth(sampleXZ)));
      float grass = step(max(diffuseColor.r, diffuseColor.b) * 1.25, diffuseColor.g);
      diffuseColor.rgb *= 1.0 + .32 * largePatch + .24 * fade * grain;
      diffuseColor.rgb += grass * vec3(.032, .016, .012) * (1.0 + largePatch);
    `);
    if(tiles) shader.fragmentShader=shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n'+shadeRough)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+shadeNormal);
  };
  return material;
}
