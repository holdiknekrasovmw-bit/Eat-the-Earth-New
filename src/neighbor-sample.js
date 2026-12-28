import * as T from 'three/webgpu';
import {group,V,fade,shade} from './lib.js';
import {plan} from './portions.js';
import {carve} from './carve.js';
import {palette,pastry} from './recipes.js';
import {hollow,disposePayload} from './scoop.js';
import {track} from './neighbor-motion.js';

// The mailbox is an independent copy of a batched street prop. Run the
// same solid cut as the live game and carry its actual vertices. Nothing
// writes to the original street, navigation mesh, ledger or saved route.
const addresses={
  hal: [3,-272,917,729],nia:[0,-153,956,695],
  mack:[2,-175,996,720],dot:[1,-184,795,609]
};
const up=V(0,1,0);
const turn=.023;
const edge=V(-.086,1.114+Math.sqrt(.134**2-.086**2),.124);
const surface=V(edge.x,edge.y-1.114,0).normalize();
const lean=track([[0,0],[.142,.192],[.356,.776],[.546,.98],[.601,1],[.699,.879],[.844,.422],[1,0]]);
const aimAt=track([[0,0],[.121,.301],[.311,.835],[.504,.983],[.61,1],[.757,.889],[.885,.65],[1,.457]]);
// A forward stroke in the actor's frame. The working edge descends
// first, cuts into the skin, slides under the sponge and rolls level.
// The handle stays behind the blade until the bite has cleared the rim.
const easeIn=track([[0,0],[.145,.25],[.314,.816],[.419,1]]);
const forward=track([[0,-214],[.161,-176],[.322,-99],[.47,-44],
  [.531,-21],[.59,0],[.665,17],[.75,11],[.952,0]]);
const vertical=track([[0,204],[.143,190],[.317,111],[.442,53],
  [.527,17],[.59,0]]);
const spread=track([[0,-26],[.159,-33],[.337,-45],[.476,-33],
  [.551,-12],[.59,0],[.674,11],[.899,0]]);
const pitch=track([[0,.214],[.137,.074],[.332,-.314],[.467,-.49],[.521,-.481],
  [.59,-.422],[.689,-.162],[.778,.019],[.912,.099],[1,.098]]);
const swivel=track([[0,.587],[.292,.608],[.447,.68],[.59,.756],
  [.691,.81],[.788,.83],[1,.847]]);
function incline(yaw,elevation){
  const stem=V(Math.sin(yaw)*Math.cos(elevation),Math.sin(elevation),Math.cos(yaw)*Math.cos(elevation));
  const across=V().crossVectors(stem,up).normalize();
  const crown=V().crossVectors(across,stem);
  const q=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(across,stem,crown));
  return {stem,q};
}
export const biteTime=.59;
export const pickupSeconds=1.64;

export function sampleSpot(id){
  const [address,x,y,z]=addresses[id];
  const scale=y/edge.y;
  const point=V(x,y,z);
  const n=surface.clone().applyAxisAngle(up,turn);
  const {stem,q}=incline(swivel(biteTime),pitch(biteTime));
  // Bury the tine tips beyond the center so the piece rests on the blade.
  const tip=point.clone().addScaledVector(n,-17).addScaledVector(stem,13);
  const frame=new T.Quaternion().setFromAxisAngle(up,turn);
  const origin=point.clone().sub(edge.clone().multiplyScalar(scale).applyQuaternion(frame));
  return {address,origin,point,n,q,tip,scale,frame};
}
export function pickupAt(spot,u){
  const {q}=incline(swivel(u),pitch(u));
  const target=V(spread(u),vertical(u),forward(u)).add(spot.tip);
  return {spot,u,seconds:pickupSeconds,lean:lean(u),watch:aimAt(u),amount:easeIn(u),
    rotate:fade(.008,.394,u),target,q,cut:u>=biteTime};
}

