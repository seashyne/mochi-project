import { beforeAll, describe, it, expect } from 'vitest';
import { initWasmPhysics } from '../src/engine/physics/wasmPhysics';
import { RigidBody, PhysicsWorld } from '../src/engine/physics';
import { generateTerrainBiome } from '../src/engine/terrain/generation/biomes';
import { sampleTerrainWorld } from '../src/engine/terrain/collision/sample';
import { decodeTerrainGrid, normalizeTerrainData, encodeTerrainGrid } from '../src/engine/terrain/data/codec';
import { DEFAULT_TERRAIN_BRUSH as brush, type TerrainData } from '../src/engine/terrain/types';
import type { StudioObject } from '../src/engine/studio/types';
import { volumeMesh } from '../src/engine/terrain/meshing/volume';
import { bitsBetween, solidAt } from '../src/engine/terrain/data/columns';
import { deleteVoxels, transformTerrain } from '../src/engine/terrain/regions/transform';
import { buildTerrainBodies } from '../src/engine/terrain/collision/bodies';
import { editTide } from '../src/engine/terrain/water/levels';
import { fillBand } from '../src/engine/terrain/regions/heightBand';
import { copyRegion, drainLayer } from '../src/engine/terrain/regions/operations';
import { applyTerrainBrush } from '../src/engine/terrain/brushes/sculpt';
import { parseManifestObjects } from '../src/engine/scene/sceneLoader';

