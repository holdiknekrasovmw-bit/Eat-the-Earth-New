// Each player sends a compact position on the sphere and the state of
// their actual utensil. The moving meshes belong to the receiving scene.
// A remote character is never part of collision, picking or saved cuts.
import * as T from 'three/webgpu';
import {V,group,shade,clamp,mix,fade} from './lib.js';
import {center,R} from './earth-space.js';
import {upright} from './growth.js';
import {timings} from './gesture.js';
import {toolById} from './cutlery.js';
import {sunlight} from './day.js';
import {palette,keys} from './recipes.js';
import {makeNeighbor} from './neighbor-rig.js';
import {neighbors,neighborFor} from './neighbors.js';
import {motion} from './neighbor-motion.js';
import {biteTime,sampleSpot,pickupAt} from './neighbor-sample.js';
import {contactDye} from './figure-contact.js';
import {actorCues} from './coop-cues.js';
import {portraitLight} from './neighbor-light.js';

const Y=V(0,1,0),X=V(1,0,0),turnAround=new T.Quaternion(0,1,0,0);
const overhead=V(.178,.881,.439).normalize();
const quant=x=>Math.round(x*10000)/10000;
const damp=(from,to,rate,dt)=>mix(from,to,1-Math.exp(-rate*dt));
function short(a,n){
  if(!Array.isArray(a)||a.length!==n)return false;
  for(let j=0;j<n;j++)if(!Number.isFinite(a[j]))return false;
  return true;
}
const validPoint=p=>[p.x,p.y,p.z].every(n=>Number.isFinite(n)&&Math.abs(n)<3*R);

// Take one measurement after the tear. Use the actual food's rest
// vertices and its final orientation on the metal. A thin heel or a
// bite caught by just one tine should keep that silhouette on a peer.
// Send four percentages instead of sending meshes or live flex frames.
function measure(b){
  const root=b.bit?.root,lift=root?.parent;
  if(!lift)return;
  const frame=new T.Matrix4().compose(b.cradle?.offset||V(),b.cradle?.end||lift.quaternion,lift.scale);
  const box=new T.Box3(),p=V();
  for(const m of root.children){
    const a=m.geometry.attributes,v=a.cakeRest||a.position;
    const stride=Math.max(1,Math.floor(v.count/1200));
    for(let i=0;i<v.count;i+=stride){
      p.fromBufferAttribute(v,i).add(root.position).applyMatrix4(frame);
      box.expandByPoint(p);
    }
  }
  if(box.isEmpty())return;
  const {x,y,z}=box.getSize(p);
  // The layered forkful is 48 mm wide, 33 mm high and 38 mm long.
  const dims=[x/.048,z/.033,y/.038];
  const mean=Math.cbrt(dims[0]*dims[1]*dims[2]);
  if(!(mean>0))return;
  const form=dims.map(d=>Math.round(100*clamp(d/mean,.36,1.69)));
  form.push(Math.round(100*clamp(box.getCenter(p).x/x,-.28,.28)));
  return form;
}

