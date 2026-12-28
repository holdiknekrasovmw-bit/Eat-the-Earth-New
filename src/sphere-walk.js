import * as T from 'three/webgpu';
import {V,clamp,fade,PI,mix} from './lib.js';
import {posture,upright} from './growth.js';
import {walkUnit} from './dimensions.js';
import {R,B,center,outward,radiusAt,atCoordinates} from './earth-space.js';
const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
const Q=()=>new T.Quaternion();

// One tangent frame for the player's entire walk. The sky frame is
// transported by footsteps too, but never by turning the mouse.
export function sphereWalk(map,geo,options){
  const frame=Q(),sky=Q(),turn=Q(),spin=Q(),axis=V();
  const up=V(),right=V(),back=V(),p=V(),q=V(),v=V();
  const footing={frame,right,back,up,pitch:0,radius:R,ground:B};
  let pitch=-.8,height=0,floor=B,wanted=B,kneeling=false;
  let phase=0,bob=0,walked=0,gap=0,settle=null;
  let falling=0,landing=0,free=false;
  let flight=null,perched=false;
  let pick,camera,checkFloor=true,focus=null;
  let lastBody=0,offset=0,finishing=false,climbing=false;
  let gaze=0;
  const surface=V();
  const street=n=>n.y>0&&Math.abs(n.x)*B<map.halfX*n.y&&Math.abs(n.z)*B<map.halfZ*n.y;
  // Once a single step clears even the lighthouse, walking the global
  // terrain needs no neighbourhood triangle queries.
  const nearby=n=>n.y>0&&camera.bodySize<320&&
    (street(n)||map.obstacles?.inValley?.(B*n.x/n.y,B*n.z/n.y));
  function axes(){
    right.copy(X).applyQuaternion(frame);
    up.copy(Y).applyQuaternion(frame);
    back.copy(Z).applyQuaternion(frame);
  }
  function eye(s,low=false){return s*posture(s,low)}
  function ahead(s){
    // A relaxed gaze just below the local horizon at continental scale.
    // Only used to seed a view. Walking and growing never force a pitch.
    return mix(-1.096,-.663,fade(0,1,Math.log(s/(.044*R))/Math.log(12)));
  }
  function place(cam=camera,low=kneeling){
    camera=cam;
    if(!cam)return;
    if(kneeling!==low){gaze++;kneeling=low;offset=0;if(options.still)height=eye(cam.bodySize,low)}
    axes();
    if(!height)height=eye(cam.bodySize,low);
    footing.pitch=pitch;footing.ground=floor;footing.height=height;
    cam.footing=footing;
    cam.up.copy(up);
    cam.position.copy(up).multiplyScalar(floor+height+bob).add(center);
    cam.quaternion.copy(frame).multiply(turn.setFromAxisAngle(X,pitch));
    cam.updateMatrixWorld(true);
  }
  function groundAt(n,normal=null){
    const near=street(n);
    if(normal)normal.copy(n);
    if(near&&(!pick?.dug?.(n)||camera.bodySize<14)){
      const x=B*n.x/n.y,z=B*n.z/n.y;
      if(normal)normal.copy(Y);
      const ground=normal?map.floor(x,z):map.footing(x,z,Math.atan2(back.x,back.z));
      return (B+ground)/n.y;
    }
    // A fresh cavity on an upper wall has a horizontal ledge. A ray
    // descending from space must not lift the player straight onto it.
    // Like intact roofs, raised filling is reached by stepping or jumping.
    const on=pick?.support(n,R,normal,near,nearby(n)?geo.height(n)+.15:Infinity);
    return on??geo.height(n);
  }
  function inspect(sample=null){
    if(!checkFloor)return;
    checkFloor=false;
    const ground=sample??groundAt(up);
    if(ground<=0){
      // There is no supporting surface on this ray, even at the core.
      // Only a cut or a loaded save can leave the player over a gap.
      if(pick?.edge)gap=Math.max(gap,.001);
      return;
    }
    gap=0;
    const last=wanted;
    wanted=ground;
    // A small hole fits between the feet. A deep cut gets a real
    // descent rather than leaving the eyes at the old surface radius.
    const s=camera.bodySize;
    if(!flight&&(perched||walked&&s>=2.35)){
      // A giant can step over a stump or onto a low roof. Keep their
      // feet on the actual remaining surface, including after a cut.
      const low=ground*up.y-B;
      // The camera eases up a step over several frames. Test from the
      // soles on the new surface throughout that ease.
      const high=perched?Math.max(floor,last)*up.y-B+.083*Math.min(s,2):low+.213*s;
      const top=nearby(up)&&high>low&&map.obstacles?.rayHeight?.(B*up.x/up.y,B*up.z/up.y,low+.001,high);
      if(typeof top==='number'){
        perched=true;wanted=(B+top)/up.y;
        return;
      }
      if(perched){
        perched=false;
        if(floor-wanted>.12*s)flight={v:0,g:11.625*walkUnit(s)};
      }
    }
    if(ground<geo.height(up)-.012*s){
      const step=Math.min(.28,height/Math.max(R*.33,ground));
      const heel=side=>groundAt(surface.copy(up).addScaledVector(back,.17*step)
        .addScaledVector(right,side*.109*step).normalize());
      wanted=Math.max(ground,Math.min(ground+height*.132,Math.max(heel(-1),heel(1))));
    }
  }
  function align(rotation,tilt,low=false,h=null,illumination=null){
    gaze++;
    flight=null;perched=climbing=false;
    settle=focus=null;gap=phase=bob=walked=falling=landing=0;free=false;
    frame.copy(rotation).normalize();axes();
    if(illumination)sky.copy(illumination);else sky.setFromUnitVectors(Y,up);
    pitch=clamp(tilt,-PI*.5,1.49);kneeling=low;
    lastBody=camera?.bodySize||1;
    height=h??eye(lastBody,low);
    offset=height-eye(lastBody,low);
    wanted=geo.height(up);checkFloor=true;inspect();floor=wanted;
    place();
  }
  function pose(cam,[x,y,z,a,b,c],grown=false){
    camera=cam;
    const n=outward(V(x,y,z)),look=V(a-x,b-y,c-z).normalize();
    const azimuth=V().crossVectors(look,n);
    if(azimuth.lengthSq()<1e-14)azimuth.crossVectors(n,Z);
    if(azimuth.lengthSq()<1e-14)azimuth.crossVectors(n,X);
    azimuth.normalize();
    const m=new T.Matrix4().makeBasis(azimuth,n,V().crossVectors(azimuth,n));
    const k=fade(1,3.5,cam.bodySize);
    const tilt=Math.asin(clamp(look.dot(n),-1,1));
    align(Q().setFromRotationMatrix(m),grown?mix(tilt,ahead(cam.bodySize),k):tilt);
    const initial=radiusAt(V(x,y,z))-floor;
    if(!grown||k<1){
      height=Math.max(.09, grown?mix(initial,height,k):initial);
      offset=height-eye(cam.bodySize,kneeling);
    }
    place();
  }
  function look(x,y){
    if(!x&&!y)return;
    gaze++;
    focus=null;
    if(x)frame.multiply(turn.setFromAxisAngle(Y,-x)).normalize();
    pitch=clamp(pitch-y,-PI*.5,1.49);
    place();
  }
  function stride(x,z,dt){
    const d=Math.hypot(x,z);
    if(d<1e-8)return;
    gaze++;
    focus=null;
    // Walk a great circle. Its rotation transports the tangent axes
    // across any meridian and both poles without introducing roll.
    axis.set(z/d,0,-x/d).applyQuaternion(frame);
    spin.setFromAxisAngle(axis,d/Math.max(R*.40,floor));
    q.copy(up).applyQuaternion(spin);
    if(nearby(up)||nearby(q)){
      // The street surface is flat, while valley foot heights must come
      // from the current radial support, including jumps and cut terrain.
      p.copy(up).multiplyScalar(B/up.y);
      q.multiplyScalar(B/q.y);
      p.y=camera.position.y;
      const base=(perched?Math.max(floor,wanted):floor)*up.y-B;
      map.move(p,q.x-p.x,q.z-p.z,flight?base:undefined,
        flight||perched||!street(up)?base:undefined);
      spin.setFromUnitVectors(up,p.setY(B).normalize());
      q.copy(p);
    }
    let support=groundAt(q);
    if(!(support>0)){
      // Slide along a cut's lip when possible. Never advance across a
      // through-hole as though the uncut sphere still supported us.
      const sweep=d/Math.max(R*.40,floor);
      const a=Math.abs(x)>Math.abs(z)?1:-1;
      for(const dir of [a,-a]){
        axis.set((.39*z+.44*dir*x)/d,0,(-.39*x+.44*dir*z)/d)
          .normalize().applyQuaternion(frame);
        spin.setFromAxisAngle(axis,sweep*.56);
        q.copy(up).applyQuaternion(spin);
        support=groundAt(q);
        if(support>0)break;
      }
      if(!(support>0))return;
    }
    if(camera.bodySize>40&&support-floor>height*.42){
      // A near-vertical wall takes time to climb. Raise the body on
      // the low side until a step onto the lip can clear the forehead.
      climbing=true;
      floor=Math.min(support,floor+height*dt*4.7);
      return;
    }
    frame.premultiply(spin).normalize();
    sky.premultiply(spin).normalize();
    axes();checkFloor=true;walked+=d;inspect(support);
  }
  function findEdge(instant=false,finish=false){
    if(settle)return true;
    const glide=camera.bodySize>=900000;
    let target,endGround;
    if(glide&&!finish&&floor-wanted>height*.58){
      // Prefer a nearby level rim over the steep inner wall directly
      // below the eyes. This search runs only when a cut costs a ledge.
      for(const radius of [.32,.68,1.2]){
        for(let i=0;i<6;i++){
          const angle=i*PI/3,sweep=radius*camera.bodySize/R;
          q.copy(up).addScaledVector(back,-sweep*Math.cos(angle))
            .addScaledVector(right,sweep*Math.sin(angle)).normalize();
          const support=groundAt(q);
          if(support>0&&support>=floor-height*.2){
            target=q;endGround=support;break;
          }
        }
        if(target)break;
      }
    }
    // If there is no nearby rim, choose a broad piece with filling
    // underneath. A close triangle can be miles down inside the hole.
    target??=pick?.edge?.(up,finish||glide);
    if(!target)return false;
    endGround??=groundAt(target);
    if(!(endGround>0))return false;
    flight=null;perched=false;
    focus=null;
    const delta=Q().setFromUnitVectors(up,target);
    if(instant){
      align(delta.clone().multiply(frame),pitch,kneeling,null,delta.multiply(sky));return true;
    }
    const angle=up.angleTo(target);
    const along=V(delta.x,delta.y,delta.z).normalize();
    const length=angle*Math.max(endGround,floor);
    settle={along,angle,from:floor,to:endGround,t:0,prior:0,
      arc:glide?0:Math.min(length*.19,height*.22),
      duration:glide?Math.min(1.75,.72+1.05*angle+.65*Math.abs(endGround-floor)/R):
        Math.min(1.58,.275+.65*angle+.22*Math.abs(endGround-floor)/R)};
    return true;
  }
  function afterBite(ratio,pulling=false){
    finishing=ratio>.79;free=pulling;
    if(settle)return;
    checkFloor=true;inspect();
    // At planetary scale deep craters can swallow the entire player.
    // Transfer to a real adjacent surface while the fork returns.
    if(gap||!flight&&camera.bodySize>=900000&&floor-wanted>height*.58)
      findEdge(options.still,finishing);
  }
  function grownPose(s){
    if(s===lastBody)return [pitch,height];
    const rise=eye(s,kneeling)-eye(lastBody,kneeling);
    if(!focus||settle||s>=600||rise<=0)return [pitch,height+rise];
    // Follow a centred bite only until the player turns. Aiming and
    // growing are independent, even at very low frame rates.
    v.subVectors(focus,camera.position);
    const forward=-v.dot(back),vertical=v.dot(up);
    if(forward<=0)return [pitch,height+rise];
    const start=Math.atan2(vertical,forward),follow=1-fade(380,600,s);
    const tilt=Math.max(-PI*.5,pitch+follow*(Math.atan2(vertical-rise,forward)-start));
    return [tilt,height+rise];
  }
  function scale(s){
    if(!camera||!lastBody||lastBody===s)return;
    [pitch,height]=grownPose(s);
    lastBody=s;
    place();
  }
  function jump(){
    if(!camera||gap||flight||settle||falling||climbing)return false;
    const unit=walkUnit(camera.bodySize);
    if(floor-wanted>.086*unit)return false;
    // The launch speed and gravity both scale with the walking stride.
    // Fix them at takeoff so swallowing in the air cannot add an impulse.
    flight={v:3.72*unit,g:11.625*unit};
    perched=false;landing=0;focus=null;gaze++;
    return true;
  }
  function airborne(dt){
    const s=camera.bodySize,probe=nearby(up)&&map.obstacles?.rayHeight;
    const v=flight.v;
    flight.v-=flight.g*dt;
    let next=floor+(v+flight.v)*.5*dt;
    if(probe&&next>floor){
      const crown=height+clamp(.084*height,.082,.105*s);
      const ceiling=probe(B*up.x/up.y,B*up.z/up.y,(floor+crown)*up.y-B,(next+crown)*up.y-B,false);
      if(ceiling!=null){next=(B+ceiling)/up.y-crown;flight.v=0}
    }
    if(probe&&next<floor){
      const top=probe(B*up.x/up.y,B*up.z/up.y,next*up.y-B,floor*up.y-B);
      if(top!=null&&(top+B)/up.y>wanted){
        perched=true;wanted=(B+top)/up.y;
      }
    }
    if(next<=wanted&&flight.v<=0){
      floor=wanted;flight=null;falling=0;
    }else floor=Math.max(wanted,next);
  }
  function step(dt,locked,dx,dz,low,quiet){
    walked=0;
    const s=camera.bodySize;
    if(locked&&!free&&!flight)return;
    climbing=false;
    if(settle){
      // Only bridge a gap if the previous foothold was eaten. Transport
      // just the local up direction. The mouse still owns yaw and pitch.
      const t=settle;t.t+=dt;
      const f=fade(0,t.duration,t.t);
      spin.setFromAxisAngle(t.along,t.angle*(f-t.prior));t.prior=f;
      frame.premultiply(spin).normalize();sky.premultiply(spin).normalize();axes();
      floor=wanted=mix(t.from,t.to,f)+4*f*(1-f)*t.arc;
      if(t.t>=t.duration){settle=null;checkFloor=true}
    }else if(dx||dz){
      stride(dx*dt,dz*dt,dt);
      phase+=walked*6.8/walkUnit(s)*(1-.37*fade(16,1800,s));
    }
    const ease=(a,b,speed)=>!dt?a:quiet?b:mix(a,b,1-Math.exp(-speed*dt));
    const strength=Math.min(1,walked/(dt*2.2*walkUnit(s)||1));
    const bounce=mix(Math.min(.103,s*(low?.006:.010)),height*(low?.006:.012),fade(80,1400,s));
    bob=quiet?0:ease(bob,flight?0:bounce*strength*Math.sin(phase),18);
    if(kneeling!==low){gaze++;offset=0;focus=null}
    if(walked)offset*=Math.exp(-5*walked/s);
    kneeling=low;
    scale(s);
    height=ease(height,eye(s,low)+offset,11.8);
    // stride() already sampled this frame's new location.
    if((flight||perched)&&!walked)checkFloor=true;
    inspect();
    if(gap&&!settle&&(gap+=dt)>.115){
      if(!findEdge(quiet,finishing))gap=.001;
    }
    if(flight)airborne(dt);
    else if(!climbing){
      const drop=floor-wanted;
      if(s>=900000&&!settle&&drop>0){
        // Ease towards the remaining surface without free fall or impact
        // recoil. A voluntary jump still takes the normal airborne path.
        falling=landing=0;
        floor=quiet?wanted:Math.max(floor-height*dt*.95,ease(floor,wanted,3.5));
      }else if(!quiet&&s>40&&!settle&&drop>.001&&(falling>0||drop>height*.295)){
        // Follow the falling body while the fork is coming back. A deep
        // bite takes longer to land than a shallow step off a curb.
        const next=falling+height*12.5*dt;
        floor=Math.max(wanted,floor-(next+falling)*.5*dt);falling=next;
        if(floor===wanted){
          landing=Math.min(.035*height,.007*falling);falling=0;
        }
      }else{floor=ease(floor,wanted,12);falling=0}
    }else falling=0;
    if(landing){
      height-=landing*(1-Math.exp(-24*dt));
      landing*=Math.exp(-24*dt);
      if(landing<.00001)landing=0;
    }
    // Stay above the surface even when running up a steep rock face.
    floor=Math.max(floor,wanted-height*.54);
    if(!flight&&Math.abs(floor-wanted)<.0001)floor=wanted;
    if(Math.abs(height-eye(s,low)-offset)<.0001)height=eye(s,low)+offset;
    place();
  }
  function remember(size=lastBody){
    // Autosave runs at the start of growth. Store the same settled
    // gaze and height as the live player will reach after swallowing.
    const [tilt,h]=grownPose(size);
    return [...frame.toArray(),tilt,+kneeling,...sky.toArray(),flight?wanted:floor,h];
  }
  function recall(p){
    const [,,,,tilt,low,,,,,under,h]=p;
    align(Q().fromArray(p),tilt,!!low,h,Q().fromArray(p,6));
    floor=clamp(under,0,R*1.12);
    if(floor>wanted+.025&&nearby(up)&&map.obstacles?.rayHeight){
      perched=true;checkFloor=true;inspect();
      if(Math.abs(floor-wanted)>.17)perched=false;
    }
    place();
  }
  // Growth in place tips the eyes toward the last bite. Undo just that
  // automatic tilt. Any player input since contact takes priority.
  function sight(){return {gaze,pitch}}
  function sync(ratio=0,prior=null){
    finishing=ratio>.79;
    settle=focus=null;gap=falling=landing=0;free=false;
    if(prior?.gaze===gaze&&prior.pitch!==pitch){
      pitch=prior.pitch;
      height=eye(camera.bodySize,kneeling)+offset;
    }
    checkFloor=true;inspect();if(!flight)floor=wanted;place();
  }
  function locate(lon,lat,az=0,tilt=ahead(camera.bodySize)){
    align(atCoordinates(lon,lat,az),tilt);
  }
  // Join in the host's tangent frame. Reuse the same collision and
  // surface checks as walking, even on the far side of a cut planet.
  function joinBeside(index,ratio){
    const [dx,dz,yaw]=[[1.66,0,-1.251],[-1.65,-.38,1.42],[-.21,2.18,.092]][index-1]||[1.66,0,-1.251];
    const unit=Math.min(R*.121,camera.bodySize*upright(camera.bodySize)/upright(1));
    const n=Math.max(8,Math.ceil(Math.hypot(dx,dz)*10));
    for(let j=0;j<n;j++)stride(dx*unit/n,dz*unit/n,.044);
    look(yaw,0);
    pitch=mix(-.227,pitch,fade(1.36,24,camera.bodySize));
    bob=walked=offset=0;
    height=eye(camera.bodySize,kneeling);
    sync(ratio);
  }
  return {radius:R,sky,pose,step,place,look,scale,jump,afterBite,sync,sight,remember,recall,findEdge,locate,land:align,joinBeside,
    focus(p){focus=p?.clone()||null},bind(ray){pick=ray;checkFloor=true},
    get walked(){return walked},get pitch(){return pitch},get ground(){return floor},get height(){return height},
    get settling(){return !!settle},get supported(){return !gap&&!settle&&!flight},get falling(){return falling>0||flight?.v<0},
    get jumping(){return !!flight},ahead,eye,groundAt};
}
