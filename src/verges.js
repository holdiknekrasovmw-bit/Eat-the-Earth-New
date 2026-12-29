import * as T from 'three/webgpu';
import {V,rng,half,fade,tint} from './lib.js';
import {G,crossZ,courtEntry,halfX} from './plan.js';
import {grassCover,lawnDetail} from './ground-grass.js';

// The cross streets have a narrow lawn on either side of the road.
// Reuse the front gardens' blade buffers, wind and material. Divide the
// long runs into short draws with independent bounds and blade counts.
export function streetVerges(scene,lawn){
  const source=lawn.geometry,fields=[],r=rng(5819);
  if(!source.boundingBox)source.computeBoundingBox();
  const {min,max}=source.boundingBox;
  const span=2*Math.max(-min.x,max.x,-min.z,max.z);
  const mat=new T.Matrix4(),up=V(0,1,0),rotation=new T.Quaternion();
  function strip(sign,side,start,end,inner,outer,y){
    const verge={y};
    const pieces=Math.ceil((end-start)/14);
    const length=(end-start)/pieces;
    const n=Math.ceil(length/1.28);
    // Allow 3 cm for moving tips at each paved edge. Interior patches
    // can overlap a little, just like the tufts around the houses.
    const depth=(outer-inner-.06)/(1+span),width=length/(n-1+span);
    for(let k=0;k<pieces;k++){
      const field=new T.BufferGeometry();
      for(const [name,data] of Object.entries(source.attributes))field.setAttribute(name,data);
      field.setIndex(source.index);
      field.boundingBox=source.boundingBox.clone();
      const blades=new T.InstancedMesh(field,lawn.material,n*2);
      for(let i=0;i<n*2;i++){
        const turn=r.int(0,3);
        const x=start+k*length+width*(Math.floor(i/2)+span*.5);
        const z=(inner+outer)*.5+(i%2-.5)*depth;
        const scale=V(turn%2?depth:width,r.range(.73,1.12),turn%2?width:depth);
        rotation.setFromAxisAngle(up,turn*half);
        blades.setMatrixAt(i,mat.compose(V(x*sign,-.001,z*side),rotation,scale));
        blades.setColorAt(i,tint(0xffffff,r.range(.91,1.04)));
      }
      blades.name='Cut lawn';blades.userData.verge=verge;
      // Wind bends each blade according to height above its own roots.
      blades.position.y=y;
      blades.receiveShadow=true;
      blades.computeBoundingBox();
      // Street coordinates are absolute. A sphere would project the
      // whole length of a verge upwards into the sky when looking away.
      const box=blades.boundingBox.clone().translate(blades.position).expandByScalar(.03);
      blades.intersectsFrustum=f=>field.drawRange.count>0&&f.intersectsBox(box);
      fields.push({box,field});
      scene.add(blades);
    }
  }
  const {cx,halfRoad,bend}=courtEntry,returnRadius=halfRoad+bend;
  for(const side of [-1,1])for(const sign of [-1,1]){
    const runs=sign===side?[[8,cx-returnRadius],[cx+returnRadius,halfX]]:[[8,halfX]];
    for(const [a,b] of runs)strip(sign,side,a+.03,b-.03,40.15,42.22,G-.018);
    strip(sign,side,.03,halfX-.03,crossZ+4.30,crossZ+6.29,G-.006);
  }
  function detail(pos,density=1){
    for(const {box,field} of fields){
      const d=box.distanceToPoint(pos);
      const fraction=.9*fade(25,7,d)+.1*fade(43,21,d);
      lawnDetail(field,fraction*density);
    }
  }
  detail(V());
  return detail;
}

// WebGPU uploads a whole mask on an edit. Keep each front garden in its
// own texture on the original grid and each narrow verge in its own strip.
export function streetGrassCover(objects,heightAt){
  const gardens=[],grid=new T.Box3(),strips=new Map();
  for(const o of objects){
    const v=o.userData.verge;
    if(!v){
      const box=new T.Box3().expandByObject(o);
      grid.union(box);
      // These plots are fixed. Include the full sweep of the breeze.
      box.expandByScalar(.04);
      o.intersectsFrustum=f=>f.intersectsBox(box);
      gardens.push(o);
      continue;
    }
    if(!strips.has(v))strips.set(v,[]);
    strips.get(v).push(o);
  }
  const covers=gardens.map(o=>grassCover([o],heightAt,grid));
  for(const [v,row] of strips)covers.push(grassCover(row,()=>v.y));
  return {
    cut(tool){
      const restore=covers.map(c=>c.cut(tool));
      return ()=>{for(const undo of restore)undo()};
    },
    reset(){for(const c of covers)c.reset()}
  };
}
