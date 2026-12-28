import * as T from 'three/webgpu';
import {V,group,clamp,fade,mix,TAU,rng,ball} from './lib.js';
import {utensil} from './flatware.js';
import {toolById} from './cutlery.js';
import {shape,stitch,dark} from './figure-mesh.js';
import {mannequinHand} from './figure-hands.js';
import {track,gesture} from './neighbor-motion.js';

const up=V(0,1,0);
const basis=new T.Matrix4(),across=V(),normal=V();
function aim(out,stem,side,twist){
  stem.normalize();
  across.crossVectors(stem,side).normalize().applyAxisAngle(stem,twist);
  normal.crossVectors(across,stem);
  return out.setFromRotationMatrix(basis.makeBasis(across,stem,normal));
}

// A single irregular forkful with the same cream band wrapping around
// all sides. The cake stays seated on the actual triangle rails.
function sampleCake(parent,id){
  const item=group(parent),rand=rng(639);
  const [sponge,cream,glaze]={
    hal:[0x9a2935,0xffe1ad,0xfff4d8],nia:[0xffb837,0xffeacb,0xfff6ca],
    mack:[0x692a1b,0xf1b36c,0x53211c],dot:[0xe46c77,0xffe1b8,0xffd2da]
  }[id];
  const size=24;
  for(const [lo,hi,dye] of [[-5,7,sponge],[7,11,cream],[11,23,sponge],[23,28,glaze]]){
    const rows=[];
    for(let z=lo;z<=hi;z++){
      const fadeTop=fade(24,28,z);
      const r=(1-.11*fade(2,-5,z)-.12*fadeTop)*(1+.067*Math.sin(z*.55));
      rows.push([z,size*r,19*r,0,0,.67]);
    }
    shape(item,dye,rows,35,(v,t,x,z)=>{
      const r=1+.037*Math.sin(x*18+z*11+v.y*.26)+.042*Math.cos(x*9+v.y*.45+z);
      v.x*=r;v.z*=r;
      const amt=.89+.175*rand();
      if(dye===sponge)t.multiplyScalar(.63+.64*rand());else t.multiplyScalar(amt);
      v.y+=1.05*Math.sin(v.x*.19+v.z*.13)+.46*Math.cos(v.z*.47+v.x*.13);
    });
  }
  for(let i=0;i<100;i++){
    const a=rand()*TAU,r=.38+rand()*1.43;
    const x=Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**.68;
    const z=Math.sign(Math.cos(a))*Math.abs(Math.cos(a))**.68;
    ball(item,i%2?sponge:dark(sponge),x*size,(i%3?12:-2)+rand()*9,z*19,r,r*1.18,r,6);
  }
  stitch(item,'Forkful');
  item.rotation.x=Math.PI*.5;
  return item;
}

// Direct the edge of the utensil, not the wrist. During a cut the edge
// leaves the surface on a shallow rising arc and arrives at the mouth
// on a level tangent. The handle is solved back from that path.
// The shoulder and gripping hand fix a circle of possible elbow
// positions. Choose its downward hemisphere, using the character's
// lateral clearance as a coordinate on that circle. A fixed outward
// pole would make the elbow flare as the hand nears the mouth.
function tuck(shoulder,grip,a,b,gap,out){
  const x=grip.x-shoulder.x,y=grip.y-shoulder.y,z=grip.z-shoulder.z;
  const depth=Math.hypot(y,z);
  const span=Math.max(1,Math.sqrt(x*x+depth*depth));
  const along=(a*a-b*b+span*span)/(2*span);
  const ring=Math.sqrt(Math.max(0,a*a-along*along));
  const lateral=(gap+x*along/span)*span/(Math.max(depth,1)*Math.max(18,ring));
  const s=Math.sign(lateral)*(.51*Math.min(1,Math.abs(lateral)/.51)+
    .33*Math.tanh(Math.max(0,Math.abs(lateral)-.51)/.33));
  const l=Math.sqrt(1-s*s);
  const d=1/Math.max(1,depth);
  out.set(-s*depth/span,(s*x*y/span-l*z)*d,(s*x*z/span+l*y)*d);
  // In a near vertical reach the wrist can fold back over the
  // shoulder. Ease to an outside bend as the arm plane goes edge-on.
  const w=fade(100,8,z);
  if(w)out.lerp(end.set(-.72,-.65,-.48),w);
}

