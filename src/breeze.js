// One wind field, evaluated in metres for both the normal and shadow passes.
// World coordinates keep mirrored lots in agreement as a breeze moves along
// the street. Tree roots and the base of each blade of grass stay planted.
import * as T from 'three/webgpu';
import { uniform, renderGroup, sin, vec4, vec3, uv, vertexIndex, modelWorldMatrix, positionLocal } from 'three/tsl';
import {fade} from './scalar.js';
import {timings} from './gesture.js';

// Wind displaces the drawing, while the cutter and the fork work in the
// plant's rest pose. Ease that one plant into registration on approach.
// A lot shares a single draw for many crowns, each in its own contiguous
// vertex range. Never stop the other trees or upload the lot again.
function steadyPlant(){
  const free=new T.Vector3(0,0,1),pressed=new T.Vector3(0,0,0),spans=new Map();
  let plant=null,last=0,strength=1;
  function settle(b,time){
    const tag=!b?.aim&&!b?.cell&&!b?.bit?.rig&&b?.bit?.tag;
    if(tag&&(tag.kind==='tree'||tag.kind==='bush')){
      if(plant!==tag){
        plant=tag;spans.clear();
        for(const {mesh,start,end} of tag.regions){
          if(!mesh.material.positionNode)continue;
          const ix=mesh.geometry.index.array;
          let lo=Infinity,hi=-1;
          for(let i=start;i<end;i++){lo=Math.min(lo,ix[i]);hi=Math.max(hi,ix[i])}
          if(hi>=lo)spans.set(mesh,new T.Vector3(lo,hi,1));
        }
      }
      last=time;strength=1-fade(0,timings.touch,b.age);
    }else if(!plant)return;
    else if(time-last>=timings.touch){plant=null;spans.clear();return}
    // An interrupted reach lets the plant ease back into the breeze.
    const value=strength+(1-strength)*fade(0,timings.touch,time-last);
    for(const span of spans.values())span.z=value;
  }
  function range({object}){
    if(!spans.size)return free;
    const span=spans.get(object);
    if(span)return span;
    // The pressure patch is a child with its own compact draw indices.
    const parent=spans.get(object.parent);
    return parent?pressed.set(0,object.geometry.attributes.position.count,parent.z):free;
  }
  return {settle,range};
}

export function summerBreeze(scene,parcels){
  let time=0;
  const clock=uniform(0).setGroup(renderGroup).onRenderUpdate(({camera})=>camera.userData.treeTime??time);
  const strength=uniform(1);
  const hold=steadyPlant(),range=uniform(new T.Vector3()).onObjectUpdate(hold.range);
  const id=vertexIndex.toFloat();
  const localWind=id.greaterThanEqual(range.x).and(id.lessThanEqual(range.y)).select(range.z,1);
  const materials=new Map();
  const pos=modelWorldMatrix.mul(vec4(positionLocal,1)).xyz;
  const along=pos.x.mul(.82).add(pos.z.mul(.572));
  const cross=pos.x.mul(-.572).add(pos.z.mul(.82));
  const axis=vec3(.82,0,.572);
  const broad=sin(along.mul(.204).add(cross.mul(.065)).sub(clock.mul(.93)));
  const secondary=sin(along.mul(.342).sub(cross.mul(.125)).add(pos.y.mul(.19)).sub(clock.mul(1.49)));
  const ripple=sin(along.mul(.84).add(cross.mul(.414)).sub(pos.y.mul(.24)).sub(clock.mul(2.08)));
  const side=sin(along.mul(.14).add(cross.mul(.31)).sub(clock.mul(.78)));
  const h=positionLocal.y.sub(1.05).clamp(0,9.8);
  const reach=h.mul(h.mul(.00048).add(.004)).mul(strength);
  const bend=broad.mul(.70).add(secondary.mul(.22)).add(ripple.mul(.08));
  const sway=axis.mul(bend)
    .add(vec3(-.572,0,.82).mul(side.mul(.22)))
    .add(vec3(0,-.057,0).mul(secondary)).mul(reach);

  // Fine motion at the folded tips is kept smaller than the parent bough.
  const flutter=sin(along.mul(2.67).add(pos.y.mul(2.92)).sub(clock.mul(3.31)));
  const tip=uv().y.mul(2).fract();
  const rustle=vec3(.82,-.18,.544).mul(flutter.mul(.0051).add(ripple.mul(.0057))).mul(tip).mul(strength);
  const wave=pos.x.mul(.77).add(pos.z.mul(.56));
  const gust=sin(wave.mul(.71).sub(clock.mul(1.61))).mul(.25).add(.69);
  const stir=sin(wave.mul(3.4).add(pos.y.mul(3.1)).sub(clock.mul(4.1)));
  const grass=vec3(.82,-.18,.544).mul(sin(wave.sub(clock.mul(2.22))).mul(.56)
    .add(stir.mul(.26)).add(.4).mul(gust)).mul(positionLocal.y.max(0).mul(.15));

  function animated(source,kind){
    const key=source.id+' '+kind;
    if(materials.has(key))return materials.get(key);
    const material=new T.MeshLambertNodeMaterial({
      name:source.name,color:source.color,map:source.map,emissive:source.emissive,
      side:source.side,shadowSide:source.shadowSide,vertexColors:true,alphaTest:source.alphaTest
    });
    let wind=sway;
    if(kind==='grass')wind=grass;
    else if(kind==='ornamental')wind=rustle.mul(.58);
    else if(source.name==='Folded leaves')wind=sway.add(rustle);
    if(kind!=='grass')wind=wind.mul(localWind);
    // Local transforms of the merged meshes are rotations and reflections.
    const local=vec3(modelWorldMatrix[0].xyz.dot(wind),wind.y,modelWorldMatrix[2].xyz.dot(wind));
    material.positionNode=positionLocal.add(local);
    materials.set(key,material);
    return material;
  }

  const gardens=new Set(parcels);
  scene.traverse(obj=>{
    if(!obj.isMesh)return;
    const front=gardens.has(obj.parent);
    if(obj.userData.tree&&(front||obj.parent.name==='Briar Avenue park')){
      obj.material=animated(obj.material,'tree');
      obj.userData.sway=true;
      obj.geometry.boundingSphere.radius+=.12;
    }else if(front&&obj.material.name==='Folded leaves'){
      obj.material=animated(obj.material,'ornamental');
    }else if(obj.name==='Cut lawn'){
      obj.material=animated(obj.material,'grass');
    }
  });
  return {get time(){return time},strength,step(seconds){time=seconds},settle(b){hold.settle(b,time)}};
}
