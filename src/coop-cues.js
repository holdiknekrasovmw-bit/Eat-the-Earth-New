import * as T from 'three/webgpu';
import {V,clamp,fade,rng} from './lib.js';
import {biteTime} from './neighbor-sample.js';
import {palette} from './recipes.js';

// Release a few crumbs from the torn surface. One small batch per peer,
// reused across strokes. The emit point and gravity stay in world space
// even if the player turns to find the next bite.
function flecks(root){
  const mesh=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshStandardMaterial({roughness:.95}),9);
  mesh.name='Loose sponge';mesh.frustumCulled=false;mesh.receiveShadow=true;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  root.add(mesh);
  const bits=Array.from({length:mesh.count},()=>({speed:V()}));
  const p=new T.Object3D(),side=V(),origin=V(),up=V(),normal=V();
  let start,unit;
  function emit(b,n,vertical,scale,time){
    start=time;unit=scale;origin.copy(b.point);up.copy(vertical);normal.copy(n);
    side.crossVectors(n,up);
    if(side.lengthSq()<.01)side.set(1,0,0).applyQuaternion(root.quaternion);
    side.normalize();
    const colors=palette(b.key),rand=rng(749*b.n+51);
    for(const [i,v] of bits.entries()){
      v.speed.copy(n).multiplyScalar(rand.range(.19,.52))
        .addScaledVector(side,rand.range(-.56,.56)).addScaledVector(up,rand.range(.11,.72));
      v.size=rand.range(.0021,.0051)*clamp(b.amount,.73,1.46);
      v.delay=i*.005;
      mesh.setColorAt(i,colors[i%4===0?1:0]);
    }
    mesh.instanceColor.needsUpdate=true;mesh.visible=true;
  }
  function step(time){
    if(!mesh.visible)return;
    const age=time-start;
    if(age>.419){mesh.visible=false;return}
    mesh.quaternion.copy(root.quaternion).invert();
    mesh.position.subVectors(origin,root.position).applyQuaternion(mesh.quaternion).divideScalar(root.scale.x);
    mesh.scale.setScalar(unit/root.scale.x);
    for(const [i,v] of bits.entries()){
      const t=Math.max(0,age-v.delay);
      p.position.copy(normal).multiplyScalar(.009).addScaledVector(v.speed,t).addScaledVector(up,-4.905*t*t);
      p.rotation.set(i+16*t,23*t-i,i*.41+9*t);
      const r=Math.max(1e-7,v.size*fade(0,.009,t)*fade(.378,.197,t));
      p.scale.set(r,.82*r,1.17*r);p.updateMatrix();
      mesh.setMatrixAt(i,p.matrix);
    }
    mesh.instanceMatrix.needsUpdate=true;
  }
  function dispose(){mesh.geometry.dispose();mesh.material.dispose();mesh.dispose()}
  return {emit,step,dispose};
}

// Report moments crossed by the interpolated pose, once per stroke.
// Joining a game half-way through a chew mustn't replay its whole reach.
export function actorCues(peer,snap,time,camera,onCue){
  const {actor,stroke:b,unit}=peer;
  if(b&&!b.canceled){
    if(peer.cueId!==b.n){peer.cueId=b.n;peer.stage=0}
    const stage=b.k>=.53?3:b.u>=biteTime?2:b.u>=.548?1:0;
    if(stage>peer.stage){
      const {root,look}=actor;
      const normal=b.normal||V(0,0,-1).applyQuaternion(root.quaternion);
      const fire=type=>{
        if(!onCue)return;
        const point=type==='crunch'?actor.head.localToWorld(V(...look.mouth)):b.point.clone();
        onCue({type,id:root.userData.peerId,serial:b.serial,character:look.id,
          key:b.key,amount:b.amount,tool:snap.tool,point,normal:normal.clone(),unit,
          distance:camera.position.distanceTo(point)/unit});
      };
      const previous=peer.stage;peer.stage=stage;
      if(previous<1&&b.u<.666)fire('contact');
      if(previous<2&&stage>=2&&b.k<.26){
        fire('tear');
        if(peer.range<14&&b.k<.151){
          actor.flecks??=flecks(root);
          actor.flecks.emit(b,normal,peer.up,unit,time);
        }
      }
      if(stage===3&&b.k<.76)fire('crunch');
    }
  }
  actor.flecks?.step(time);
}
