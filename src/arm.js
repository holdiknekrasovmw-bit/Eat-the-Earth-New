import * as T from 'three/webgpu';
import {V,clamp,fade} from './lib.js';
import {forearm,upperArm,shoulder,wristLimit} from './reach.js';
import {wristPoint,gripModel,gripScale} from './grip.js';

// All joints and fork poses are expressed in metres in the player's
// view. Both cameras use the same pose while the food is on the street.
const X=V(1,0,0),Y=V(0,1,0),identity=new T.Quaternion();
export function poseFor(forward,up=Y,roll=0){
  const x=V().crossVectors(forward,up);
  if(x.lengthSq()<1e-6)x.copy(X);
  x.normalize().applyAxisAngle(forward,roll);
  return new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(x,forward,V().crossVectors(x,forward).normalize()));
}
export function arm(handle,camera){
  const palm=new T.Group();palm.name='Hand and sleeve';handle.add(palm);
  palm.scale.setScalar(gripScale/1000);palm.position.set(.001,.0345,-.00555);
  const {update:adjust,wear}=gripModel(palm);
  const pivot=wristPoint.clone().multiply(palm.scale).add(palm.position);
  const limit=wristLimit;
  let span=pivot.length();
  // Position the hand on the same collar for all shank lengths.
  // Solve with this longer wrist-to-contact lever and the same two
  // arm bones. The reach limit of the shoulder stays unchanged.
  function grip(extension){
    palm.position.y=.0345-extension;
    pivot.copy(wristPoint).multiply(palm.scale).add(palm.position);
    span=pivot.length();
  }
  const S=V(),W=V(),E=V(),offset=V(),pole=V(),reach=V(),dir=V(),elbow=V(),joint=V(),back=V();
  const fore=V(),rotation=new T.Quaternion(),inverse=new T.Quaternion();
  const joints={shoulder:S,elbow:E,wrist:W,pivot};
  const neutral=V(-.33,-1,-.13).normalize();
  const axis=V(),target=V(),gradient=V(),next=V();
  let lean=0;
  let planted=null,weight=0;
  function locate(drop=lean,brace=planted,amount=weight){
    lean=drop;
    planted=brace;weight=amount;
    shoulder(camera,S,lean);
    if(brace)S.addScaledVector(brace,amount);
    S.applyMatrix4(camera.matrixWorldInverse).divideScalar(camera.bodySize||1);
  }
  // Keep the point of contact fixed. Swing the wrist around it if the
  // preferred wrist pose would require a straightened or folded-through arm.
  function constrain(position,q){
    reach.subVectors(S,position);
    const d=reach.length();
    if(d<.001)return q;
    reach.multiplyScalar(1/d);
    offset.copy(pivot).applyQuaternion(q).normalize();
    const dot=clamp(offset.dot(reach),-1,1);
    const min=clamp((span*span+d*d-limit*limit)/(2*span*d),-1,1);
    const max=clamp((span*span+d*d-.118*.118)/(2*span*d),-1,1);
    if(dot>=min&&dot<=max)return q;
    const cosine=clamp(dot,min,max);
    const ortho=dir.copy(offset).addScaledVector(reach,-dot);
    if(ortho.lengthSq()<1e-7)ortho.set(1,0,0).addScaledVector(reach,-reach.x);
    ortho.setLength(Math.sqrt(Math.max(0,1-cosine*cosine))).addScaledVector(reach,cosine);
    return q.premultiply(rotation.setFromUnitVectors(offset,ortho)).normalize();
  }
  // The wrist may still have room to drive farther down a tine. Solve
  // the intersection of that line with the existing shoulder sphere.
  // Don't reorient the tool or lengthen the upper arm to get more depth.
  function drive(position,q,travel){
    const length=travel.length();
    if(length<.000001)return;
    reach.copy(pivot).applyQuaternion(q).add(position).sub(S);
    const room=limit*limit-reach.lengthSq();
    if(room<=0)return;
    const along=reach.dot(travel)/length;
    const advance=Math.min(length,Math.sqrt(room+along*along)-along);
    if(advance>0)position.addScaledVector(travel,advance/length);
  }
  // With the wrist in neutral, the elbow lies at the end of the
  // hand and forearm combined. Its distance to the upper arm defines
  // a cone about the line from the contact to the shoulder. Project
  // onto that cone from the outside of the ribs. This also resolves a
  // straight-in approach, where either side of the elbow is feasible.
  function align(position,q){
    target.subVectors(S,position);
    const d=target.length();
    if(d<.04)return;
    target.multiplyScalar(1/d);
    axis.copy(pivot).addScaledVector(neutral,forearm).applyQuaternion(q);
    const l=axis.length();
    axis.multiplyScalar(1/l);
    const c=clamp((l*l+d*d-upperArm*upperArm)/(2*l*d),.02,.997);
    pole.set(1,-.57,.132).projectOnPlane(target).normalize();
    gradient.copy(axis).projectOnPlane(target);
    const projected=gradient.dot(pole);
    gradient.addScaledVector(pole,.591-.79*projected).normalize();
    next.copy(target).multiplyScalar(c).addScaledVector(gradient,Math.sqrt(1-c*c));
    const factor=.41+.235*fade(.21,.84,axis.angleTo(next));
    rotation.setFromUnitVectors(axis,next);
    rotation.slerp(identity,1-factor);
    q.premultiply(rotation).normalize();
    constrain(position,q);
  }
  function update(pressure,probe=false,drop=lean,brace=planted,amount=weight){
    const p=handle.position,q=handle.quaternion;
    locate(drop,brace,amount);constrain(p,q);
    W.copy(pivot).applyQuaternion(q).add(p);
    dir.subVectors(W,S);
    let length=dir.length();
    dir.normalize();
    if(length>limit){
      p.addScaledVector(dir,limit-length);W.addScaledVector(dir,limit-length);length=limit;
    }
    // During a thin-edge contact search only the rigid wrist matters.
    // Update fingers, elbow and sleeve once, at the accepted pose.
    if(probe)return;
    // Two fixed-length links. The elbow lies on the intersection of
    // two spheres, biased to the outside of the player's rib cage.
    const along=(upperArm**2-forearm**2+length**2)/(2*Math.max(.001,length));
    const radius=Math.sqrt(Math.max(0,upperArm**2-along**2));
    pole.set(.52,-.94,.345);
    pole.addScaledVector(dir,-pole.dot(dir));
    if(pole.lengthSq()<.001)pole.set(1,0,0).addScaledVector(dir,-dir.x);
    pole.normalize();
    // Of the solutions on the elbow circle prefer the one with the
    // least wrist flex, while keeping the elbow below the shoulder.
    fore.copy(neutral).applyQuaternion(q);
    fore.addScaledVector(dir,-dir.dot(fore));
    const confidence=fade(.07,.51,fore.length());
    fore.normalize();
    pole.lerp(fore,.461*confidence*fade(-.91,-.21,pole.dot(fore))).normalize();
    E.copy(S).addScaledVector(dir,along).addScaledVector(pole,radius);
    inverse.copy(q).invert();
    const local=(inPoint,out)=>out.copy(inPoint).sub(p).applyQuaternion(inverse).sub(palm.position).divide(palm.scale);
    back.set(.23,-.98,.68).normalize().applyQuaternion(inverse).divide(palm.scale);
    adjust(local(E,elbow),local(S,joint),back,pressure);
  }
  return {locate,align,drive,update,joints,grip,wear};
}