// Key the reaching arm, scoop, lift and jaw to the same contact, release
// and swallow as the first-person view. Holding pressure can stall the
// steel on the surface without ever making a phantom bite appear.
function stroke(b,n,form){
  const {age,chew,sliceTime}=b;
  let u,k;
  if(!b.aim){
    u=age<timings.touch?.451*age/timings.touch:
      mix(.451,biteTime-.004,clamp((age-timings.touch)/(sliceTime-timings.touch),0,1));
    k=.144*u;
  }else{
    const pull=clamp((age-sliceTime)/Math.max(.14,timings.ready-sliceTime),0,1.8);
    u=mix(biteTime,1,Math.min(1,pull));
    // Carry through to the mouth without a hitch at the end of the
    // lift. An intentionally held bite can still settle in the hand.
    const held=.144*u+.089*fade(0,.486,age-chew-timings.ready);
    if(chew<=timings.lip)k=mix(held,.493,chew/timings.lip);
    else if(chew<=timings.bite)k=mix(.493,.569,(chew-timings.lip)/(timings.bite-timings.lip));
    else k=mix(.569,1,clamp((chew-timings.bite)/(timings.return-timings.bite),0,1));
  }
  const size=Math.cbrt((b.bit?.volume||0)/40)/(b.body||1);
  const normal=b.normal?.toArray().map(quant);
  return {n,serial:b.serial||n,normal,u:quant(u),k:quant(k),key:b.bit?.key||b.cell?.key||'velvet',
    amount:quant(clamp(size,.5,1.89)),point:b.point.toArray(),form};
}
function read(raw){
  if(!raw||!Number.isSafeInteger(raw.seq)||raw.seq<0||!Number.isFinite(raw.time)||raw.time<0||
    !neighbors.some(c=>c.id===raw.id)||typeof raw.tool!=='string'||!Object.hasOwn(toolById,raw.tool)||
    !validPoint(raw)||!short(raw.frame,4)||!Number.isFinite(raw.size)||raw.size<1||raw.size>2*R||
    !Number.isFinite(raw.pitch)||Math.abs(raw.pitch)>1.6)return;
  const clearance=raw.clearance??1;
  if(!Number.isFinite(clearance)||clearance<0||clearance>1)return;
  const frame=new T.Quaternion().fromArray(raw.frame);
  if(Math.abs(frame.lengthSq()-1)>.002)return;
  const position=V(raw.x,raw.y,raw.z),radius=position.distanceTo(center);
  if(radius<.001||radius>1.2*R)return;
  const b=raw.bite;
  let bite=null;
  if(b){
    if(!Number.isSafeInteger(b.n)||![b.u,b.k,b.amount].every(Number.isFinite)||
      b.u<0||b.u>1||b.k<0||b.k>1||!short(b.point,3))return;
    const point=V().fromArray(b.point);
    if(!validPoint(point)||(b.form!=null&&!short(b.form,4)))return;
    const form=b.form?.map((v,i)=>i<3?clamp(v*.01,.36,1.69):clamp(v*.01,-.28,.28));
    let normal;
    if(b.normal!=null){
      if(!short(b.normal,3))return;
      normal=V().fromArray(b.normal);
      if(Math.abs(normal.lengthSq()-1)>.01)return;
      normal.normalize();
    }
    const serial=Number.isSafeInteger(b.serial)&&b.serial>0?b.serial:b.n;
    bite={form,normal,serial,n:b.n,u:b.u,k:b.k,amount:clamp(b.amount,.42,1.9),point,key:keys.includes(b.key)?b.key:'velvet'};
  }
  return {seq:raw.seq,time:raw.time,id:raw.id,tool:raw.tool,size:raw.size,
    frame:frame.normalize(),position,radius,pitch:raw.pitch,clearance,
    low:raw.low?1:0,grounded:!!raw.grounded,bite};
}

// A reservation lost to a friend, a step out of reach, or a slipped
// grip can cancel mid-stroke. Ease the empty hand back instead of
// switching from a fully bent pose to standing on a single packet.
function withdraw(peer,dt){
  const prev=peer.stroke;
  if(!prev||(!peer.returning&&prev.k>=.566))return null;
  const start=peer.returning??={...prev,age:0};
  const a=fade(0,.304,start.age+=dt);
  if(a>=1){peer.returning=null;return null}
  const out=start.k>.27;
  return {...start,canceled:true,release:out?0:a,k:mix(start.k,out?1:0,a)};
}

