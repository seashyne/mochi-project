import { MathUtils, Object3D, Euler, Vector3, type Scene, type Camera } from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import type { TerrainBrush, TerrainData } from '../../terrain/types';
import { clampRect } from '../../terrain/regions/bounds';

const live = new WeakMap<Scene,RegionHandles>();
export function bindRegionHandles(scene:Scene,camera:Camera,canvas:HTMLCanvasElement) {
  live.set(scene,new RegionHandles(scene,camera,canvas));
}
export function regionBusy(scene:Scene|null) {
  const c=scene && live.get(scene)?.control;
  return !!(c?.dragging || c?.axis && c.object);
}
export function regionHandles(scene:Scene|null) {return scene ? live.get(scene) : undefined;}

/** A proxy transform drives the preview. No live terrain writes while dragging. */
class RegionHandles {
  readonly control:TransformControls;
  readonly proxy=new Object3D();
  private commit?:()=>void;
  constructor(private scene:Scene,camera:Camera,canvas:HTMLCanvasElement){
    this.control=new TransformControls(camera,canvas);
    this.control.setSize(.8);
    this.control.enabled=false;
    this.control.addEventListener('objectChange',()=>this.commit?.());
    const helper=this.control.getHelper();
    helper.userData.studioHelper=true;
    this.proxy.userData.studioHelper=true;
    this.proxy.name='TerrainTransformTarget';
    scene.add(this.proxy,helper);
  }
  clear(){
    this.control.detach();
    this.control.enabled=false;
    this.commit=undefined;
  }
  dispose(){
    this.clear();
    this.scene.remove(this.proxy,this.control.getHelper());
    this.control.dispose();
    live.delete(this.scene);
  }
  sync(root:Object3D,data:TerrainData,b:TerrainBrush,centre:Vector3,height:number) {
    if(b.mode!=='transform') return this.clear();
    const control=this.control;
    if(control.dragging) return;
    const rect=clampRect(data,b.region);
    const radians=(b.angles ?? [0,0,0]).map(MathUtils.degToRad);
    this.proxy.position.copy(centre).applyMatrix4(root.matrixWorld);
    this.proxy.quaternion.setFromEuler(new Euler(radians[0],radians[1],radians[2]));
    this.proxy.quaternion.premultiply(root.getWorldQuaternion(this.proxy.quaternion.clone()));
    this.proxy.scale.set(1,1,1);
    this.proxy.updateMatrixWorld();
    control.enabled=true;
    if(!control.object) control.attach(this.proxy);
    control.setMode(b.handle ?? 'translate');
    control.setRotationSnap(b.snapAngle===0 ? null : MathUtils.degToRad(b.snapAngle ?? 15));
    control.setSpace('local');
    const unit=data.cellSize;
    this.commit=()=>{
      const p=root.worldToLocal(this.proxy.position.clone());
      const q=root.getWorldQuaternion(this.proxy.quaternion.clone()).invert().multiply(this.proxy.quaternion);
      const r=new Euler().setFromQuaternion(q);
      const scale=this.proxy.scale;
      const width=Math.max(1,Math.min(data.width,Math.round(rect.width*Math.abs(scale.x))));
      const depth=Math.max(1,Math.min(data.depth,Math.round(rect.depth*Math.abs(scale.z))));
      const x=Math.max(0,Math.min(data.width-width,Math.round(p.x/unit+(data.width-width)/2)));
      const z=Math.max(0,Math.min(data.depth-depth,Math.round(p.z/unit+(data.depth-depth)/2)));
      const heightOffset=Math.min(32,Math.max(-32,Math.round(p.y/data.voxelHeight-height)));
      b.onPick?.({region:{x,z,width,depth},angles:[r.x,r.y,r.z].map(v=>Math.round(MathUtils.radToDeg(v))) as [number,number,number],
        heightOffset,yScale:Math.max(.1,Math.min(4,Math.round((b.yScale??1)*Math.abs(scale.y)*10)/10))});
    };
  }
}
