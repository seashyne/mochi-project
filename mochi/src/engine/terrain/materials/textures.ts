import * as THREE from 'three';
import { MATERIAL_PRESETS } from '../../materials/materialPresets';

export const terrainTextures=['grass_field','slate_rock','gravel_pebble','snow_fresh','dirt_ground',
  'lava_flow','', 'dirt_ground','asphalt_road','marble_white','granite_rock'];
export const terrainTextureNames=MATERIAL_PRESETS.map(p=>p.id);
export function terrainTextureIndex(custom:string[]|undefined,i:number) {
  return terrainTextureNames.indexOf((custom ?? terrainTextures)[i]);
}

const size=128;
function atlas(fallback:number[]) {
  const a=new Uint8Array(size*size*4*terrainTextureNames.length);
  // One neutral tile followed by doubling copies until all layers are initialized.
  a.set(fallback);
  for(let n=4;n<a.length;n*=2) a.copyWithin(n,0,Math.min(n,a.length-n));
  const t=new THREE.DataArrayTexture(a,size,size,terrainTextureNames.length);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;
  t.minFilter=THREE.LinearMipMapLinearFilter;
  t.magFilter=THREE.LinearFilter;
  t.generateMipmaps=true;
  t.needsUpdate=true;
  return t;
}

let maps: {albedo:THREE.DataArrayTexture;rough:THREE.DataArrayTexture;normal:THREE.DataArrayTexture}|undefined;
const registered=new Set<number>();
export function terrainMaps(){
  if(typeof document==='undefined') return;
  return maps ??= { albedo:atlas([128,128,128,255]),rough:atlas([210,210,210,255]),normal:atlas([128,128,255,255]) };
}

export function loadTerrainTile(index:number) {
  const textures=terrainMaps();
  if(!textures || index<0 || registered.has(index) || typeof Image==='undefined') return;
  registered.add(index);
  const paths=MATERIAL_PRESETS[index].maps;
  const load=async (target:THREE.DataArrayTexture,url?:string)=>{
    if(!url)return;
    const image=new Image();
    image.src=url;
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    ctx.drawImage(image,0,0,size,size);
    const pixels=ctx.getImageData(0,0,size,size).data;
    (target.image.data as Uint8Array).set(pixels,index*size*size*4);
    target.addLayerUpdate(index);
    target.needsUpdate=true;
  };
  void Promise.all([load(textures.albedo,paths.color),load(textures.rough,paths.roughness),load(textures.normal,paths.normal)])
    .catch(()=>registered.delete(index));
}

export const surfaceUniforms=`
uniform highp sampler2DArray groundColor;
uniform highp sampler2DArray groundNormal;
uniform highp sampler2DArray groundRough;
varying float vLayer;
varying vec3 vGroundNormal;
`;

export const shadeMaps=`
  vec3 groundSample = vec3(vTerrainPosition.xz + vTerrainPosition.y * vec2(.67,.71), max(0.,vLayer-1.));
  groundSample.xy *= .19;
  vec3 rockUV=vec3(vTerrainPosition.xz * .19,groundSample.z);
  float sideMix = 1.0-smoothstep(.3,.86,abs(normalize(vGroundNormal).y));
  groundSample=mix(rockUV,groundSample,sideMix);
  vec3 tileColor = texture(groundColor, groundSample).rgb;
  float groundMix = step(.5,vLayer);
  diffuseColor.rgb *= mix(vec3(1.),clamp(.5 + tileColor * 1.12, .54, 1.54),groundMix);
`;
export const shadeRough=`
  roughnessFactor = mix(roughnessFactor,clamp(texture(groundRough,groundSample).r,.31,1.),groundMix);
`;
export const shadeNormal=`
  vec2 detail = texture(groundNormal,groundSample).xy * 2. - 1.;
  vec3 tangentX = normalize(vec3(viewMatrix[0]));
  vec3 tangentZ = normalize(vec3(viewMatrix[2]));
  vec3 perturb = tangentX*detail.x + tangentZ*detail.y;
  normal=normalize(normal+.21*groundMix*(perturb-normal*dot(normal,perturb)));
`;