// Keep a little over one packet in reserve. Local playback advances at
// the render rate. Bounded drift correction absorbs ordinary network
// jitter, and a suspended tab never queues up seconds of old gestures.
function sample(peer,dt){
  const q=peer.queue,last=q.at(-1);
  const behind=last.time-peer.clock;
  if(behind>.42)peer.clock=last.time-.1;
  peer.clock=Math.min(last.time,peer.clock+dt*clamp(1+(behind-.135)*1.36,.86,1.3));
  while(q.length>1&&q[1].time<=peer.clock)q.shift();
  const a=q[0],b=q[1]||a;
  const t=a===b?0:clamp((peer.clock-a.time)/(b.time-a.time),0,1);
  const snap=t<.5?a:b;
  const position=peer.position.lerpVectors(a.position,b.position,t);
  // Interpolate on the surface, not along the chord through the cake.
  const up=peer.up.subVectors(position,center).normalize();
  position.copy(center).addScaledVector(up,mix(a.radius,b.radius,t));
  peer.frame.slerpQuaternions(a.frame,b.frame,t);
  peer.correct.setFromUnitVectors(peer.axis.copy(Y).applyQuaternion(peer.frame),up);
  peer.frame.premultiply(peer.correct).multiply(turnAround);
  peer.size=mix(a.size,b.size,t);
  peer.unit=peer.size*upright(peer.size)/upright(1);
  peer.pitch=mix(a.pitch,b.pitch,t);
  peer.low=damp(peer.low,mix(a.low,b.low,t),15,dt);
  const space=mix(a.clearance,b.clearance,t);
  peer.clearance=damp(peer.clearance,space,space<peer.clearance?28:13,dt);
  peer.room=fade(.48+.0011*(toolById[snap.tool].length-187),.16,peer.clearance);
  const left=a.bite,right=b.bite;
  if(left||right)peer.returning=null;
  if(left&&right&&left.n===right.n){
    // Interpolate the one continuous lift clock across the transition.
    // Mixing u and k separately postpones the end of the lift until the
    // second packet and then skips a few centimetres in a single frame.
    const phase=mix(left.u===1?left.k:left.u-.856,right.u===1?right.k:right.u-.856,t);
    const u=clamp(phase+.856,0,1);
    peer.stroke={...right,u,k:Math.max(.144*u,phase),
      point:peer.point.lerpVectors(left.point,right.point,t)};
  }else if(left&&left.k>.6){
    peer.stroke={...left,k:mix(left.k,1,t)};
  }else if(right){
    peer.stroke={...right,u:right.u*t,k:right.k*t};
  }else peer.stroke=left||withdraw(peer,dt);
  return snap;
}

// Tint the actual layered forkful once per recipe. Preserve the sculpted
// pores and individual crumbs when the hand turns over.
function flavor(actor,key){
  if(actor.recipe===key)return;
  actor.recipe=key;
  const {position:p,color:c}=actor.body.getObjectByName('Forkful').geometry.attributes;
  const [cake,cream]=palette(key);
  const glaze=cream.clone().lerp(new T.Color(0xffefd9),.52);
  for(let j=0;j<c.count;j++){
    const y=p.getY(j),x=p.getX(j),z=p.getZ(j);
    const band=y-1.05*Math.sin(x*.19+z*.13)-.46*Math.cos(z*.47+x*.13);
    const tone=band>=22.95?glaze:band>=6.98&&band<11.02?cream:cake;
    const m=.93+(tone===cake?.26:.07)*Math.sin(j*27.4);
    c.setXYZ(j,tone.r*m,tone.g*m,tone.b*m);
  }
  c.needsUpdate=true;
}

function build(id,level){
  const actor=contactDye(makeNeighbor(id,level.probe?.texture));
  // These materials and the utensil belong to this player only. Shared
  // maps, the street's reflection probe and local shoes remain untouched.
  portraitLight()(actor);
  const meshes=new Set(),paints=new Set();
  actor.body.traverse(o=>{
    if(!o.isMesh)return;
    meshes.add(o.geometry);paints.add(o.material);
    o.material.alphaHash=true;
  });
  actor.feet=typeof document==='undefined'?[]:actor.limbs.map(()=>shade(actor.root,0,.003,0,.247,.41,.52,1.32));
  // Share the street's texture and quad but give the renderer a way
  // to release per-foot uniform bindings when this player leaves.
  const ink=actor.feet[0]?.material.clone();
  for(const foot of actor.feet)foot.material=ink;
  actor.spot=sampleSpot(id);
  if(id==='dot'||id==='nia')actor.hem=actor.waist.getObjectByName('Waist');
  actor.equip=tool=>{
    if(actor.tool.fork.item.id===tool)return;
    actor.setTool(tool);
    for(const m of actor.tool.fork.children)meshes.add(m.geometry);
  };
  actor.opacity=opacity=>{
    if(actor.fade===opacity)return;
    actor.fade=opacity;
    for(const m of paints)m.opacity=opacity;
  };
  actor.recycle=()=>{
    actor.root.removeFromParent();actor.flecks?.dispose();ink?.dispose();
    for(const g of meshes)g.dispose();
    for(const m of paints)m.dispose();
  };
  return actor;
}