// The flecks leave the broken edge along its normal. Solve in seconds
// from the cut, so a replay or a slow frame never hangs one in the air.
function crumbs(frame,source,spot){
  const flecks=[
    [.012,.048,.57,.19,.17,.0033,0],[.016,.031,.42,.48,-.29,.0049,1],
    [.027,.004,.58,.77,.07,.0041,2],[.044,-.007,.34,.24,-.17,.0025,0],
    [.061,.029,.77,.33,-.41,.0036,0],[.066,.013,.43,.6,.31,.0028,1],
    [.074,-.014,.59,.35,-.073,.0021,2]
  ];
  const dust=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),
    new T.MeshStandardMaterial({roughness:.89}),flecks.length);
  const tones=palette(source.key);
  for(const [i,v] of flecks.entries())dust.setColorAt(i,tones[v[6]]);
  dust.frustumCulled=false;dust.receiveShadow=true;dust.layers.enable(4);
  dust.name='Falling crumbs';frame.add(dust);
  const p=new T.Object3D();
  const unit=1000/spot.scale;
  return u=>{
    const age=(u-biteTime)*pickupSeconds;
    dust.visible=age>=0&&age<.448;
    if(!dust.visible)return;
    for(const [i,[delay,offset,dx,dy,dz,r]] of flecks.entries()){
      const t=age-delay;
      p.position.copy(edge).addScaledVector(surface,.011);
      p.position.x+=unit*dx*t;
      p.position.y+=unit*t*(dy-4.905*t);
      p.position.z+=offset+unit*dz*t;
      p.rotation.set(16*t,i+21*t,i-10*t);
      const size=t<=0?.000001:unit*r*fade(.366,.21,t);
      p.scale.set(size,size*.79,size*1.21);
      p.updateMatrix();
      dust.setMatrixAt(i,p.matrix);
    }
    dust.instanceMatrix.needsUpdate=true;
  };
}

export function samples(world,actors){
  const boxes=new Map();
  world.street.updateWorldMatrix(true,true);
  world.street.traverse(o=>{
    for(const {tag} of o.regions||[])if(tag.kind==='mailbox'&&tag.index!==undefined)
      boxes.set(tag.index,tag);
  });
  const mounts=new Map();
  function prepare(actor){
    const spot=sampleSpot(actor.look.id);
    const tag={...boxes.get(spot.address),blocks:[],carved:false};
    plan(tag);carve(tag);
    const source=tag.parts[0];
    // On the opposite side of the road the lot's negative X scale
    // also undoes the mirrored address. Here the prop stands alone.
    if(tag.frame.determinant()<0){
      for(const {geometry:g} of source.root.children){
        if(g.index.count!==6||g.boundingBox.min.z<.39)continue;
        const uv=g.attributes.uv;
        for(let i=0;i<uv.count;i++)uv.setX(i,1-uv.getX(i));
      }
    }
    const frame=group(actor.root);frame.name='Tasting spot';
    frame.position.copy(spot.origin).multiplyScalar(.001);
    frame.quaternion.copy(spot.frame);
    frame.scale.setScalar(spot.scale*.001);
    frame.add(source.root);
    shade(frame,0,.004,-.217,.64,.76,.52);
    const parcel=group(actor.tool.mount);
    // Balance the actor's own hand size. The source and forkful now
    // occupy precisely the same frame on the last frame of contact.
    parcel.quaternion.copy(spot.q).invert().multiply(spot.frame);
    const attach=V().subVectors(spot.origin,spot.tip).applyQuaternion(spot.q.clone().invert());
    const target=attach.clone().divideScalar(spot.scale).applyQuaternion(parcel.quaternion.clone().invert());
    return {spot,source,frame,parcel,target,actor,scatter:crumbs(frame,source,spot)};
  }
  function update(o,id){
    if(o.item===id)return;
    if(o.portion){
      disposePayload(o.portion);
      for(const p of o.rest)disposePayload(p);
    }
    const {source,parcel,frame,spot,target}=o;
    const stroke={tool:id,biteScale:36/(spot.scale*.0445),press:.82,rake:.265,cant:.096};
    const result=hollow(source,edge,surface,V(0,0,-1),9715+spot.address,pastry(source.key),stroke);
    o.portion=result.bit;
    o.rest=result.parts;
    for(const p of o.rest)frame.add(p.root);
    const part=o.portion.root;
    parcel.add(part);
    part.position.copy(target);
    o.item=id;
    for(const group of [part,frame])group.traverse(o=>{if(o.isMesh)o.layers.enable(4)});
  }
  function hide(){
    for(const {frame,parcel} of mounts.values())frame.visible=parcel.visible=false;
  }
  function present(index,u,k,eating){
    const actor=actors[index];
    if(!mounts.has(index))mounts.set(index,prepare(actor));
    const o=mounts.get(index),{frame,parcel,source,spot}=o;
    // Keep the opening left by the last cut while inspecting another
    // utensil. Replace the source and cut together on a fresh take.
    if(eating||!o.item)update(o,actor.tool.fork.item.id);
    const pose=pickupAt(spot,u);
    frame.visible=true;
    o.scatter(u);
    source.root.visible=!pose.cut;
    for(const p of o.rest)p.root.visible=pose.cut;
    const amount=fade(.57,.496,k);
    parcel.visible=pose.cut&&amount>0;
    // Slide the last soft edge off the utensil into the mouth. The
    // original cut remains rigid throughout the whole lift and turn.
    const off=(1-amount)/actor.look.mitt;
    parcel.position.set(0,14*off,6*off);
    parcel.scale.setScalar(spot.scale/actor.look.mitt*Math.max(amount,.0001));
    return pose;
  }
  return {present,hide,mounts};
}
