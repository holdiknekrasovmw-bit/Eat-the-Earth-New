import * as T from 'three/webgpu';
import {neighborFor} from './neighbors.js';
import {V,group,clamp,fade,TAU,mix} from './lib.js';
import {portrait} from './figure-face.js';
import {dress,pelvis,sleeve,trousers,shoeModel} from './figure-outfit.js';
import {locomotion,motion,track,gesture as cue} from './neighbor-motion.js';
import {performanceAt} from './neighbor-acting.js';
import {mannequinHand} from './figure-hands.js';
import {dining} from './neighbor-dining.js';

const down=V(0,-1,0);
const axis=V(),pole=V(),line=V(),basis=new T.Matrix4();
const mouth=V(),back=V(),tangent=V(),thumb=V();
const elbow=V(),relaxed=V(),fore=V(),gesture=V();
const pivot=new T.Quaternion();
const touch=V(),offset=V(),reachPin=V(),rotation=new T.Quaternion();
function palmRotation(out){
  tangent.normalize().negate();
  thumb.crossVectors(back,tangent).normalize();
  back.crossVectors(tangent,thumb);
  return out.setFromRotationMatrix(basis.makeBasis(back,tangent,thumb));
}
// Two-bone solve in the actor's frame. The player transform contains
// scale, position and local up on the globe, never the joint lengths.
function chain(base,tip,pin,a,b,proximal,distal){
  axis.subVectors(tip,base);
  const d=clamp(axis.length(),Math.abs(a-b)+.001,a+b-.001);
  axis.normalize();
  tip.copy(base).addScaledVector(axis,d);
  const along=(a*a-b*b+d*d)/(2*d);
  pole.copy(pin).addScaledVector(axis,-axis.dot(pin)).normalize();
  proximal.position.copy(base);
  distal.position.copy(base).addScaledVector(axis,along)
    .addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along)));
  proximal.quaternion.setFromUnitVectors(down,line.subVectors(distal.position,base).normalize());
  distal.quaternion.setFromUnitVectors(line,axis.subVectors(tip,distal.position).normalize())
    .multiply(proximal.quaternion);
}
function pointOn(out,node,x,y,z){
  return out.set(x,y,z).applyQuaternion(node.quaternion).add(node.position);
}