function animate(peer,snap,dt,time){
  const {actor,frame,up,position,stroke:b}=peer;
  const {root,look:c,spot}=actor,m=motion[c.id];
  // Match the physical spacing of the co-op spawn and the orbiting
  // camera, including their shorter walking units above the valley.
  const {size:scale,unit}=peer;
  const axis=peer.axis,rotation=peer.correct;
  const distance=axis.subVectors(position,peer.prior).projectOnPlane(up).length()/unit;
  peer.prior.copy(position);
  const local=axis.applyQuaternion(rotation.copy(frame).invert());
  if(Math.abs(local.z)>.18*distance*unit)peer.forward=local.z<0?-1:1;
  const forward=peer.forward;
  const travel=distance<1.2&&dt>0?distance:0;
  const speed=dt?travel/dt:0;
  const walk=peer.walk=damp(peer.walk,fade(.04,.85,speed),speed>.1?20:13,dt);
  const turn=travel?Math.atan2(local.x*forward,Math.abs(local.z)):0;
  const side=clamp(turn,-1.2,1.2)*walk;
  const release=b?.release||0;
  const bearing=b?.u?fade(.04,.47,b.u)*fade(.49,.215,b.k)*(1-release):0;
  const lowReach=peer.low*fade(.73,1.16,-peer.pitch);
  const highReach=c.id==='dot'?(b?fade(1.365,1.567,axis.subVectors(b.point,position).dot(up)/unit):
    fade(.044,.386,peer.pitch)):0;
  const away=highReach*fade(.561,.236,peer.clearance)*(b?fade(.63,.952,b.u)*fade(.97,.68,b.k):0);
  const aim=.285*bearing+.326*lowReach*(1-walk)-.738*away;
  peer.yaw=damp(peer.yaw,side*(1-bearing)+aim,14,dt);
  // The eyes turn first and the torso catches up. Measure this residual
  // inside the tangent frame so crossing a pole can't twist the body.
  rotation.multiply(peer.previousFrame);
  const {x,y,z,w}=rotation;
  const yaw=Math.atan2(2*(w*y+x*z),1-2*(x*x+y*y));
  peer.lag=clamp((peer.lag+yaw)*Math.exp(-(11-5.7*bearing)*dt),-1.46,1.46);
  peer.previousFrame.copy(frame);
  const heading=clamp(peer.yaw+peer.lag,-1.49,1.49);
  // At a run, lengthen the stride before raising the cadence. The
  // shortest member of the cast still lands the foot on her next step.
  const sprint=1+.84*fade(1.71,4.38,speed);
  const strideScale=peer.stride=damp(peer.stride,
    clamp(Math.max(sprint,speed/(m.step*.00585)),1,2.08),16,dt);
  peer.step+=forward*Math.min(travel*1000/(m.step*strideScale),dt*6.07)/m.pace;
  const chinUp=(c.id==='dot'?.154:.041)*(1-fade(.13,.6,-peer.pitch));
  const base=.221+.158*fade(.54,1.292,-peer.pitch)-.153*peer.low-chinUp;
  // The camera leans over the shoes for a low cut. Put the feet behind
  // that sightline so the wrist passes in front of the knees. A wall
  // needs just enough space to turn the utensil back toward the mouth.
  const stance=lowReach*clamp(.497-.536*Math.cos(peer.pitch)-base,0,.263);
  const blade=(toolById[snap.tool].length-187)/182;
  const wall=(c.id==='hal'?.379:c.id==='nia'?.316:c.id==='mack'?.401:.433)+.206*peer.low+.138*blade;
  const room=Math.max(0,wall-peer.clearance*Math.cos(peer.pitch))*fade(1.044,.457,-peer.pitch);
  const targetBack=(base+Math.max(stance,room*(1-highReach)))*fade(.19,.881,unit/scale);
  const back=peer.back=damp(peer.back??targetBack,targetBack,22,dt);
  root.quaternion.copy(frame).multiply(rotation.setFromAxisAngle(Y,heading-peer.yaw));
  root.position.copy(position).addScaledVector(axis.set(0,0,-1).applyQuaternion(root.quaternion),unit*back);
  root.quaternion.multiply(rotation.setFromAxisAngle(Y,peer.yaw));
  root.scale.setScalar(unit);
  // Keep translation and heading at display rate for every player.
  // Only the fine idle deformations can run less often at a distance.
  const gap=b?0:peer.range>48?.066:peer.range>20?.033:walk>.025?0:.031;
  if(time-actor.lastPose<gap&&actor.tool.fork.item.id===snap.tool&&
    Math.abs(peer.lag)<.03&&Math.abs(peer.room-actor.lastRoom)<.01&&Math.abs(peer.low-actor.lastLow)<.003&&Math.abs(peer.pitch-actor.lastPitch)<.008)return;
  actor.lastPose=time;actor.lastRoom=peer.room;actor.lastLow=peer.low;actor.lastPitch=peer.pitch;
  const watch=b?1-fade(.12,.413,b.k)*fade(.925,.627,b.k):1;
  const look=-clamp(heading/(1-.59*walk),-1.57,1.57)*watch;
  const pitch=clamp(-peer.pitch*.612,-.42,.563)*watch;
  actor.equip(snap.tool);
  let pickup=null,crouch=peer.low;
  if(b){
    pickup=pickupAt(spot,b.u);pickup.remote=true;
    // Keep the working edge on the actual contact point. A floor cut
    // rolls the tines farther downward than a bite out of a door.
    const mark=axis.subVectors(b.point,root.position)
      .applyQuaternion(rotation.copy(root.quaternion).invert()).multiplyScalar(1000/unit);
    const face=peer.face;
    if(peer.contact===b.n){
      mark.copy(peer.lastCut);face.copy(peer.lastFace);
    }else{
      if(b.normal)face.copy(b.normal).applyQuaternion(rotation);
      else face.set(0,0,-1);
      if(b.u>=biteTime){
        peer.contact=b.n;peer.lastCut.copy(mark);peer.lastFace.copy(face);
      }
    }
    const blend=fade(.398,.146,b.k);
    const roll=fade(.02,.265,b.u)*fade(.979,.653,b.u);
    const down=fade(spot.tip.y,spot.tip.y-690,mark.y);
    const high=fade(c.waist+c.shoulderY-103,c.waist+c.shoulderY+344,mark.y);
    if(!b.normal)face.set(0,down,down-1).normalize();
    mark.x=clamp(mark.x,-570,95);
    mark.y=clamp(mark.y,-15,1710);
    mark.z=clamp(mark.z,155,832);
    pickup.q.premultiply(rotation.setFromAxisAngle(X,(down*.68-high*1.183)*roll));
    // A high wall needs an upward approach. Bring the shaft in line
    // with the arm instead of stretching a short character's bones.
    const highWall=fade(c.waist+c.shoulderY+250,c.waist+c.shoulderY+628,mark.y);
    if(highWall){
      pickup.target.y-=(pickup.target.y-spot.tip.y)*highWall*1.36;
      rotation.setFromUnitVectors(peer.tip.copy(Y).applyQuaternion(pickup.q),overhead);
      pickup.q.slerp(rotation.multiply(pickup.q),roll*highWall);
    }
    // The grip's pivot is tuned for the lip. Land the real working edge
    // on the cut, then seat it just under the crust along its normal.
    const fork=actor.tool.fork,tip=peer.tip.set(0,0,0);
    for(let j=0;j<fork.rails.length;j++)tip.add(fork.railPoint(peer.rail,j,10));
    tip.divideScalar(fork.rails.length).multiply(fork.scale).add(fork.position)
      .multiplyScalar(c.mitt).applyQuaternion(pickup.q);
    const hit=fade(.09,.417,b.u)*fade(.939,.642,b.u);
    mark.addScaledVector(tip,-hit).addScaledVector(face,-10*hit);
    pickup.target.addScaledVector(mark.sub(spot.tip),blend);
    pickup.amount=fade(0,.516,b.u);
    pickup.seconds=m.action;
    if(release){
      pickup.amount*=1-release;pickup.rotate*=1-release;
      pickup.lean*=1-release;pickup.watch*=1-release;
      pickup.seconds=mix(pickup.seconds,.144*m.action,release);
      pickup.u*=1-fade(.06,1,release);
    }
    const deep=down*pickup.lean;
    crouch+=deep*(c.id==='nia'?.391:c.id==='mack'?.271:.08);
    pickup.lean*=1+down*.72-high*.88;
  }
  const chew=release?Math.max(.144,b.k):b?.k||0;
  actor.pose({t:time+peer.offset,step:peer.step,walk,strideScale,crouch,look,pitch,pickup,chew,room:peer.room});
  if(actor.hem){
    // Fold the skirt over the bent knees. Dot's longer hem would
    // otherwise drag across the asphalt on a deep reach.
    const dot=c.id==='dot';
    actor.hem.rotation.x=-(dot?.066:.196)*crouch;
    actor.hem.scale.set(1,1-(dot?.285:.095)*crouch,1+(dot?0:.1)*crouch);
  }
  const bit=actor.tool.bite;
  bit.visible=!!b&&!b.canceled&&b.u>=biteTime&&b.k<.566;
  if(bit.visible){
    flavor(actor,b.key);
    // The wardrobe rig scales a sample up as the diner raises it.
    // In play, the whole cut is already on the tool at separation.
    if(b.k<.48)bit.scale.setScalar(.795);
    const carry=fade(.474,.298,b.k);
    const span=f=>mix(1,clamp(b.amount*f,.27,2.39),carry);
    const [x,y,z,side]=b.form||[1,1,1,0];
    axis.set(span(x),span(y),span(z));
    bit.scale.multiply(axis);
    bit.position.x+=36*side*axis.x*carry;
    bit.position.z+=4*(axis.y-1);
  }
  for(const [i,shadow] of actor.feet.entries()){
    const {foot,groundClearance}=actor.limbs[i];
    shadow.visible=snap.grounded&&groundClearance<39&&actor.fade>.8;
    shadow.position.set(foot.position.x*.001,.002,foot.position.z*.001+.068);
  }
}

