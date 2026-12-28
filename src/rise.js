// Match the wider scene to the player's actual eyes. These transforms do
// not steer, zoom, move the feet, or add height. They also set the first
// playable pose when the wider detail becomes the active cutting mesh.
import * as T from 'three/webgpu';
import {getViewPosition,mix as blend,texture,uniform,uv,vec4} from 'three/tsl';
import {fade,V} from './lib.js';
import {detailLimit} from './growth.js';
import {sunlight} from './day.js';
import {valleyFrame} from './sphere-walk.js';

const base=valleyFrame(),normal=V(0,1,0).applyQuaternion(base);
const up=V(0,1,0),right=V(1,0,0);
const turn=new T.Quaternion(),tilt=new T.Quaternion();
const frame=new T.Quaternion(),local=V(),sun=V(),beam=V();

export function projection(source,dest){
  const {camera:c}=source,d=dest.camera;
  const {x,y,z}=c.position,yaw=c.rotation.y,pitch=c.rotation.x;
  const k=source.place.unit/dest.place.unit;
  const size=c.bodySize*k,low=source.nav.kneeling;
  let height;
  if(dest.world.orbit){
    // Use the very same tangent plane as the edible icing. The eye is
    // above the local footing, including when standing in a cut.
    const R=dest.world.orbit.radius;
    local.set(x*k,R,z*k).normalize().applyQuaternion(base);
    frame.setFromUnitVectors(normal,local).multiply(base);
    sun.copy(sunlight).applyQuaternion(frame);
    frame.multiply(turn.setFromAxisAngle(up,yaw)).normalize();
    height=Math.max(.13*size,(y-source.map.footing(x,z,yaw))*k);
    d.position.copy(local).multiplyScalar(R+height);
    d.up.copy(local);
    d.quaternion.copy(frame).multiply(tilt.setFromAxisAngle(right,pitch));
    dest.lights.hemi.position.copy(local);
    if(dest.lights.sun.position.distanceToSquared(beam.copy(sun).multiplyScalar(116))>.0001){
      dest.lights.sun.position.copy(beam);
      dest.lights.sun.shadow.needsUpdate=true;
    }
  }else{
    d.position.set(x*k,1.08+y*k,z*k);
    d.quaternion.copy(c.quaternion);
  }
  if(d.fov!==c.fov||d.aspect!==c.aspect){
    d.fov=c.fov;d.aspect=c.aspect;d.updateProjectionMatrix();
  }
  d.updateMatrixWorld(true);
  return {position:d.position,yaw,pitch,frame,height,light:sun,low,size,fov:c.fov};
}

// Draw the distant landscape BEFORE the hand and its depth test. There
// can only ever be one fork, one bite and one reticle in the finished
// image. Use measured surface depth to keep near branches and roofs in
// front of the new horizon even as the player turns or looks straight up.
export function surroundings(renderer,camera,depth,localColor,place){
  if(place.index===2)return null;
  const street=place.index===0;
  const target=new T.RenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  const params=uniform(new T.Vector4(0,4,0,2.7));
  const screen=uniform(new T.Vector2(1,1));
  const projection=uniform(camera.projectionMatrixInverse);
  const matrix=uniform(camera.matrixWorld);
  const view=getViewPosition(uv(),depth.r,projection);
  const p=matrix.mul(vec4(view,1)).xyz;
  const extent=street?p.x.abs().div(60).max(p.z.abs().div(90)):p.xz.length().div(96);
  const dist=view.length();
  const edge=extent.max(dist.div(245));
  const beyond=edge.sub(params.y).smoothstep(-.054,.067);
  const outer=beyond.mul(params.x);
  // As the player grows, switch the farthest parts to the surveyed
  // surface first. Depth is relative to the reach of this fork. Reserve
  // the area being cut for the live mesh and hide the difference in
  // tessellation under the ordinary return of the fork.
  const radial=uv().sub(.5).mul(screen.x).length();
  const distance=dist.mul(screen.y);
  const cue=distance.sub(.53).clamp(-.4,1.42).mul(.81).add(radial);
  const remote=cue.sub(params.w).smoothstep(-.147,.147);
  const protect=radial.smoothstep(.108,.254).oneMinus().mul(distance.smoothstep(.65,.81).oneMinus());
  const combined=outer.max(remote).mul(protect.oneMinus());
  const mask=combined.add(combined.oneMinus().mul(params.z));
  const rgb=blend(localColor,texture(target.texture).rgb,mask);
  const dims=new T.Vector2();
  function paint(wider,close,surveyed){
    const s=camera.bodySize;
    const sky=street?fade(9,22,s):fade(21,63,s);
    if(!wider||!sky){params.value.set(0,4,0,5);return}
    // From the outside in, the distant mountains give way to real fields,
    // then the coastline. The last few metres retain the local cut mesh.
    const area=street?fade(10,39,s):fade(23,detailLimit*.93,s);
    const edge=(street?.966:.875)+(1-area)*1.61;
    const zone=surveyed?fade(street?57:48,detailLimit,s):0;
    const threshold=2.35-2.89*zone;
    screen.value.set(1,1/s);
    params.value.set(sky,edge,close,threshold);
    const prev=renderer.getRenderTarget();
    renderer.getDrawingBufferSize(dims);
    try{
      target.setSize(dims.x,dims.y);
      renderer.setRenderTarget(target);
      wider.landscape();
    }finally{renderer.setRenderTarget(prev)}
  }
  function suspend(){params.value.set(0,4,0,5);target.setSize(1,1)}
  return {rgb,paint,suspend,get state(){return params.value.toArray()}};
}