const rise=gesture([[0,0],[.089,.112],[.194,.306],[.333,.53],
  [.534,.756],[.737,.904],[.895,.986],[1,1]],.018);
const acrossFace=gesture([[0,0],[.079,.009],[.228,.131],[.47,.458],
  [.672,.702],[.839,.884],[1,1]],.02);
const drawIn=gesture([[0,0],[.074,.006],[.189,.089],[.392,.365],
  [.612,.61],[.84,.872],[.948,.974],[1,1]],.021);
const turn=gesture([[0,0],[.069,.009],[.202,.104],[.373,.312],
  [.559,.598],[.773,.898],[.971,1]],.024);
const travel=gesture([[0,0],[.154,.057],[.318,.235],[.552,.56],
  [.761,.827],[.946,.986],[1,1]],.03);
const retreat=gesture([[0,0],[.081,.147],[.176,.624],[.298,1],
  [.444,.77],[.665,.248],[.864,0]],.017);
const lowerArm=gesture([[0,0],[.126,.013],[.274,.153],[.51,.621],
  [.708,.9],[.843,.99],[.904,1.009],[1,1]],.018);
const rollBack=gesture([[0,0],[.159,.009],[.323,.147],[.561,.554],
  [.734,.848],[.915,.994],[1,1]],.023);
const fullness=track([[0,0],[.084,1],[.482,1],[.518,.846],[.553,.081],[.566,0]]);
const direction=V(),preferred=V(),mid=V(),toSeat=V(),elbowPlane=V(),axis=V(),point=V(),handDir=V();
const desired=V(),palmLocal=V(),rest=V(),end=V(),walkAt=V();
const taster=new T.Quaternion(),orient=new T.Quaternion(),inverse=new T.Quaternion();
const tables={
  hal: {hold:[-381,1000,374],apex:[-88,1270,239],stem:[.103,.979,.144],bend:.047,azimuth:.634,reach:1.03,flex:.402},
  nia: {hold:[-243,1043,307],apex:[-65,1374,188],stem:[-.12,.974,.172],bend:-.069,azimuth:.573,reach:.86,flex:.39},
  mack:{hold:[-250,1090,304],apex:[-171,1398,258],stem:[.037,.992,.142],bend:.005,azimuth:.579,reach:1,flex:.405},
  dot: {hold:[-302,858,267],apex:[-107,1114,224],stem:[.104,.97,.098],bend:.091,azimuth:.569,reach:.766,flex:.4}
};

