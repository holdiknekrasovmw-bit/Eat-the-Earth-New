import * as T from 'three/webgpu';
import {trainers,thighLength} from './trainers.js';
import {neighborFor} from './neighbors.js';
import {group,V,shade,ball,rod,fade,clamp} from './lib.js';
import {uniform,renderGroup} from 'three/tsl';
import {sunlight} from './day.js';
import {center} from './earth-space.js';
import {upperArm,forearm} from './reach.js';
import {stance} from './growth.js';

// The feet need a moving shadow map of their own. A shoelace can
// be smaller than a pixel of the cached neighbourhood shadow.
export function stepLight(options){
  const light=new T.DirectionalLight(),gain=uniform(0).setGroup(renderGroup);
  light.name='Foot contact';
  const c=light.shadow.camera;
  light.castShadow=true;light.shadow.autoUpdate=false;
  light.shadow.mapSize.setScalar(options.lite?512:864);
  light.shadow.radius=1.7;light.shadow.bias=-.00024;c.layers.set(4);
  Object.assign(c,{left:-1.5,right:1.5,bottom:-1.5,top:1.5,near:.06,far:5.8});
  c.updateProjectionMatrix();
  return {light,gain};
}

function silhouette(body,hand){
  const shadow=group(body);
  const dark=0x1c2342;
  for(const a of [-1,1]){
    rod(shadow,dark,[a*.161,.58,.01],[a*.118,.858,.048],.092,16,.106);
    ball(shadow,dark,a*.161,.58,.01,.085);
  }
  const arm=group(shadow,-.208,1.201,-.128);
  rod(arm,dark,[0,0,0],[-.079,-.261,.101],.091,16,.069);
  rod(arm,dark,[-.079,-.261,.101],[-.072,-.518,.085],.071,16,.045);
  ball(arm,dark,-.079,-.261,.101,.069,.071,.067);
  ball(arm,dark,-.072,-.553,.074,.055,.087,.063);
  ball(arm,dark,-.037,-.537,.031,.031,.053,.031);
  for(const a of [-1,1])ball(shadow,dark,.206*a,1.187,-.126,.098,.104,.106);
  // Reuse the fingers and metal. The near lens bends the visible sleeve
  // up behind the camera when looking down. Solve its two links in body
  // space so the elbow hangs below the shoulder in the ground shadow.
  const rightShoulder=V(.199,1.185,-.126);
  const sleeve=group(shadow);
  const upper=rod(sleeve,dark,[0,0,0],[0,1,0],.087,16,.073);
  const lower=rod(sleeve,dark,[0,0,0],[0,1,0],.072,16,.044);
  const elbow=ball(sleeve,dark,0,0,0,.073);
  const wrist=V(),axis=V(),pole=V(),along=V(),vertical=V(0,1,0);
  function link(bone,start,end){
    bone.position.lerpVectors(start,end,.5);
    along.subVectors(end,start);
    bone.scale.y=along.length();
    bone.quaternion.setFromUnitVectors(vertical,along.normalize());
  }
  const reach=group(shadow,0,1.421,-.233),casts=[];
  const shade=new T.MeshBasicMaterial({color:dark});
  hand.handle.traverse(part=>{
    if(!part.isMesh||!part.castShadow||part.userData.sleeve)return;
    const proxy=new T.Mesh(part.geometry,shade);
    proxy.matrixAutoUpdate=false;proxy.frustumCulled=false;proxy.castShadow=true;
    reach.add(proxy);casts.push({part,proxy});
  });
  ball(shadow,dark,0,.914,0,.213,.223,.153);
  const trunk=ball(shadow,dark,0,1.071,-.06,.236,.29,.143,24);
  trunk.rotation.x=-.36;
  ball(shadow,dark,0,1.221,-.128,.249,.09,.131,24);
  ball(shadow,dark,0,1.295,-.172,.096,.11,.098);
  // Carry the selected character's profile through the near sun map.
  const head=group(shadow,0,1.421,-.209);
  const face=ball(head,dark,0,-.013,0,.153,.179,.166,24);
  ball(head,dark,0,-.028,-.146,.042,.037,.052);
  for(const a of [-1,1])ball(head,dark,a*.143,-.028,.003,.03,.047,.041);
  const crown=ball(head,dark,0,.092,.017,.166,.134,.175,20);
  const bill=ball(head,dark,0,.083,-.15,.174,.021,.145,20);
  const curl=ball(head,dark,0,.157,.133,.091,.093,.104,16);
  function style({id}){
    const wide=id==='hal'||id==='dot';
    bill.visible=id==='hal'||id==='nia';
    curl.visible=id!=='hal';
    face.scale.x=wide?.169:.147;
    crown.scale.set(wide?.181:.155,id==='nia'?.155:.124,wide?.187:.166);
    curl.position.set(id==='mack'?-.046:.014,id==='nia'?.175:.144,id==='mack'?-.082:.143);
  }
  style(neighborFor());
  shadow.traverse(o=>o.layers.set(4));
  function pose(pitch,swing){
    arm.rotation.x=swing*.39-.16;
    arm.rotation.z=-.096-.058*Math.abs(swing);
    trunk.rotation.z=.038*swing;
    head.rotation.x=clamp(pitch*.48,-.68,.12);
    head.position.x=.013*swing;
    const carry=(1-(hand.contactBlend?.value||0))*fade(.54,1.26,-pitch);
    reach.rotation.set(pitch+.18*carry,-.33*carry,.06*carry,'YXZ');
    const joints=hand.joints;
    sleeve.visible=!!joints?.wrist&&hand.handle.visible;
    if(sleeve.visible){
      axis.subVectors(joints.wrist,joints.shoulder).applyQuaternion(reach.quaternion);
      // At rest carry the grip out from the ribs. At contact use the
      // measured wrist displacement, including long reaches and slips.
      const relax=carry*(1-fade(.19,.52,axis.length()));
      axis.x+=.16*relax;axis.y-=(.274+.024*swing)*relax;axis.z-=.128*relax;
      const d=clamp(axis.length(),.078,upperArm+forearm-.002);
      if(axis.lengthSq()<1e-10)axis.set(0,0,-1);
      axis.normalize();
      wrist.copy(rightShoulder).addScaledVector(axis,d);
      reach.position.copy(joints.wrist).applyQuaternion(reach.quaternion).negate().add(wrist);
      const a=(upperArm**2-forearm**2+d*d)/(2*d);
      pole.set(.55,-1,.68);pole.addScaledVector(axis,-axis.dot(pole));
      if(pole.lengthSq()<.0001)pole.crossVectors(vertical,axis);
      elbow.position.copy(rightShoulder).addScaledVector(axis,a)
        .addScaledVector(pole.normalize(),Math.sqrt(Math.max(0,upperArm**2-a*a)));
      link(upper,rightShoulder,elbow.position);link(lower,elbow.position,wrist);
    }
    for(const {part,proxy} of casts){
      proxy.visible=part.visible&&part.parent.visible&&hand.handle.visible;
      if(!proxy.visible)continue;
      proxy.geometry=part.geometry;
      proxy.matrix.copy(part.matrixWorld);proxy.matrixWorldNeedsUpdate=true;
    }
  }
  return {shadow,pose,style};
}
// The shoes live on the same terrain as the street and the continents.
// Each planted foot stores an absolute point until its next toe-off.
// The reticle tests only cake, so the player can never fork a shoelace.
export function stepsOnCake(scene,camera,walker,options){
  const body=group(scene,0,0,0,0,'First person');
  const primary=neighborFor(),initial=trainers(primary);
  const {shadow:silhouetteMesh,pose,style}=silhouette(body,options.hand);
  const {light,gain}=options.stepLight;
  const sunAxis=V(),projection=light.shadow.camera;
  // The near-view outfit continues off the screen. Keep the anatomical
  // proxies in silhouette() for the shadow, independent of the lens.
  const hips=initial.hips.clone();
  body.add(hips);
  const foot=side=>{
    const node=group(body),sole=initial.shoe.clone(),leg=initial.shin.clone(),thigh=initial.thigh.clone();
    body.add(leg,thigh);node.add(sole);
    for(const m of [leg,sole]){m.castShadow=true;m.layers.enable(4)}
    const shadow=shade(body,0,0,0,.196,.396,.58,1.6);
    sole.scale.x=side;
    return {side,sole,leg,thigh,shadow,node,from:V(),goal:V(),neutral:V(),ankle:V(),offset:V(),
      fromQ:new T.Quaternion(),goalQ:new T.Quaternion(),timer:0,duration:0,ready:false,tuck:0};
  };
  const feet=[foot(-1),foot(1)];
  const styles=new Map([[primary.id,initial]]);
  function wear(look){
    style(look);
    if(!styles.has(look.id))styles.set(look.id,trainers(look));
    const model=styles.get(look.id);
    hips.geometry=model.hips.geometry;
    for(const f of feet){
      f.sole.geometry=model.shoe.geometry;
      f.leg.geometry=model.shin.geometry;
      f.thigh.geometry=model.thigh.geometry;
    }
  }
  const hip=V(),prev=V(),velocity=V(),target=V(),dir=V(),tmp=V(),normal=V(),delta=V();
  const rotate=new T.Quaternion(),Y=V(0,1,0);
  let next=0,held=null,active=false,lastUnit=0,lastCuts=-1,swing=0;
  let planted=false,lastEye=0;
  const lastBack=V();
  // Try the shoulder-width stance first. On a narrow ledge, step in
  // and balance beside the aiming point or put a foot just beyond it.
  // Keep the toes to either side of the reticle, including on a slope.
  const narrow=[[.172,.104],[.168,.025],[.245,.113],[.314,.052],[.174,-.058],
    [.192,-.091],[.273,-.069],[.116,.058],[.104,0],[.105,-.14]];
  function aim(f,lead,unit,frame,edge=false){
    const {right,back,up}=frame;
    target.copy(f.neutral);
    if(lead>0)target.addScaledVector(velocity,lead);
    // A sidestep should not cross the two shins or obstruct a bite.
    delta.subVectors(target,hip);
    const x=clamp(delta.dot(right)*f.side/unit,.114,.414);
    const z=clamp(delta.dot(back)/unit,-.33,1.15);
    function support(dx,dz,level){
      dir.copy(hip).addScaledVector(back,dz*unit).addScaledVector(right,f.side*dx*unit).sub(center).normalize();
      const h=walker.groundAt(dir,normal);
      if(!(h>0)||Math.abs(h-walker.ground)>.328*unit||normal.dot(up)<.43)return false;
      f.goal.copy(dir).multiplyScalar(h).add(center);
      f.goalQ.setFromUnitVectors(up,normal.normalize()).multiply(frame.frame);
      f.goalQ.multiply(rotate.setFromAxisAngle(Y,-f.side*.096));
      // Once planted, this becomes the relaxed position. A shift of
      // weight or another cut will make us check the support again.
      if(level)f.offset.subVectors(f.goal,f.neutral);
      else f.offset.setScalar(0);
      return true;
    }
    if(support(x,z,false))return true;
    for(const k of [.76,.49,.27])if(support(Math.max(.098,x*k),z*k,true))return true;
    if(edge&&!lead)for(const [a,b] of narrow)if(support(a,b,true))return true;
    return false;
  }
  function mixTuck(a,b,dt){
    if(options.still||Math.abs(a-b)<.001)return b;
    return a+(b-a)*(1-Math.exp(-(b?12:28)*dt));
  }
  function set(f){f.node.position.copy(f.goal);f.node.quaternion.copy(f.goalQ)}
  function update(dt,cuts,finished){
    const giant=fade(105,1360,camera.bodySize);
    if(finished||walker.pitch>-.57+.53*giant){
      gain.value=swing=0;body.visible=active=false;return;
    }
    const frame=camera.footing,{up,back,right}=frame;
    const airborne=walker.falling||walker.settling||!walker.supported;
    const s=camera.bodySize;
    // Do not scale the shoes with head pitch, crouch, or stride.
    const unit=s*stance(s)*.86;
    hip.copy(up).multiplyScalar(walker.ground).add(center);
    const travel=tmp.subVectors(hip,prev);
    travel.addScaledVector(up,-travel.dot(up));
    const reset=!active||travel.length()>.66*unit||Math.abs(unit-lastUnit)>.09*unit||back.dot(lastBack)<.36;
    const byCut=cuts!==lastCuts;
    // A swallow changes unit continuously. Keep each stance in world
    // space and finish the lifted step as the body grows. A real cut
    // still invalidates a shoe that has lost the ground beneath it.
    // With reduced motion both shoes plant immediately. On a deep rim
    // the edge search can try 28 rays. Reuse the stance only when the
    // underlying mesh, body and camera frame are all unchanged.
    const unchanged=options.still&&planted&&!airborne&&!reset&&!byCut&&unit===lastUnit&&
      hip.equals(prev)&&back.equals(lastBack)&&walker.height===lastEye;
    planted=options.still&&!airborne;
    lastEye=walker.height;lastBack.copy(back);
    active=body.visible=true;lastUnit=unit;lastCuts=cuts;
    if(reset||byCut||airborne||options.still){held=null;velocity.setScalar(0)}
    else if(dt)velocity.lerp(travel.multiplyScalar(1/dt),1-Math.exp(-21*dt));
    prev.copy(hip);
    const speed=velocity.length()/unit;
    const lateral=velocity.dot(right)/unit;
    const sideStep=fade(.15,.84,Math.abs(lateral)/Math.max(speed,.25));
    const edge=giant>.01&&cuts>0;
    const backset=.223*unit+walker.height*.237;
    const h=walker.height/unit;
    silhouetteMesh.position.copy(hip).addScaledVector(back,backset);
    silhouetteMesh.quaternion.copy(frame.frame);
    const stretch=clamp(h/1.415,.67,1.46);
    silhouetteMesh.scale.set(unit,unit*stretch,unit);
    // The eye grows faster than the feet. Extend the waist past the
    // bottom edge even looking straight down with the widest lens.
    const kneeY=.591*stretch*unit,waistY=Math.max(.95*stretch*unit,.765*walker.height);
    hips.position.copy(silhouetteMesh.position).addScaledVector(up,kneeY).addScaledVector(back,.056*unit);
    hips.quaternion.copy(frame.frame);
    hips.scale.set(unit,(waistY-kneeY)/thighLength,unit);
    const spread=1.42*unit;
    light.target.position.copy(hip).addScaledVector(back,backset).addScaledVector(up,.47*unit);
    sunAxis.copy(sunlight).applyQuaternion(walker.sky);
    light.position.copy(light.target.position).addScaledVector(sunAxis,3.12*unit);
    light.updateMatrixWorld();light.target.updateMatrixWorld();
    projection.up.copy(up);
    if(projection.right!==spread){
      Object.assign(projection,{left:-spread,right:spread,bottom:-spread,top:spread,near:.07*unit,far:5.67*unit});
      projection.updateProjectionMatrix();
      light.shadow.normalBias=unit*.0032;
    }
    // A visible shadow advancing over the hills grounds a forward gaze.
    // At street scale keep the car and other close targets well lit.
    const ahead=.53*giant*fade(.04,.61,-walker.pitch);
    gain.value=ahead+(.787-ahead)*fade(.735,1.22,-walker.pitch);
    // The shoes enter view before their shadow fades in. Keep posing
    // them and leave any pending warm-up or shared co-op request intact.
    if(gain.value!==0)light.shadow.needsUpdate=true;
    let worst=0,candidate=next;
    for(let i=0;i<feet.length;i++){
      const f=feet[i];
      f.neutral.copy(hip).addScaledVector(back,backset).addScaledVector(right,f.side*.173*unit);
      if(reset)f.tuck=0;
      if(airborne)f.ready=false;
      else if(!unchanged&&(reset||byCut||!f.ready||options.still)){
        f.ready=aim(f,0,unit,frame,edge);
        if(f.ready)set(f);
        if(held===f)held=null;
      }
      if(!f.ready)continue;
      const d=tmp.copy(f.neutral).add(f.offset).distanceTo(f.node.position)/unit;
      const leading=f.side*lateral>0;
      const error=d+(i===next?.026:0)+(leading?.042*sideStep:0);
      if(error>worst){worst=error;candidate=i}
    }
    // Short braking steps return both feet to a relaxed stance. A turn
    // moves one foot at a time, with the other still on its old heading.
    if(!held&&worst>(speed<.06?.066:.195-.076*sideStep)&&dt&&!options.still){
      const f=feet[candidate];
      f.duration=clamp(.252-.033*speed-.062*sideStep,.105,.245);f.timer=0;
      if(aim(f,f.duration*1.52,unit,frame)||aim(f,0,unit,frame,edge)){
        held=f;next=1-candidate;
        f.from.copy(f.node.position);f.fromQ.copy(f.node.quaternion);
      }else f.ready=false;
    }
    let sideSwing=0;
    for(const f of feet){
      const {node,leg,thigh,shadow,sole,side}=f;
      // A foot over empty air follows the leg, even on the frame a
      // bite takes away its support. Drop the toe a little in flight
      // and absorb the landing without stamping a shadow onto open sky.
      node.visible=leg.visible=true;
      f.tuck=mixTuck(f.tuck,f.ready?0:1,dt);
      shadow.visible=f.ready&&f.tuck<.15;
      let lift=f.tuck*(.71+side*.17),roll=-.21*f.tuck;
      if(!f.ready){
        node.position.copy(f.neutral).addScaledVector(back,.069*unit*side*f.tuck);
        node.quaternion.copy(frame.frame).multiply(rotate.setFromAxisAngle(Y,-side*.096));
      }else if(held===f){
        const t=Math.min(1,(f.timer+=dt)/f.duration);
        const stride=Math.min(1,f.from.distanceTo(f.goal)/(.459*unit));
        const swing=fade(0,1,t);
        lift=Math.sin(Math.PI*t)*stride;
        roll=-.245*Math.sin(2*Math.PI*t)*lift*(1-.56*sideStep);
        sideSwing=side*lift*sideStep;
        node.position.lerpVectors(f.from,f.goal,swing);
        node.quaternion.slerpQuaternions(f.fromQ,f.goalQ,swing);
        if(t===1)held=null;
      }
      // The sole rolls from its back edge to the toe. The knee sits
      // behind the leaning eyes and the cuff follows the moving ankle.
      node.scale.setScalar(unit);
      sole.position.y=.106*lift;
      sole.rotation.x=roll;
      sole.rotation.z=-.108*sideSwing*(held===f?1:0);
      f.ankle.set(0,.151,.009).applyQuaternion(sole.quaternion).add(sole.position)
        .multiplyScalar(unit).applyQuaternion(node.quaternion).add(node.position);
      leg.position.copy(f.ankle);
      // Both links share the same moving knee, including during a jump.
      const strideZ=clamp(tmp.subVectors(f.ankle,f.neutral).dot(back),-.24*unit,.24*unit);
      thigh.position.copy(silhouetteMesh.position).addScaledVector(up,kneeY)
        .addScaledVector(right,side*.161*unit).addScaledVector(back,(.023-.055*lift)*unit+.28*strideZ);
      const span=tmp.subVectors(thigh.position,f.ankle);
      leg.scale.set(unit,Math.max(.001*unit,span.length()),unit);
      leg.quaternion.setFromUnitVectors(up,span.normalize()).multiply(frame.frame);
      span.copy(hips.position).addScaledVector(up,waistY-kneeY)
        .addScaledVector(right,side*.137*unit).sub(thigh.position);
      thigh.scale.set(unit,span.length()/thighLength,unit);
      thigh.quaternion.setFromUnitVectors(up,span.normalize()).multiply(frame.frame);
      shadow.position.set(0,.002,-.074).multiplyScalar(unit)
        .applyQuaternion(node.quaternion).add(node.position);
      shadow.quaternion.copy(node.quaternion);shadow.rotateX(-Math.PI/2);
      const k=unit*(1-.42*lift);
      shadow.scale.set(.196*k,.396*k,1);
    }
    const stride=delta.subVectors(feet[0].node.position,feet[1].node.position).dot(back);
    const target=clamp(stride/(unit*.31)+sideSwing,-1,1);
    swing=reset||options.still?0:swing+(target-swing)*(1-Math.exp(-18*dt));
    pose(walker.pitch,swing);
  }
  return {body,update,feet,wear,get swing(){return swing}};
}
