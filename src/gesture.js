import * as T from 'three/webgpu';
import {V,clamp,fade} from './lib.js';

// Durations are real seconds. Reaching and withdrawing are separate
// clocks so a player can look ahead while carrying a forkful.
export const timings=Object.freeze({touch:.278,slice:.436,ready:.925,held:1.411,lip:.416,bite:.525,return:1.014});
export const releaseTime=.121;
export const spin=(x,y,z,order='YXZ')=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,order));

// Integrate a smooth acceleration and braking ramp. Unlike smoothing
// positions after a frame, this still lands on the exact contact pose.
// A zero braking time leaves a through velocity for the next segment.
export function glide(start,end,time,rise=.353,fall=.354){
  const u=clamp((time-start)/(end-start),0,1);
  const speed=1/(1-(rise+fall)*.5);
  if(u<rise){
    const t=u/rise;
    return speed*u*t*t*(1-.5*t);
  }
  if(u>1-fall){
    const t=(1-u)/fall;
    return 1-speed*(1-u)*t*t*(1-.5*t);
  }
  return speed*(u-.5*rise);
}

// Keep the gaze ray immediate. Only the hand has inertia. Reproject its
// arm's-length target into the new view to measure rotation and travel.
// The spring is integrated in small steps for a steady feel at 15–144 Hz.
export function carriage(camera,still){
  const prev=camera.matrixWorld.clone(),delta=new T.Matrix4(),motion=V();
  const velocity=V(),offset=V(),target=V();
  let first=true;
  return dt=>{
    delta.multiplyMatrices(camera.matrixWorldInverse,prev);
    const s=camera.bodySize||1;
    for(const j of [12,13,14])delta.elements[j]/=s;
    prev.copy(camera.matrixWorld);
    motion.set(.07,-.091,-.317).applyMatrix4(delta);
    motion.x-=.07;motion.y+=.091;motion.z+=.317;
    if(first||still||dt<=0||motion.lengthSq()>.017){
      first=false;offset.setScalar(0);velocity.setScalar(0);
      return offset;
    }
    target.copy(motion).multiplyScalar(.028/Math.max(.001,dt));
    target.y*=.78;target.z*=.29;
    target.clampLength(0,.013);
    for(let left=Math.min(.08,dt);left>0;){
      const h=Math.min(left,1/180);
      velocity.addScaledVector(target,575*h).addScaledVector(offset,-575*h);
      velocity.multiplyScalar(Math.exp(-27*h));
      offset.addScaledVector(velocity,h);
      left-=h;
    }
    return offset;
  };
}

// A centre of mass in front of the hand wants to keep moving after
// the wrist slows down. Drive the deflection with the carried mass
// and the same acceleration the fork actually experiences.
export function bearingLoad(){
  const last=V(),v=V(),prior=V(),accel=V(),target=V(),angle=V(),speed=V();
  let current=null;
  return (dt,p,b,still)=>{
    if(!b?.aim||still||dt<=0||b!==current){
      last.copy(p);prior.setScalar(0);angle.setScalar(0);speed.setScalar(0);current=b;
      return angle;
    }
    v.subVectors(p,last).multiplyScalar(1/dt);
    accel.subVectors(v,prior).multiplyScalar(1/dt).clampLength(0,29);
    prior.copy(v);last.copy(p);
    const age=b.age-b.sliceTime;
    const load=fade(.027,.118,age)*(1-fade(.092,.32,b.chew))*clamp(.43+.64*b.bit.amount,.43,1.27);
    target.set(.00083*accel.z,.00088*accel.x,.029+.00094*accel.y).multiplyScalar(load);
    for(let left=Math.min(.08,dt);left>0;){
      const h=Math.min(left,1/180);
      speed.addScaledVector(target,885*h).addScaledVector(angle,-885*h);
      speed.multiplyScalar(Math.exp(-28*h));
      angle.addScaledVector(speed,h);
      left-=h;
    }
    return angle.multiplyScalar(1-fade(.27,.37,b.chew));
  };
}

// Cubic Hermite segments. A continuous tangent through the intermediate
// waypoint avoids stopping the fork between the lips and its resting pose.
export function curved(out,a,b,inTangent,outTangent,t){
  const u=clamp(t,0,1),k=u*(1-u);
  out.lerpVectors(a,b,u*u*(3-2*u));
  if(inTangent)out.addScaledVector(inTangent,k*(1-u));
  if(outTangent)out.addScaledVector(outTangent,-k*u);
  return out;
}

// A mouse or finger can reverse direction in one event. A wrist cannot.
// Feed it a velocity-limited response while leaving the sight untouched.
export function wristInput(){
  const target=V(),rotation=V(),speed=V(),goal=V();
  let previous=null;
  return (dt,b)=>{
    if(previous!==b){
      rotation.setScalar(0);speed.setScalar(0);previous=b;
    }
    const loaded=!!b.aim;
    if(loaded){
      target.setScalar(0);
    }else{
      target.set(b.twist*.316,b.pullBias*.164,0);
      if(b.touched){
        target.x+=b.rockX*.109;target.y+=b.rockY*.096;
      }
    }
    for(let left=Math.min(dt,.08);left>0;){
      const h=Math.min(left,1/180);
      goal.subVectors(target,rotation).multiplyScalar(loaded?18:32);
      goal.clampLength(0,loaded?3.86:3.27);
      speed.lerp(goal,1-Math.exp(-h*(loaded?38:53)));
      rotation.addScaledVector(speed,h);
      left-=h;
    }
    return rotation;
  };
}
