import { Box3, Matrix4, Euler, Ray, Triangle, Vector3 as V } from 'three';
import { RigidBody } from '../../physics/body';
import type { PhysicsVec3 as Vec, RaycastHit } from '../../physics/types';
import { volumeMesh } from '../meshing/volume';
import type { StudioObject } from '../../studio/types';

function vec(p: Vec) { return new V(p.x,p.y,p.z); }
function xyz(v: V) { return { x:v.x, y:v.y, z:v.z }; }

/** Only visit faces owned by cells near the query, including the one-cell smoothing halo. */
class TerrainSurface {
  readonly box: Box3;
  readonly inverse: Matrix4;
  readonly world: Matrix4;
  readonly mesh;
  constructor(obj: StudioObject) {
    this.mesh = volumeMesh(obj.terrain!);
    const r = obj.rotation;
    this.world = new Matrix4().makeRotationFromEuler(new Euler(r?.x ?? 0,r?.y ?? 0,r?.z ?? 0))
      .scale(vec(obj.scale ?? {x:1,y:1,z:1})).setPosition(vec(obj.position));
    this.inverse = this.world.clone().invert();
    const {width,depth,cellSize,voxelHeight}=this.mesh.data;
    const x=width*cellSize/2,z=depth*cellSize/2;
    this.box = new Box3(new V(-x,0,-z),new V(x,32*voxelHeight,z)).applyMatrix4(this.world);
  }
  visit(area: Box3, fn: (t: Triangle)=>void) {
    if (!area.intersectsBox(this.box)) return;
    const {min,max} = area.intersect(this.box).applyMatrix4(this.inverse);
    const {offsets,vertices:v,data:{width,depth,cellSize}} = this.mesh;
    const x0 = Math.max(0,Math.floor(min.x/cellSize+width/2)-1);
    const x1 = Math.min(width,Math.floor(max.x/cellSize+width/2)+2);
    const z0 = Math.max(0,Math.floor(min.z/cellSize+depth/2)-1);
    const z1 = Math.min(depth,Math.floor(max.z/cellSize+depth/2)+2);
    const tri = new Triangle();
    for (let z=z0;z<z1;z++) {
      const end=offsets[z*width+x1]*54;
      for(let i=offsets[z*width+x0]*54;i<end;i+=27) {
        if ((v[i+1]<min.y && v[i+10]<min.y && v[i+19]<min.y) ||
            (v[i+1]>max.y && v[i+10]>max.y && v[i+19]>max.y)) continue;
        tri.a.fromArray(v,i).applyMatrix4(this.world);
        tri.b.fromArray(v,i+9).applyMatrix4(this.world);
        tri.c.fromArray(v,i+18).applyMatrix4(this.world);
        fn(tri);
      }
    }
  }
  ray(origin: Vec,dir: Vec,max: number,id: string,upOnly=false): RaycastHit | null {
    const ray=new Ray(vec(origin),vec(dir));
    const limit = this.box.distanceToPoint(ray.origin)+this.box.getSize(new V()).length()+1;
    const point=new V(), normal=new V();
    let best: RaycastHit | null = null;
    const area=new Box3().setFromPoints([ray.origin,ray.at(Math.min(limit,max),new V())]);
    this.visit(area,t=>{
      if (!ray.intersectTriangle(t.a,t.b,t.c,false,point)) return;
      const distance = point.distanceTo(ray.origin);
      if (distance>max || (best && distance>=best.distance)) return;
      t.getNormal(normal);
      if (upOnly && normal.y<=0) return;
      best={hit:true,bodyId:id,point:xyz(point),distance,normal:xyz(normal)};
    });
    return best;
  }
}

const cached = new WeakMap<StudioObject, { key:string; surface:TerrainSurface }>();
function surfaceOf(obj:StudioObject) {
  const key=JSON.stringify([obj.position,obj.rotation,obj.scale]);
  const old=cached.get(obj);
  if(old?.key===key && old.surface.mesh.data===obj.terrain) return old.surface;
  const surface=new TerrainSurface(obj);
  cached.set(obj,{key,surface});
  return surface;
}

export function surfaceHeight(obj:StudioObject,x:number,z:number,from?:number) {
  const s=surfaceOf(obj);
  const start=from ?? s.box.max.y+1;
  return s.ray({x,y:start,z},{x:0,y:-1,z:0},start-s.box.min.y+1,obj.id,true)?.point.y;
}

export function terrainCollider(obj:StudioObject): RigidBody[] {
  const s=surfaceOf(obj);
  if(!s.mesh.vertices.length) return [];
  const ground=new RigidBody({
    id:'terrain_'+obj.id+'_surface',type:'static',position:xyz(s.box.getCenter(new V())),
    shape:{type:'box',halfExtents:xyz(s.box.getSize(new V()).multiplyScalar(.5))},
    userData:{terrain:true,ownerId:obj.id},canQuery:obj.canQuery,canTouch:obj.canTouch,
    isPassThrough:obj.canCollide===false
  });
  const resolve=(a:RigidBody,b:RigidBody,time:number)=>{
    const moving=a===ground ? b : a;
    if(moving.surface) return null;
    const p=vec(moving.position),v=vec(moving.velocity);
    const {min,max}=moving.getAABB();
    const half=vec(max).sub(vec(min)).multiplyScalar(.5);
    const area=new Box3(vec(min),vec(max));
    if(time) area.union(area.clone().translate(v.clone().multiplyScalar(time)));
    let best:{normal:Vec; depth:number; contactPoint:Vec; time:number}|undefined;
    const q=new V(),n=new V(),centre=new V();
    s.visit(area,t=>{
      t.getNormal(n);
      if(n.lengthSq()<.5) return;
      const h=moving.shape.type==='sphere' ? moving.shape.radius :
        Math.abs(n.x)*half.x+Math.abs(n.z)*half.z+Math.abs(n.y)*half.y;
      const dist=centre.copy(p).sub(t.a).dot(n);
      if(dist < -1e-5) return;
      const speed=-v.dot(n);
      const at=time ? (dist-h)/speed : 0;
      if(time && (speed<=0 || !(at>=0 && at<=time))) return;
      centre.copy(p).addScaledVector(v,at);
      t.closestPointToPoint(centre,q);
      const delta=centre.sub(q);
      let depth=h-dist;
      if (moving.shape.type==='sphere') {
        const length=delta.length();
        depth=h-length;
        if(length>1e-6) n.copy(delta).divideScalar(length);
      } else if(Math.abs(delta.x)>half.x+1e-5 || Math.abs(delta.z)>half.z+1e-5 ||
        Math.abs(delta.y)>half.y+1e-5) return;
      if(depth < -1e-5 || (best && (time ? at>=best.time : depth<=best.depth))) return;
      if(moving===a) n.negate();
      best={normal:xyz(n),depth:Math.max(0,depth),contactPoint:xyz(q),time:at};
    });
    return best;
  };
  ground.surface={
    ray:(p,d,max)=>s.ray(p,d,max,ground.id),
    cast:(a,b,dt)=>resolve(a,b,dt) ?? null,
    contact:(a,b)=>{
      const hit=resolve(a,b,0);
      return hit ? {bodyA:a,bodyB:b,...hit} : null;
    }
  };
  return [ground];
}
