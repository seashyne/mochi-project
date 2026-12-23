import { TERRAIN_MATERIALS, type TerrainData, type TerrainBrush } from './advancedTypes';
import { type TerrainGrid, decodeTerrainGrid, encodeTerrainGrid } from './terrainCodec';
import { bitsBetween, putSolid, seaAt, solidAt } from './terrainVolumeData';
import { clampRect } from './terrainRegions';
import type { TerrainRect } from './terrainBrushOptions';

export function editTide(data:TerrainData,region:TerrainRect|undefined,level?:number) {
  const g=decodeTerrainGrid(data);
  if(!g) return data;
  const r=clampRect(data,region);
  const tide=g.tides ??= new Uint32Array(g.heights.length);
  for(let z=r.z;z<r.z+r.depth;z++){
    const i=z*g.width+r.x;
    tide.fill(level==null ? 0 : 1+Math.round(level*10),i,i+r.width);
    if(level!=null) for(let j=i;j<i+r.width;j++) if(g.materials[j]===6) putSolid(g,j,solidAt(g,j));
  }
  return { ...data, tides:undefined, ...encodeTerrainGrid(g) };
}

export function fillBand(data:TerrainData,b:TerrainBrush) {
  const g=decodeTerrainGrid(data);
  if(!g) return data;
  const r=clampRect(g,b.region);
  if(b.material==='water') return editTide(data,r,b.top ?? 32);
  const solid=bitsBetween(b.bottom ?? 0,b.top ?? 32);
  for(let z=r.z;z<r.z+r.depth;z++) for(let x=r.x;x<r.x+r.width;x++) {
    const i=z*g.width+x;
    if(b.source && TERRAIN_MATERIALS[g.materials[i]]!==b.source) continue;
    putSolid(g,i,solidAt(g,i)|solid);
    g.materials[i]=TERRAIN_MATERIALS.indexOf(b.material);
  }
  return {...data,cuts:undefined,caveFloors:undefined,caveCeilings:undefined,...encodeTerrainGrid(g)};
}

export function carveTunnels(data:TerrainData,seed:number) {
  const g=decodeTerrainGrid(data);
  if(!g) return data;
  // Intersect two meandering tunnels at different elevations, including exposed entrances.
  for(let z=0;z<g.depth;z++) for(let x=0;x<g.width;x++) {
    const i=z*g.width+x;
    let mask=solidAt(g,i);
    if(g.heights[i]<2) continue;
    const a=z-g.depth*(.47+.13*Math.sin(x*.27+seed));
    const b=x-g.width*(.57+.1*Math.cos(z*.34+seed));
    if(Math.abs(a)<2.2) mask&=~bitsBetween(1,Math.abs(a)<1.5?4:3);
    if(Math.abs(b)<1.8) mask&=~bitsBetween(5,8);
    if(mask!==solidAt(g,i)) putSolid(g,i,mask);
  }
  return {...data,cuts:undefined,caveFloors:undefined,caveCeilings:undefined,...encodeTerrainGrid(g)};
}

export function editVolumeBrush(g:TerrainGrid,x:number,z:number,b:TerrainBrush) {
  const r=Math.min(32,Math.max(1,b.radius));
  const tunnel=b.tool==='cave';
  const amount=Math.max(1,Math.min(8,b.strength));
  const height=tunnel ? b.planeHeight ?? 1 : b.hitY ?? g.heights[z*g.width+x];
  const pitch=Math.tan((b.planePitch ?? 0)*Math.PI/180);
  for(let row=Math.max(0,z-r);row<=Math.min(g.depth-1,z+r);row++){
    for(let col=Math.max(0,x-r);col<=Math.min(g.width-1,x+r);col++){
      const i=row*g.width+col;
      const dist=(col-x)**2+(row-z)**2;
      if(b.shape!=='box' && dist>r*r) continue;
      if(b.ignoreWater && (g.materials[i]===6 || seaAt(g,i)>g.heights[i])) continue;
      const fall=b.shape==='box'||b.shape==='cylinder' ? 1 : Math.sqrt(1-dist/(r*r));
      if(!fall) continue;
      const y=Math.round(height+(b.plane==='manual' ? (row-z)*pitch*g.cellSize/g.voxelHeight : 0));
      const half=Math.max(1,Math.round(fall*amount));
      let mask=solidAt(g,i);
      if(tunnel) {
        const end=Math.min(32,y+Math.max(2,half+1));
        mask&=~bitsBetween(y,end);
      } else {
        const shape=bitsBetween(y-half,y+half);
        mask=b.tool==='lower'||b.tool==='erase'? mask&~shape : mask|shape;
      }
      putSolid(g,i,mask);
      if(b.tool==='raise' && b.tint && b.material!=='water') g.materials[i]=TERRAIN_MATERIALS.indexOf(b.material);
    }
  }
}