// Fit the existing moving shadow map around nearby teammates and
// the player's shoes. No second sun or shadow pass is needed. Keep
// distant players on the lighter contact shadows.
function castShadows(level,actors){
  const detail=level.options?.stepLight;
  if(!detail)return ()=>{};
  const {light,gain}=detail,sh=light.shadow,c=sh.camera;
  const bounds=new T.Box3(),v=V(),sun=V();
  const {camera,world}=level;
  let casting=false;
  return ()=>{
    bounds.makeEmpty();
    let unit=0;
    for(const root of actors.children){
      if(!root.visible||camera.position.distanceTo(root.position)>root.scale.x*15)continue;
      unit=Math.max(unit,root.scale.x);
      bounds.expandByPoint(v.set(0,.83*root.scale.x,0).applyQuaternion(root.quaternion).add(root.position));
    }
    if(bounds.isEmpty()){
      if(casting&&!world.shoes.body.visible)gain.value=0;
      casting=false;return;
    }
    // stepsOnCake already positioned the close map when looking down.
    if(world.shoes.body.visible){
      const {up,back,ground}=camera.footing;
      bounds.expandByPoint(v.copy(center).addScaledVector(up,ground+.73*unit).addScaledVector(back,.39*unit));
    }
    const reach=1.37*unit+.52*bounds.getSize(v).length();
    bounds.getCenter(light.target.position);
    sun.copy(sunlight).applyQuaternion(world.orbit.sky);
    light.position.copy(light.target.position).addScaledVector(sun,2.1*reach);
    light.updateMatrixWorld();light.target.updateMatrixWorld();
    c.up.copy(camera.up);
    Object.assign(c,{left:-reach,right:reach,top:reach,bottom:-reach,near:.061*reach,far:4.7*reach});
    c.updateProjectionMatrix();
    sh.normalBias=.0033*unit+.0011*reach;sh.needsUpdate=true;
    gain.value=1;casting=true;
  };
}