const layer = (terrain:TerrainData):StudioObject=>({
  id:'hill',name:'Hill',type:'terrain',color:'#ffffff',position:{x:0,y:0,z:0},scale:{x:1,y:1,z:1},rotation:{x:0,y:0,z:0},terrain
});
const rect={x:0,z:0,width:12,depth:12};
const base={...generateTerrainBiome('flat',12,12),heights:'12*144',smooth:true};
beforeAll(async()=>{expect(await initWasmPhysics()).toBe(true);});
describe('Volumetric terrain',()=>{
  it('keeps arbitrary stacked passages after serialization, with ceilings and ground hits',()=>{
    const tunnel={...brush,tool:'cave' as const,shape:'box' as const,radius:5,strength:2};
    const first=applyTerrainBrush(base,6,6,{...tunnel,planeHeight:2});
    const second=applyTerrainBrush(first,6,6,{...tunnel,planeHeight:7});
    const obj=parseManifestObjects(JSON.stringify({objects:[layer(second)]}))[0];
    expect(obj.terrain?.cuts).toBe(second.cuts);
    expect(sampleTerrainWorld(obj,0,0,6).groundY).toBeCloseTo(4);
    expect(sampleTerrainWorld(obj,0,0,17).groundY).toBeCloseTo(14);
    expect(sampleTerrainWorld(obj,0,0).groundY).toBeCloseTo(24);
    const world=new PhysicsWorld();
    for(const b of buildTerrainBodies(obj))world.addBody(b);
    for(const use of [true,false]){
      world.useWasmBroadphase=use;
      expect(world.raycast({x:0,y:6,z:0},{x:0,y:1,z:0},20).point.y).toBeCloseTo(10);
      expect(world.raycast({x:0,y:17,z:0},{x:0,y:-1,z:0},20).point.y).toBeCloseTo(14);
    }
    expect(normalizeTerrainData({...second,cuts:'4294967296*144',tides:'900*144'})).toEqual(base);
  });
  it('matches the TS reference for isolated cells, caves, unequal dimensions and the top bit',()=>{
    for(const data of [base,{...generateTerrainBiome('cavern',13,27,1.5,1.25),smooth:true},
      {...base,heights:'32*144',cuts:'2147483646*144'},{...base,heights:'0*144'}]){
      const a=volumeMesh(data,'wasm'),b=volumeMesh(data,'ts');
      expect(a.offsets).toEqual(b.offsets);
      let delta=0;
      expect(a.vertices.length).toBe(b.vertices.length);
      for(let i=0;i<a.vertices.length;i++) delta=Math.max(delta,Math.abs(a.vertices[i]-b.vertices[i]));
      expect(delta).toBeLessThan(1e-5);
    }
  });
  it('uses the same smoothed surface for avatar support, placement and ray queries',()=>{
    const g=decodeTerrainGrid(base)!;
    for(let i=0;i<144;i++) g.heights[i]=Math.floor((i%12)/2)+3;
    const obj=layer({...encodeTerrainGrid(g),smooth:true});
    const world=new PhysicsWorld();
    const [ground]=buildTerrainBodies(obj);
    world.addBody(ground);
    const x=.4,y=sampleTerrainWorld(obj,x,0).groundY;
    expect(y).toBeGreaterThan(10);
    expect(y).toBeLessThan(12);
    expect(world.raycast({x,y:40,z:0},{x:0,y:-1,z:0},80).point.y).toBeCloseTo(y);
    const body=new RigidBody({id:'walker',type:'dynamic',shape:{type:'sphere',radius:.5},position:{x:7,y:20,z:0}});
    world.addBody(body);
    for(let n=0;n<160;n++)world.step(1/60);
    expect(body.position.y).toBeCloseTo(sampleTerrainWorld(obj,body.position.x,body.position.z).groundY+.5,1);
  });
  it('isolates water by selection and retains streaming, appearance and zero wave settings',()=>{
    const water={...base,waterLevel:15,waterGloss:.4,waterWaveSpeed:0,waterTint:'#227799'};
    const pond=editTide(water,{...rect,width:6},0);
    expect(sampleTerrainWorld(layer(pond),-4,1).waterY).toBeNull();
    expect(sampleTerrainWorld(layer(pond),4,1).waterY).toBe(30);
    expect(drainLayer(pond).tides).toBeUndefined();
    const saved=normalizeTerrainData({...pond,streaming:{enabled:true,loadRadius:2}});
    expect(saved?.streaming?.enabled).toBe(true);
    expect(saved?.waterWaveSpeed).toBe(0);
    expect(saved?.waterTint).toBe(water.waterTint);
  });
  it('rotates and scales a band around all three axes with an overlapping source',async()=>{
    const band={...brush,region:rect,bottom:4,top:9};
    const emptied=deleteVoxels(base,rect,band);
    const added=fillBand(emptied,band);
    expect(solidAt(decodeTerrainGrid(emptied)!,4)&bitsBetween(4,9)).toBe(0);
    expect(solidAt(decodeTerrainGrid(added)!,4)).toBe(4095);
    const clip={...copyRegion(base,rect)!,bottom:4,top:9};
    for(const angles of [[15,30,-20],[90,45,0],[0,0,0]] as [number,number,number][]){
      const b={...band,angles,yScale:.8,heightOffset:3};
      const actual=await transformTerrain(base,clip,b,false,rect,'wasm');
      expect(actual).toEqual(await transformTerrain(base,clip,b,false,rect,'ts'));
      expect(actual.cuts).toBeTruthy();
    }
  });
  it('keeps shared chunk boundaries fixed and preserves material colors after save',()=>{
    const palette=Array(11).fill('#ffff00');
    const data=normalizeTerrainData({...base,palette})!;
    expect(data.palette).toEqual(palette);
    const a=volumeMesh(data,'wasm',true).vertices;
    const b=volumeMesh(data,'ts',true).vertices;
    expect(a.length).toBe(b.length);
    for(let i=0;i<9;i++) expect(a[i]).toBeCloseTo(b[i],5);
    expect(Math.abs(a[0])).toBe(data.cellSize*data.width/2);
    expect([...a.slice(6,9)]).toEqual([1,1,0]);
    expect(volumeMesh(data,'wasm').vertices[0]).not.toBe(a[0]);
  });
  it('measures 64 x 64 volume meshing and transform including copies',async()=>{
    const data={...generateTerrainBiome('mountains',64,64),smooth:true};
    const region={x:0,z:0,width:64,depth:64};
    const clip=copyRegion(data,region)!;
    const b={...brush,region,angles:[0,33,0] as [number,number,number]};
    for(const path of ['wasm','ts'] as const){
      const mesh=()=>volumeMesh(data,path);
      const rotate=()=>transformTerrain(data,clip,b,true,undefined,path);
      for(let n=0;n<4;n++){mesh();await rotate();}
      const start=performance.now();
      for(let n=0;n<20;n++)mesh();
      const mid=performance.now();
      for(let n=0;n<20;n++)await rotate();
      console.log(path,'mesh, rotate ms',(mid-start)/20,(performance.now()-mid)/20);
      expect(mesh().vertices.length).toBeGreaterThan(0);
    }
  });
});