export function dining(c,limb,env,chain,birthday=false){
  const {upper,lower,mitt}=c,{upperArm:a,forearm:b,palm:p,shoulder}=limb;
  const hal=c.id==='hal',nia=c.id==='nia',mack=c.id==='mack',dot=c.id==='dot';
  const hand=mannequinHand(p,c,true);
  const grip=hand.g,armLength=hand.heel.length()*mitt;
  const f=tables[c.id];
  const mount=group(grip),fork=utensil(),bite=sampleCake(mount,birthday?'hal':c.id);
  mount.add(fork);fork.scale.set(.599,.627,.551);
  fork.setReflections(env);
  const zero=V(0,-204,0),center=V(),contact=V(),seat=V(),d=V(),tipAnchor=V();
  function rails(out,k){
    out.set(0,0,0);
    for(let j=0;j<fork.rails.length;j++)out.add(fork.railPoint(d,j,k));
    return out.divideScalar(fork.rails.length).multiply(fork.scale);
  }
  function setTool(id){
    const item=toolById[id]||toolById.dessert;
    fork.fit(item);fork.animate(1,0);
    // Support of the real steel in the direction of the lips, including
    // the far corner of a broad blade and the closed jaws of the tongs.
    // A center rail alone can miss the outer rim by several centimetres.
    center.copy(zero).multiply(fork.scale);
    rails(contact,10);rails(seat,8);
    let leading=-Infinity;
    for(const mesh of fork.children){
      if(!mesh.visible||!mesh.isMesh)continue;
      const vertices=mesh.geometry.attributes.position;
      for(let i=0;i<vertices.count;i++){
        d.fromBufferAttribute(vertices,i).applyQuaternion(mesh.quaternion).add(mesh.position).multiply(fork.scale);
        leading=Math.max(leading,d.y-.236*(d.x-contact.x));
      }
    }
    contact.y=leading+({dessert:-3.6,mint:-2.8,cherry:2,honey:-3,plum:-3,tongs:2,scoop:0,tide:4,ember:2,melon:3,pizza:2,icecream:4,whisk:2,star:3,golden:-3}[item.id]||0);
    mount.position.copy(contact).sub(center);
    fork.position.copy(contact).negate();
    tipAnchor.copy(seat).sub(contact);
    if(id!=='tongs')tipAnchor.z+=2;
    bite.position.copy(tipAnchor);
  }
  setTool('dessert');

  const tool={grip,fork,bite,mount,setTool,heel:hand.heel,angle:0,wristAxis:V()};
  const localAxis=V();
  const polarity=V(),diff=V(),gripPoint=V();
  const guide=V(),edge=V(),target=V(),lipOrigin=V(),arc=V(),base=V();
  const idle=new T.Quaternion(),anticipate=new T.Quaternion();
  function pose({flow,breath,contact:mouth,head,waist,startHeight,action:k,phaseTime,biteLength,gait,beatPose,pickup,room,toast=0,acting}){
    const {walk,stride,u,high}=gait;
    const result=fullness(k),long=fade(165,380,mount.position.y*mitt);
    const angle=f.azimuth+.164*long;
    const casual=Math.cos(flow*.71);
    const roll=-.132+.039*casual+f.bend;
    const swing=Math.sin(Math.PI*(u-.443))*gait.m.lead;
    const weight=waist.position.y-startHeight;
    // A bent elbow carries the fork across the chest. Keep its handle
    // above the wrist even at the bottom of the walking swing.
    direction.set(.548+f.stem[0]*.34,mack?.17:hal?.139:.189,.651+f.stem[2]*.34);
    direction.x+=.037*Math.cos(flow+.14);
    direction.z+=.045*breath;
    direction.lerp(end.set(.548+.049*swing,(hal?.058:.087)+.046*high,.682+.063*stride),walk);
    if(room)direction.lerp(end.set(.846,.487+.072*long,.091),room);
    if(toast)direction.lerp(end.set(hal?-.125:nia?.221:-.019,.939,.229),toast);
    if(acting){
      direction.x+=acting.forkSide;
      direction.y+=acting.forkTip;
    }
    aim(idle,direction,up,roll+(acting?.forkRoll??0));
    direction.set(Math.sin(angle),.086+.223*long,-Math.cos(angle)).normalize();
    aim(taster,direction,up,-.024+.029*f.bend);
    rest.set(...f.hold);
    rest.x+=18+9*casual+.48*waist.position.x;
    rest.y+=weight+9.8*breath+3*Math.sin(flow*1.64);
    rest.z+=12*Math.sin(flow*.59-.41);
    walkAt.set(-c.shoulder-(hal?153:nia?97:mack?103:122)+.71*waist.position.x,
      c.waist+(hal?414:nia?262:mack?392:268)+weight+19*(1-high)-20*swing,
      (hal?364:nia?300:mack?284:262)-swing*(hal?62:nia?79:mack?71:47));
    rest.lerp(walkAt,walk);
    if(toast){
      // Raise the dessert fork by the grip. Keep the wrist, elbow and
      // shoulder with the usual anatomical solver on the way up.
      rest.x+=toast*(hal?71:19);
      rest.y+=toast*(mack?121:151);
      rest.z-=toast*(mack?69:38);
    }
    if(acting){
      rest.x+=acting.forkX;
      rest.y+=acting.forkY;
      rest.z+=acting.forkZ;
    }
    if(room){
      // Holding a long tool by a wall, rest it across the chest.
      // Take up the space at the elbow before the metal reaches it.
      end.set((hal?-461:nia?-309:mack?-319:-354)+.7*waist.position.x,
        f.hold[1]+weight+65+11*breath,hal?253:nia?216:mack?222:182);
      rest.lerp(end,room);
    }
    // A single continuous clock crosses the end of the cutting stroke.
    // At k=.50 the blade is level and the mouth has already opened.
    const outgoing=clamp((k-.544)/.456,0,1);
    const liftDuration=pickup?(.5-.144)*biteLength+.41*pickup.seconds:1;
    const r=pickup?clamp(1+(phaseTime-.5)*biteLength/liftDuration,0,1):clamp(k*2,0,1);
    const land=fade(.401,.906,r),leave=lowerArm(outgoing);
    const amount=(pickup?rise(r):travel(r))*(1-leave);
    const twist=turn(r);
    base.copy(mount.position).multiplyScalar(mitt);
    edge.copy(base).applyQuaternion(idle).add(rest);
    orient.copy(idle);
    // Approach the mailbox from behind the ferrule. No switch to
    // another grip at the frame where the parcel changes parents.
    if(pickup){
      edge.lerp(pickup.target,pickup.amount);
      orient.slerp(pickup.q,pickup.rotate);
      if(long&&!pickup.remote&&pickup.u<.53){
        // Open the blade slightly to the side on the way down so
        // the long shank doesn't force the elbow into a tight fold.
        const turnOut=.151*long*fade(.015,.225,pickup.u)*fade(.53,.262,pickup.u);
        orient.premultiply(anticipate.setFromAxisAngle(up,turnOut));
      }
      if(pickup.cut)orient.slerp(taster,twist);
    }else{
      orient.slerp(taster,twist);
    }
    orient.slerp(idle,rollBack(outgoing));
    if(!pickup)target.copy(mouth);
    else target.set(...f.apex).lerp(mouth,land);
    const h=pickup?rise(r):travel(r);
    const across=pickup?acrossFace(r):travel(r);
    const back=pickup?drawIn(r):travel(r);
    edge.set(mix(edge.x,target.x,across),mix(edge.y,target.y,h),mix(edge.z,target.z,back));
    const balance=4*h*(1-h);
    if(pickup){
      // The longest blades turn over a wider radius. Tuck the handle
      // in a little while it is parallel with the shoulders.
      edge.x+=balance*(9+long*56);
      // Let the steel follow through under the icing before drawing
      // the hand back. A long handle must not start the pull early.
      edge.z-=balance*(52+long*68)*fade(.047,.315,r);
    }else{
      edge.x-=balance*21;
      edge.z+=balance*(49-46*long)*f.reach;
      edge.y-=balance*(12+29*long);
    }
    if(nia)edge.addScaledVector(diff.set(8,9,23),beatPose.check);
    if(mack)edge.addScaledVector(diff.set(11,19,-16),beatPose.smell);
    // A point on the centerline of the lips. The last few centimetres
    // stay aligned with the opening as the head inclines or turns.
    if(r>.547&&r<1){
      const approach=fade(.547,.886,r);
      const stop=(pickup?(hal?415:nia?429:mack?382:338):246)*(1-drawIn(r));
      const room=fade(3,78,stop)*(mack?26:hal?17:nia?10:8);
      guide.set(-stop*(hal?.19:mack?.151:.163),-room-stop*.086,stop)
        .applyQuaternion(head.quaternion).add(mouth);
      edge.lerp(guide,approach);
    }
    if(outgoing>0){
      // Slide out of the mouth before lowering or turning the fork.
      // As the tip clears the chin the weight settles back into the palm.
      const pull=retreat(outgoing);
      lipOrigin.copy(base).applyQuaternion(taster).negate().add(mouth);
      guide.copy(rest).sub(lipOrigin);
      arc.set(-.202,-.014,1).applyQuaternion(head.quaternion);
      lipOrigin.addScaledVector(arc,(118-long*33)*pull*f.reach);
      lipOrigin.addScaledVector(guide,leave);
      lipOrigin.x-=28*4*leave*(1-leave);
      lipOrigin.y-=25*4*leave*(1-leave);
      edge.copy(base).applyQuaternion(orient).add(lipOrigin);
    }
    toSeat.copy(base).applyQuaternion(orient);
    desired.copy(edge).sub(toSeat);
    if(long&&pickup&&!pickup.remote&&!pickup.cut){
      // An extended blade sweeps a wide circle. Lead it from the
      // handle through the early part of the stroke, then transfer to
      // the tine path as the load goes on. Avoid winding up backwards.
      const u=pickup.u;
      guide.copy(base).applyQuaternion(pickup.spot.q).negate().add(pickup.spot.tip);
      const wind=fade(0,.581,u);
      guide.lerpVectors(rest,guide,wind);
      guide.y+=48*wind*(1-wind)*4;
      guide.x-=14*wind*(1-wind)*4;
      // Pitching a long utensil changes its projected length by several
      // centimetres. Anticipate that change while the edge is in the
      // air. From the downstroke on, advance the edge continuously.
      const start=rest.z+direction.copy(base).applyQuaternion(idle).z;
      const raised=mix(start,pickup.spot.tip.z-86,fade(0,.284,u));
      guide.z=mix(raised,pickup.target.z,fade(.25,.556,u))-toSeat.z;
      desired.lerp(guide,long*fade(.581,.29,u));
    }
    // The elbow hangs in a narrow corridor alongside the ribs. During
    // the cut the upper arm opens a little, then the forearm curls up
    // under the weight of the loaded fork. A reach to a distant wall
    // can take the elbow out of this corridor without stretching a bone.
    const entry=pickup?pickup.lean*(1-rise(r)):0;
    const clear=(hal?129:nia?61:mack?68:111)+(hal?63:nia?64:mack?65:58)*entry+
      (hal?-26:nia?3:mack?-13:-18)*amount+22*long+7*walk;
    const rib=shoulder.x-waist.position.x+(hal?478:nia?220:mack?220:321);
    const guard=.5*(rib-clear+Math.hypot(17,rib-clear));
    const clearance=clear+guard*(1-amount*(hal?.6:1))*(1-.79*entry);
    tool.carry=clearance;
    // Solve to the grip centre. The last link is the palm, not part of
    // the forearm. Bound wrist flexion and let the elbow take the rest.
    const solve=ang=>{
      const total=Math.sqrt(lower*lower+armLength*armLength+2*lower*armLength*Math.cos(ang));
      gripPoint.copy(desired);
      tuck(shoulder,gripPoint,upper,total,clearance,polarity);
      chain(shoulder,gripPoint,polarity,upper,total,a,b);
      axis.subVectors(gripPoint,b.position).normalize();
      return total;
    };
    solve(0);
    inverse.copy(orient).invert();
    const heel=hand.cradle(palmLocal.copy(axis).applyQuaternion(inverse));
    preferred.copy(heel).normalize().negate().applyQuaternion(orient);
    const delta=Math.acos(clamp(preferred.dot(axis),-1,1));
    const flex=Math.min(f.flex,.815*delta);
    const total=solve(flex);
    elbowPlane.copy(preferred).addScaledVector(axis,-preferred.dot(axis)).normalize();
    const sinFlex=lower*Math.sin(flex)/total;
    handDir.copy(axis).multiplyScalar(Math.sqrt(1-sinFlex*sinFlex)).addScaledVector(elbowPlane,sinFlex);
    p.position.copy(gripPoint).addScaledVector(handDir,-armLength);
    p.quaternion.copy(orient);
    b.quaternion.setFromUnitVectors(point.subVectors(b.position,a.position).normalize(),
      mid.subVectors(p.position,b.position).normalize()).multiply(a.quaternion);
    palmLocal.copy(handDir).multiplyScalar(armLength/mitt).applyQuaternion(inverse);
    // The arm and palm meet on the same cross-section, halfway through
    // the wrist bend. Keep this independent of where the tines point.
    tool.wristAxis.subVectors(p.position,b.position).normalize().add(handDir).normalize();
    const pressure=pickup?fade(.325,.525,pickup.u)*(.29+.71*fade(.818,.588,pickup.u)):
      .29*fade(0,.09,k);
    hand.flex(palmLocal,pressure*fade(.683,.445,k),localAxis.copy(tool.wristAxis).applyQuaternion(inverse));
    tool.angle=flex;
    tool.extension=diff.subVectors(desired,gripPoint).length();
    const grip=pickup?fade(.396,.62,pickup.u):fade(0,.061,k);
    const close=grip*fade(.733,.572,k);
    const dispense=fade(.39,.53,k)*fade(.72,.56,k);
    fork.animate(close,dispense,fork.item.id==='whisk'?2*Math.PI*fade(.1,.36,k):0);
    bite.visible=!pickup&&result>.001;
    bite.scale.setScalar(.001+(.48+.45*result)*.854*result**.42);
    bite.position.copy(tipAnchor);
    if(k>.482){
      bite.position.y+=(1-result)*(21-tipAnchor.y);
      bite.position.z+=4.8*(1-result);
    }
  }
  tool.pose=pose;
  return tool;
}