export function coPlayers(level,onCue){
  const {scene,camera,route,game,world,nav}=level;
  const actors=group(scene,0,0,0,0,'Co-op players'),peers=new Map(),ready=new Map();
  let time=0,seq=0,bite=0,prior=null,form,stopped=false;
  const shadow=castShadows(level,actors);
  function packet(){
    const f=camera.footing,a=game.active;
    const p=f.up.clone().multiplyScalar(f.ground).add(center);
    if(a!==prior){if(a)bite++;prior=a;form=undefined}
    if(a?.aim&&!form)form=measure(a);
    // Reuse the same near-surface ray that retracts first-person steel.
    const tool=a?.perks?.tool||route.extras.gear.current.id;
    const clear=game.clearance??(a?camera.position.distanceTo(a.point)/camera.bodySize:Infinity);
    const clearance=quant(clamp(clear,0,1));
    return {id:neighborFor(route.here.character).id,tool,clearance,
      x:p.x,y:p.y,z:p.z,frame:f.frame.toArray(),pitch:quant(f.pitch),size:camera.bodySize,
      grounded:world.orbit.supported&&!world.orbit.falling,low:!!nav.kneeling,
      time:quant(time),seq:++seq,bite:a?stroke(a,bite,form):null};
  }
  function receive(id,raw){
    if(stopped||id==null)return false;
    const snap=read(raw);
    if(!snap)return false;
    let peer=peers.get(id);
    if(!peer){
      if(peers.size>=3)return false;
      peer={queue:[],frame:new T.Quaternion(),correct:new T.Quaternion(),
        position:V(),up:V(),axis:V(),point:V(),lastCut:V(),face:V(),lastFace:V(),tip:V(),rail:V(),prior:snap.position.clone(),
        previousFrame:snap.frame.clone().multiply(turnAround),forward:1,lag:0,
        walk:0,step:0,stride:1,yaw:0,low:snap.low,clearance:snap.clearance,offset:peers.size*1.784,clock:snap.time-.105};
      peers.set(id,peer);
    }
    const q=peer.queue,last=q.at(-1);
    if(last&&(snap.seq<=last.seq||snap.time<last.time))return false;
    if(last&&(snap.time-last.time>.43||snap.position.distanceTo(last.position)>snap.size*3.5)){
      q.length=0;peer.clock=snap.time-.105;peer.prior.copy(snap.position);
      peer.previousFrame.copy(snap.frame).multiply(turnAround);
      peer.walk=peer.lag=peer.yaw=0;peer.stride=1;peer.low=snap.low;peer.clearance=snap.clearance;peer.back=undefined;
    }
    if(q.at(-1)?.time===snap.time)q.pop();
    q.push(snap);if(q.length>12)q.shift();
    return true;
  }
  function step(dt){
    if(stopped)return;
    time+=dt;
    for(const [id,peer] of peers){
      const snap=sample(peer,dt);
      const distance=peer.range=camera.position.distanceTo(peer.position)/peer.unit;
      const close=peer.axis.subVectors(camera.position,peer.position).projectOnPlane(peer.up).length()/peer.unit;
      const opacity=fade(.337,.721,close)*fade(164,119,distance);
      if(!opacity||route.here.ratio>=1){
        if(peer.actor)peer.actor.root.visible=false;
        peer.prior.copy(peer.position);continue;
      }
      if(peer.actor?.look.id!==snap.id){
        peer.actor?.recycle();
        const actor=peer.actor=ready.get(snap.id)||build(snap.id,level);
        ready.delete(snap.id);
        actor.root.userData.peerId=id;
        actors.add(actor.root);
      }
      const actor=peer.actor;
      actor.root.visible=true;
      actor.opacity(opacity);
      animate(peer,snap,dt,time);
      actorCues(peer,snap,time,camera,onCue);
    }
    shadow();
  }
  async function prepare(ids=[]){
    await new Promise(r=>setTimeout(r,0));
    for(const id of ids){
      if(stopped||!neighbors.some(n=>n.id===id)||ready.has(id))continue;
      if([...peers.values()].some(p=>p.actor?.look.id===id))continue;
      ready.set(id,build(id,level));
      await new Promise(r=>setTimeout(r,0));
    }
  }
  function remove(id){peers.get(id)?.actor?.recycle();peers.delete(id)}
  function dispose(){
    stopped=true;prior=null;
    for(const id of peers.keys())remove(id);
    for(const actor of ready.values())actor.recycle();
    ready.clear();actors.removeFromParent();shadow();
  }
  return {packet,receive,remove,step,prepare,dispose,peerFor:id=>peers.get(id)};
}
