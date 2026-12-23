import * as THREE from 'three';
import { loadTerrainTile, terrainTextureIndex } from './terrainTexture';
import { invokeTauri, isTauri } from '../../native/tauriBridge';
import { getWasmKernel } from '../physics/wasmPhysics';
import { TERRAIN_MATERIALS, TERRAIN_MATERIAL_COLORS, type TerrainData } from './advancedTypes';
import { decodeTerrainGrid } from './terrainCodec';
import { solidAt } from './terrainVolumeData';

export const isVolume = (d: TerrainData) => !!(d.smooth || d.cuts || d.palette || d.textures);
export const defaultPalette = () => TERRAIN_MATERIALS.map(id => TERRAIN_MATERIAL_COLORS[id]);

function input(data: TerrainData, skirt: boolean) {
  const g = decodeTerrainGrid(data);
  if (!g) throw new TypeError('Invalid terrain grid');
  const colors = new Float32Array((data.palette ?? defaultPalette()).flatMap(hex => new THREE.Color(hex).toArray()));
  const columns = Uint32Array.from(g.heights, (_, i) => solidAt(g, i));
  const mode = Number(!!data.smooth) | (skirt ? 2 : 0);
  return { columns, materials: g.materials, colors, width:g.width, depth:g.depth, cell:g.cellSize, rise:g.voxelHeight, mode };
}
type Input = ReturnType<typeof input>;

function runWasm(p: Input, cap = p.columns.length * 180 + 1): Float32Array | null {
  const k = getWasmKernel();
  if (!k?.volume_mesh || cap > 24_000_000) return null;
  k.scratch_reset();
  const m = k.scratch_alloc(p.columns.byteLength, 4);
  const b = k.scratch_alloc(p.materials.byteLength, 4);
  const c = k.scratch_alloc(132, 4);
  const out = k.scratch_alloc(cap * 4, 4);
  if (!(m && b && c && out)) return null;
  new Uint32Array(k.memory.buffer, m, p.columns.length).set(p.columns);
  new Uint8Array(k.memory.buffer, b, p.materials.length).set(p.materials);
  new Float32Array(k.memory.buffer, c, 33).set(p.colors);
  const len = k.volume_mesh(m, b, c, p.width, p.depth, p.cell, p.rise, p.mode, out, cap);
  if (!len) return null;
  return len > cap ? runWasm(p, len) : new Float32Array(k.memory.buffer, out, len).slice();
}

const faces = [[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3],[0,2,3,1],[4,5,7,6]];
function reference(p: Input) {
  const { columns, materials, colors, width, depth, cell, rise, mode } = p;
  const bits = (x:number,z:number) => x<0 || x>=width || z<0 || z>=depth ? 0 : columns[z*width+x];
  let out = new Float32Array(columns.length*180+1);
  let pos = columns.length+1;
  const cache = new Uint32Array((width+1)*(depth+1)*33);
  function vertex(x:number,y:number,z:number,face:number,mat:number) {
    const key = ((z*(width+1)+x)*33+y);
    if (cache[key]) out.copyWithin(pos,cache[key],cache[key]+6);
    else {
      const sum = [0,0,0], norm = [0,0,0];
      let count = 0;
      if (mode & 1) {
        const samples = Array.from({length:8}, (_,k) => {
          const h = y+((k>>1)&1)-1;
          return h<0 || h>31 ? 0 : (bits(x+(k&1)-1,z+(k>>2)-1)>>>h)&1;
        });
        for (let k=0;k<8;k++) for (let a=0;a<3;a++) {
          if (k & (1<<a)) continue;
          const delta = samples[k]-samples[k|(1<<a)];
          if (!delta) continue;
          norm[a] += delta;
          count++;
          for (let b=0;b<3;b++) if (a!==b) sum[b] += k & (1<<b) ? 1 : -1;
        }
      }
      const s = (mode & 2) && (!x || !z || x===width || z===depth) ? 0 : .5/Math.max(1,count);
      const n = new THREE.Vector3(norm[0]/cell,norm[1]/rise,norm[2]/cell).normalize();
      if (!n.lengthSq()) n.setComponent(face>>1, face%2 ? 1 : -1);
      else cache[key] = pos;
      out.set([(x-width/2+sum[0]*s)*cell,(y+sum[1]*s)*rise,(z-depth/2+sum[2]*s)*cell,n.x,n.y,n.z],pos);
    }
    out.set(colors.subarray(mat*3,mat*3+3),pos+6);
    pos+=9;
  }
  for (let i=0; i<columns.length; i++) {
    out[i]=(pos-columns.length-1)/54;
    const x=i%width,z=Math.floor(i/width),m=columns[i];
    const adj = [bits(x-1,z),bits(x+1,z),m<<1,m>>>1,bits(x,z-1),bits(x,z+1)];
    adj.forEach((other,f)=>{
      const [a,b,c,d]=faces[f];
      for (let exposed=m & ~other;exposed;exposed&=exposed-1) {
        if(pos+54>out.length) {
          const next=new Float32Array(out.length*2);
          next.set(out);
          out=next;
        }
        const y=31-Math.clz32(exposed&-exposed);
        for(const k of [a,b,c,a,c,d]) vertex(x+(k&1),y+((k>>1)&1),z+(k>>2),f,materials[i]);
      }
    });
  }
  out[columns.length]=(pos-columns.length-1)/54;
  return out.slice(0,pos);
}