export function makeNeighbor(id,reflection=null,birthday=false){
  const c=neighborFor(id),root=group(null,0,0,0,0,c.name),body=group(root);
  body.scale.setScalar(.001);
  const chest=group(body),head=group(body),waist=group(body);
  const drape=dress(chest,c,waist);
  const swish=pelvis(waist,c);
  const expression=portrait(head,c,birthday);
  const sole=shoeModel(c);
  const limbs=[-1,1].map(side=>{
    const upperArm=group(body),forearm=group(body),palm=group(body);
    const bendArm=sleeve(upperArm,forearm,c,side);
    palm.scale.setScalar(c.mitt);
    const release=side>0?mannequinHand(palm,c,false,birthday):null;
    const femur=group(body),calf=group(body),foot=group(body);
    const bendLeg=trousers(femur,calf,c,side,waist);
    const sneaker=sole.clone();
    if(side>0)sneaker.scale.x*=-1;
    foot.add(sneaker);
    return {side,release,bendArm,bendLeg,upperArm,forearm,palm,femur,calf,foot,shoulder:V(),hip:V()};
  });
  const right=limbs[0],tool=dining(c,right,reflection,chain,birthday);
  const {setTool}=tool;
  body.traverse(o=>{
    if(!o.isMesh)return;
    o.castShadow=o.receiveShadow=true;
    o.layers.enable(4);
  });
  const legMotion=locomotion(c,waist,limbs);
  const kneePole=V();
  const {phase,upper,lower,thigh,shin}=c;
  const hal=c.id==='hal',nia=c.id==='nia',mack=c.id==='mack',dot=c.id==='dot';
  const biteLength=motion[c.id].action;
  const skull=hal?V(0,-126,-11):nia?V(0,-74,-24):mack?V(0,-83,-37):V(0,-97,-12);
  const cervical=V(),headOffset=V();
  // Clearances at the ribs and hips, followed by the neutral shoulder
  // and forearm angles. The left arm hangs under its own weight. In
  // particular, the fingertips must clear the flared skirts and shorts.
  const [rib,hip,hang,curl,travel]=hal?[469,389,-.105,.367,.341]:
    nia?[268,327,-.133,.282,.436]:mack?[246,257,-.151,.29,.442]:[327,369,-.164,.269,.325];
  const sway=hal?1.64:nia?1.93:mack?1.76:2.08;
  function freeArm(limb,gait,flow,breath,bend,act,beatPose,lean,acting){
    const {upperArm:a,forearm:b,palm:p,shoulder,release}=limb;
    const {u,walk,rest,support,m}=gait;
    const {reach}=beatPose;
    const press=(nia?.65*beatPose.check:mack?.62*beatPose.smell:.16*act)+.72*bend+.8*lean;
    // Walking is a pendulum pivoting at the clavicle. The elbow leads
    // the wrist by a fraction of a step. At rest the reach of the
    // other arm draws this one back, with a softer delayed recovery.
    const beat=m.lead*Math.cos((u-.083)*Math.PI);
    const drag=m.lead*Math.cos((u-.232)*Math.PI);
    const phase=Math.sin(flow*.723);
    // A free hand leads with the elbow. Elevate the upper arm first,
    // fold the lower arm on its own arc and roll the palm last.
    const sign=(acting?.sign??0)*(1-reach);
    let lift=hang+travel*beat*walk+rest*(.043*phase-.093*lean-.056*act);
    let bendElbow=curl+travel*drag*walk+.064*Math.max(0,drag)*walk+
      rest*(.049*breath+.072*act-.051*lean+.047*press);
    const side=waist.position.x;
    const away=side+rib+5*phase+9*press+11*walk;
    let out=clamp((away-shoulder.x)/upper,.08,.78);
    if(sign){
      const first=sign*(1.38-.38*sign);
      lift=mix(lift,acting.raise,first);
      out=mix(out,acting.reach,first);
      bendElbow=mix(bendElbow,acting.fold,sign);
    }
    const arcUp=upper*Math.sqrt(1-out*out);
    elbow.copy(shoulder);
    elbow.x+=upper*out;
    elbow.y-=arcUp*Math.cos(lift);
    elbow.z+=arcUp*Math.sin(lift);
    const x=side+hip+6*breath+7*press+(dot?29:13)*walk;
    let inward=clamp((x-elbow.x)/lower,-.36,.38);
    if(sign)inward=mix(inward,acting.inward+.462*acting.wiggle,sign);
    const arcLow=lower*Math.sqrt(1-inward*inward);
    relaxed.copy(elbow);
    relaxed.x+=inward*lower;
    relaxed.y-=arcLow*Math.cos(bendElbow);
    relaxed.z+=arcLow*Math.sin(bendElbow);
    const pin=fore.subVectors(elbow,shoulder).normalize();
    const mixPose=walk;
    if(reach){
      if(dot){
        // Plant the index pad on the outer rim, then lift with the frame.
        tangent.set(-.36,.868,-.337);
        back.set(.79,.186,.646);
        palmRotation(rotation).premultiply(head.quaternion);
        offset.set(-19,-143,29).multiplyScalar(c.mitt).applyQuaternion(rotation);
        pointOn(touch,head,173,26+beatPose.slide,133).sub(offset);
        reachPin.set(.56,-1,.252);
      }else{
        // Follow the moving front of the polo through the swallow.
        tangent.set(-.867,-.371,.264);
        back.set(.37,.089,.94);
        palmRotation(rotation).premultiply(chest.quaternion);
        pointOn(touch,chest,201,126+13*beatPose.tap,354+27*beatPose.tap);
        reachPin.set(.89,-.45,1.43);
      }
      relaxed.lerp(touch,reach);
      const arc=Math.sin(Math.PI*reach);
      relaxed.x+=arc*(dot?34:101);
      relaxed.z+=arc*(dot?104:133);
      if(dot)relaxed.y+=19*arc*(1-reach)*(1-mixPose);
      pin.lerp(reachPin,reach);
      pin.z+=arc*(dot?-.082:.105);
    }
    chain(shoulder,relaxed,pin,upper,lower,a,b);
    p.position.copy(relaxed);
    // Local -Y follows the fingers, +X is the back of the left hand.
    // Keep the palm soft and mostly vertical, with only a little lag
    // behind the wrist as the arm swings. Thumb faces forward.
    tangent.subVectors(p.position,b.position).normalize();
    tangent.x=mix(tangent.x,hal?-.127:dot?.091:-.061,.68);
    tangent.z-=.085+.119*drag*walk+.022*phase;
    back.set(1,.062-.037*press,(hal?.26:dot?.103:.18)+.071*beat*walk+.043*phase);
    tangent.normalize();
    if(sign){
      // Track the forearm during a large rotation. Using a constant
      // world-space start pose here would turn the wrist inside out.
      const w=bendElbow+acting.wrist*sign;
      const across=clamp(inward+acting.wiggle*sign,-.813,.853);
      const span=Math.sqrt(1-across*across);
      gesture.set(across,-Math.cos(w)*span,Math.sin(w)*span);
      tangent.lerp(gesture,sign).normalize();
      back.lerp(gesture.set(1,.02,.052),sign).applyAxisAngle(tangent,sign*acting.roll);
    }
    if(dot&&reach){
      // A direct rotation from palm down to palm up takes the fingers
      // through the sleeve. Follow the forearm around the outside arc.
      palmRotation(p.quaternion);
      tangent.set(-.268,.168-.211*walk,.961);
      back.set(.951,.14,.329);
      palmRotation(pivot);
      const turn=reach+.153*reach*(1-reach);
      p.quaternion.slerp(pivot,turn).slerp(pivot.slerp(rotation,turn),turn);
    }else{
      palmRotation(p.quaternion);
      if(reach)p.quaternion.slerp(rotation,reach);
    }
    const fingers=acting?.fingers??.092;
    release.flex(null,mix(-.168-.05*press+.025*breath-.087*drag*walk,fingers,sign)*(1-reach));
  }
  function pose({t=0,walk=0,step=t,strideScale=1,route=null,crouch=0,chew=0,look=0,pitch=0,blink=null,pickup=null,room=0,
    toast=0,blow=0,acting=null}={}){
    const flow=t*sway+phase;
    const breath=.826*Math.sin(flow)+.174*Math.cos(1.71*flow);
    const phaseTime=pickup&&pickup.u<1?.144-(1-pickup.u)*pickup.seconds/biteLength:chew;
    const beatPose=performanceAt(c.id,clamp(phaseTime,0,1));
    const {k}=beatPose;
    const lean=pickup?.lean||0,watch=(pickup?.watch||0)*fade(.328,.084,k);
    const attend=pickup?fade(.004,.351,pickup.u)*fade(.363,.131,k):0;
    const act=leanIn(k),anticipate=appraise(k),swallow=gulps(k);
    const pressure=cheek(k)+blow+(acting?.full??0);
    const nod=chewBeats(k)*(mack?1.12:nia?.84:1);
    const dip=sink(k)*(nia?.8:mack?1.1:dot?.76:1)+nod*.86+lean*(dot?22:32);
    const gait=legMotion(step,walk,route,breath,dip,act,strideScale);
    body.position.z=gait.delta*.001;
    // The shoes keep their planted contacts. Sit the pelvis back
    // between them before solving both knees on the crouching walk.
    if(acting){
      // Keep both shoes planted. Use the knees to absorb weight, then
      // solve the legs from the new pelvis position.
      const x=acting.shift,y=-acting.dip-Math.abs(x)*.094;
      const z=-.33*acting.dip;
      waist.position.add(offset.set(x,y,z));
      for(const leg of limbs)leg.hip.add(offset);
    }
    if(crouch){
      const sink=c.thigh*.69*crouch,shift=c.thigh*.285*crouch;
      waist.position.y-=sink;waist.position.z-=shift;
      for(const leg of limbs){leg.hip.y-=sink;leg.hip.z-=shift}
    }
    const {u,walk:moving,turn,rest,support,stride,high,m}=gait;
    const attitude=(hal?-.082:nia?-.048:mack?.049:-.054)*rest;
    const loose=1-moving*.5;
    chest.position.copy(waist.position);
    chest.rotation.set(attitude+.264*crouch+.01*breath+(m.lean+.089*(strideScale-1))*moving+(hal?.148:nia?.117:mack?.149:.133)*act-.026*swallow,
      (hal?.127:nia?.203:mack?-.13:-.12)*rest+.017*Math.sin(flow*.56)-.86*turn+.077*act-.052*anticipate,
      (hal?.012:nia?.047:mack?.063:-.032)*rest-.043*support+.009*Math.cos(flow)*loose+.029*act,'YXZ');
    if(lean||attend){
      chest.rotation.y=mix(chest.rotation.y,.159,lean+(1-lean)*.42*attend);
      chest.rotation.x+=(mack?.19:.232)*lean;
      chest.rotation.z=mix(chest.rotation.z,.076,lean);
    }
    if(acting){
      chest.rotation.x+=acting.lean;
      chest.rotation.z+=acting.side;
      chest.rotation.y+=acting.turn;
    }
    swish(moving*m.lead*Math.sin(Math.PI*(u-.22)),stride,moving*(.62+.38*high));
    // Stabilise the eyes during a stride. Weight transfer happens below
    // the shoulders while the gaze leads the hand into the bite.
    const restYaw=look+(mack?-.147:nia?.218:dot?-.122:.128)*rest;
    const ack=attention((t+(hal?0:nia?2.13:mack?4.08:6.8))%10.62);
    const turnIn=hal?-.167:nia?-.195:mack?-.191:-.162;
    const glance=acting?0:ack*(1-anticipate)*rest*(1-fade(.001,.14,k)*fade(.998,.799,k))*(1-watch);
    const freeYaw=mix(restYaw,look*.41,moving);
    head.rotation.set((hal?-.031:nia?-.049:mack?.009:-.068)*rest+pitch+beatPose.pitch+.011*Math.sin(flow*.71)+
      .023*moving+.016*glance+(hal?.137:nia?.188:mack?.133:.149)*anticipate+
      .039*act-.058*swallow+.012*nod+.006*moving*Math.cos(u*TAU),
      mix(freeYaw,turnIn,anticipate)+.021*Math.sin(flow*.61)+.093*glance-.04*stride-
      (hal?.134:nia?.14:mack?.053:.067)*act+beatPose.yaw,
      (hal?-.052:nia?-.069:mack?.118:.075)*rest+Math.cos(flow)*.013-.016*support+
      (hal?.046:nia?-.028:mack?-.047:.047)*anticipate-.032*swallow+beatPose.tilt,'YXZ');
    if(watch||attend){
      head.rotation.y=mix(head.rotation.y,(hal?-.29:-.251)+.055*fade(.68,.992,pickup.u),attend);
      head.rotation.x=mix(head.rotation.x,(hal?.321:nia?.424:mack?.402:.39)+.049*lean,watch);
      head.rotation.z=mix(head.rotation.z,nia?-.067:mack?.061:-.028,watch);
    }
    if(acting)head.rotation.z+=acting.tilt;
    // Let the head turn towards the utensil. The face meets a spoon
    // almost squarely, and a wider server rests on its leading edge.
    const widthBias=fade(163,357,tool.mount.position.y*c.mitt);
    const facing=fade(.116,.468,k)*fade(.862,.565,k);
    head.rotation.y=mix(head.rotation.y,-.367-.22*widthBias-(hal?.043:0),facing);
    // Pose the base of the skull in the frame of the moving clavicle.
    // Rotating the mesh at eye height buries the chin in the collar.
    cervical.set(-5.5*act-4.2*watch,2.8*watch-1.7*act+1.37*swallow,
      (hal?24:18)*watch+10*anticipate+(hal?17:13)*act-3.2*swallow);
    drape(cervical);
    head.position.set(0,c.eye-c.waist,c.neck).add(skull).add(cervical)
      .applyQuaternion(chest.quaternion).add(chest.position)
      .sub(headOffset.copy(skull).applyQuaternion(head.quaternion));
    head.position.y+=moving*(m.rise*(.5-high)*.35)-.62*nod;
    const beatEye=((t+phase+.75)%(hal?4.35:nia?3.64:mack?5.23:3.78))-(hal?3.57:nia?2.56:mack?4:2.445);
    const lid=blink??Math.max(fade(-.073,-.005,beatEye)*fade(.132,.021,beatEye)*(1-fade(.235,.395,k)*fade(.998,.841,k))*(1-anticipate),
      shut(k)*(nia?1:mack?.75:1),fade(.83,.875,k)*fade(.938,.886,k)*(dot?.97:hal?.59:.04));
    const jaw=clamp(openJaw(k)+.143*blow+(acting?.open??0),0,1);
    expression(flow,jaw,lid,{gait,interest:mix(anticipate,1.42,watch)+(acting?.brow??0),bite:act,
      glance:glance-1.13*watch,nod,swallow,pressure,beatPose,k,lag:pickup?lag(pickup.u):0,acting});
    pointOn(mouth,head,...c.mouth);
    for(const l of limbs){
      const {side:s,femur,calf,foot,shoulder,hip}=l;
      kneePole.set(s*(.217-.141*moving)+(nia?.143:mack?-.335:0)*rest,0,1);
      if(mack&&s<0&&crouch){
        // Draw the working knee in over the planted foot as Mack
        // squats. His forearm needs to pass outside the knee.
        kneePole.x=mix(kneePole.x,-.018,fade(.087,.58,crouch));
      }
      chain(hip,foot.position,kneePole,thigh,shin,femur,calf);
      pointOn(shoulder,chest,c.shoulder*s,c.shoulderY,0);
      if(acting){
        shoulder.y+=s>0?acting.shoulder:acting.forkY*.071+12*toast;
        shoulder.z+=s>0?13*acting.sign:.149*acting.forkZ;
      }
      if(s<0){
        // Protraction of the working shoulder leads the reach. The neck
        // and shoulder blade settle once the load is over the forearm.
        shoulder.x+=4*lean+5*act;
        shoulder.y-=8*lean-3*act;
        shoulder.z+=22*lean+7*act;
      }
      if(s>0)freeArm(l,gait,flow,breath,act,anticipate,beatPose,lean,acting);
      else tool.pose({flow,breath,contact:mouth,head,waist,startHeight:c.waist,action:k,phaseTime,biteLength,gait,beatPose,pickup,room,toast,acting});
      l.bendArm(tool.wristAxis);l.bendLeg();
    }
    return root;
  }
  pose();
  return {root,body,birthday,look:c,chest,waist,head,limbs,tool,pose,setTool};
}

