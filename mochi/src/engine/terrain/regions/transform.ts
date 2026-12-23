import { Euler, Matrix4, MathUtils } from 'three';
import { SAND_MATERIAL_INDEX, WATER_MATERIAL_INDEX, type TerrainBrush, type TerrainData } from '../types';
import { getWasmKernel } from '../../physics/wasmPhysics';
import { invokeTauri, isTauri } from '@/native/tauriBridge';
import { type TerrainGrid, decodeTerrainGrid, encodeEditedTerrain } from '../data/codec';
import type { Clip } from './operations';
import { clampRect } from './bounds';
import { bitsBetween, putSolid, solidAt } from '../data/columns';
import type { TerrainRect } from '../brushes/options';

export function selectionY(b: Pick<TerrainBrush,'top'|'bottom'>) {
  const low=Math.min(31,Math.max(0,b.bottom ?? 0));
  const high=Math.min(32,Math.max(low+1,b.top ?? 32));
  return { low,high,size:high-low };
}

export function deleteVoxels(data:TerrainData, region: TerrainRect, brush:TerrainBrush) {
  const g=decodeTerrainGrid(data);
  if (!g) return data;
  clear(g,region,selectionY(brush));
  return encodeEditedTerrain(data,g);
}
function clear(g:TerrainGrid,r:TerrainRect,t:{low:number;high:number}) {
  const keep=~bitsBetween(t.low,t.high);
  for(let z=r.z;z<r.z+r.depth;z++) for(let x=r.x;x<r.x+r.width;x++){
    const i=z*g.width+x;
    const mask=solidAt(g,i);
    if((mask&~keep)!==0) putSolid(g,i,mask&keep);
  }
}

function transformMatrix(c:Clip,g:TerrainGrid,brush:TerrainBrush) {
  const rect=clampRect(g,brush.region);
  const t=selectionY(c);
  const mid=(t.low+(c.top ?? Math.min(32,Math.max(t.low+1,1+Math.max(g.waterLevel ?? 0,...g.heights)))))/2;
  const a=(brush.angles ?? [0,0,0]).map(MathUtils.degToRad);
  const rotation=new Matrix4().makeRotationFromEuler(new Euler(a[0],a[1],a[2]));
  const centre=new Matrix4().makeTranslation(rect.x+rect.width/2,mid+(brush.heightOffset ?? 0),rect.z+rect.depth/2);
  const s=g.cellSize, h=g.voxelHeight;
  const m=new Matrix4().makeTranslation(c.width/2,mid,c.depth/2)
    .multiply(new Matrix4().makeScale(c.width/(s*rect.width),1/(h*(brush.yScale ?? 1)),c.depth/(s*rect.depth)))
    .multiply(rotation.invert()).multiply(new Matrix4().makeScale(s,h,s)).multiply(centre.invert()).elements;
  return [m[0],m[4],m[8],m[12],m[1],m[5],m[9],m[13],m[2],m[6],m[10],m[14],t.low,t.high];
}

function resampleReference(bits:Uint32Array,c:Clip,g:TerrainGrid,m:number[]){
  const out=new Uint32Array(g.heights.length*3);
  for(let i=0;i<g.heights.length;i++) {
    const x=i%g.width+.5,z=Math.floor(i/g.width)+.5;
    const local=(k:number,y:number)=>Math.floor(m[k]*x+m[k+1]*(y+.5)+m[k+2]*z+m[k+3]+1e-9);
    for(let y=0;y<32;y++){
      const a=local(0,y),b=local(4,y),d=local(8,y);
      if(a<0 || a>=c.width || b<m[12] || b>=m[13] || d<0 || d>=c.depth) continue;
      const src=d*c.width+a;
      out[i*3]|=1<<y;
      if(bits[src] & (1<<b)) {
        out[i*3+1]|=1<<y;
        out[i*3+2]=src;
      }
    }
  }
  return out;
}

async function resample(c:Clip,g:TerrainGrid,m:number[],path:string){
  const columns=Uint32Array.from(c.heights,(_,i)=>solidAt(c,i));
  const n=3*g.heights.length;
  if(path==='auto' && isTauri()){
    const native=await invokeTauri<number[]>('mochi_rotate_voxels',{
      columns:Array.from(columns),width:c.width,depth:c.depth,dx:g.width,dz:g.depth,matrix:m
    }).catch(()=>null);
    if(native?.length===n) return native;
  }
  const k=getWasmKernel();
  if(k?.rotate_voxels && path!=='ts'){
    k.scratch_reset();
    const bits=k.scratch_alloc(columns.byteLength,4);
    const mat=k.scratch_alloc(m.length*8,8);
    const out=k.scratch_alloc(n*4,4);
    new Uint32Array(k.memory.buffer,bits,columns.length).set(columns);
    new Float64Array(k.memory.buffer,mat,m.length).set(m);
    if(k.rotate_voxels(bits,c.width,c.depth,g.width,g.depth,mat,out)) return new Uint32Array(k.memory.buffer,out,n).slice();
  }
  if(path==='wasm') throw new Error('Terrain rotation kernel unavailable');
  return resampleReference(columns,c,g,m);
}

/** Resample the immutable source first. Overlapping moves cannot erase their own input. */
export async function transformTerrain(data:TerrainData,c:Clip,brush:TerrainBrush,merge:boolean,origin?:TerrainRect,path='auto'){
  const g=decodeTerrainGrid(data);
  if(!g) return data;
  const mapped=await resample(c,g,transformMatrix(c,g,brush),path);
  if(origin) clear(g,origin,selectionY(c));
  for(let i=0;i<g.heights.length;i++){
    const affected=mapped[i*3],bits=mapped[i*3+1];
    if(!affected || (merge && !bits)) continue;
    const keep=solidAt(g,i) & (merge ? -1 : ~affected);
    if(!keep && !bits && !g.heights[i]) continue;
    putSolid(g,i,keep | bits);
    if(bits && Math.clz32(bits)<=Math.clz32(keep)) {
      const material=c.materials[mapped[i*3+2]];
      g.materials[i]=material === WATER_MATERIAL_INDEX ? SAND_MATERIAL_INDEX : material;
    }
  }
  return encodeEditedTerrain(data,g);
}