export class VolumeMesh {
  readonly vertices: Float32Array;
  readonly offsets: Float32Array;
  constructor(readonly data: TerrainData, buffer: Float32Array) {
    const header = data.width*data.depth+1;
    this.vertices = buffer.subarray(header);
    this.offsets = buffer.subarray(0,header);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    const buffer = new THREE.InterleavedBuffer(this.vertices,9);
    for (const [i,name] of ['position','normal','color'].entries()) {
      g.setAttribute(name,new THREE.InterleavedBufferAttribute(buffer,3,i*3));
    }
    const layer=new Uint8Array(this.vertices.length/9);
    const materials=decodeTerrainGrid(this.data)?.materials;
    if (materials && (this.data.smooth || this.data.textures)) {
      const ids=TERRAIN_MATERIALS.map((_,i)=>terrainTextureIndex(this.data.textures,i));
      for(let i=0;i<materials.length;i++) {
        const index=ids[materials[i]];
        if(index>=0 && this.offsets[i]!==this.offsets[i+1]){
          loadTerrainTile(index);
          layer.fill(index+1,this.offsets[i]*6,this.offsets[i+1]*6);
        }
      }
    }
    g.setAttribute('groundLayer',new THREE.BufferAttribute(layer,1));
    g.computeBoundingSphere();
    g.userData = { terrain:true, quadCount:this.vertices.length/54, volume:true };
    return g;
  }
}

const cache = new WeakMap<TerrainData, VolumeMesh>();
export function volumeMesh(data: TerrainData, path: 'wasm'|'ts'|'auto' = 'auto', skirt=false) {
  const known = path === 'auto' && cache.get(data);
  if (known) return known;
  const p = input(data,skirt);
  const buffer = path === 'ts' ? null : runWasm(p);
  if (path === 'wasm' && !buffer) throw new Error('Volume kernel unavailable');
  const result = new VolumeMesh(data,buffer ?? reference(p));
  if (path === 'auto') cache.set(data,result);
  return result;
}

export async function volumeMeshAsync(data: TerrainData, skirt=false) {
  if (cache.has(data)) return cache.get(data)!;
  if (isTauri()) {
    const p = input(data,skirt);
    const binary = await invokeTauri<ArrayBuffer>('mochi_volume_mesh', { ...p, columns: Array.from(p.columns),
      materials: Array.from(p.materials), colors: Array.from(p.colors) }).catch(()=>null);
    if (binary instanceof ArrayBuffer && binary.byteLength >= (p.columns.length+1)*4) {
      const result = new VolumeMesh(data,new Float32Array(binary));
      cache.set(data,result);
      return result;
    }
  }
  return volumeMesh(data,'auto',skirt);
}