// Effort and expression are timed independently. Look, inspect, raise,
// meet the tines, chew twice and swallow with a late catch in the head.
const lag=cue([[0,0],[.181,.31],[.414,-.43],[.527,-.2],[.699,.77],[.84,-.29],[1,0]]);
const appraise=cue([[0,0],[.096,.424],[.199,1],[.311,.873],[.434,.598],[.523,.516],[.615,.328],[.772,0]]);
const leanIn=cue([[0,0],[.142,.046],[.291,.291],[.412,.784],[.497,1],[.561,.972],[.677,.365],[.82,0]]);
const sink=cue([[0,0],[.213,2.7],[.377,4.3],[.51,8.6],[.682,1.4],[.845,-1],[1,0]]);
const openJaw=cue([[0,0],[.305,0],[.38,.484],[.466,.987],[.495,1],[.532,.91],[.559,.684],[.582,.349],[.616,0]],.009);
const shut=cue([[0,0],[.452,0],[.529,1],[.573,1],[.668,.166],[.776,0]],.01);
const cheek=cue([[0,0],[.507,0],[.6,1],[.692,.797],[.77,.647],[.871,.17],[.942,0]],.014);
const chewBeats=cue([[0,0],[.562,0],[.604,.526],[.653,-.963],[.707,.942],[.762,-.752],[.804,.52],[.896,0]],.012);
const gulps=cue([[0,0],[.718,0],[.84,1],[.911,.484],[1,0]]);
const attention=track([[0,0],[1.319,0],[1.675,.84],[2.567,1],[2.958,0],[5.48,0],[5.923,-.82],[6.159,-1],[6.622,0],[10.62,0]]);
