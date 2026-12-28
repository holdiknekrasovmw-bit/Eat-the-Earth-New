import {V,fade} from './lib.js';
import {stance} from './growth.js';

// Metres. Normal eating keeps a bent elbow, even at the edge of reach.
// The outer limit includes the hand, the handle and the tines.
export const upperArm=.312,forearm=.269,wristLimit=.424;
export const armReach=.545,lowest=.615,across=.465,nearClip=1.24;
// Only lean the working shoulder toward a low target. Keep the view
// still, the original horizontal range and the same two arm lengths.
const down=V();
export function reachDown(camera,point){
  const f=camera.footing,s=camera.bodySize;
  if(!point||!f?.height||!s)return 0;
  const extra=Math.max(0,f.height/s-stance(s));
  return Math.min(extra,Math.max(0,down.subVectors(camera.position,point).dot(f.up)/s-.443));
}
export function shoulder(camera,out=V(),drop=0){
  const frame=camera.footing;
  if(frame){
    const back=.047+.155*fade(.58,1.46,-frame.pitch);
    return out.copy(frame.right).multiplyScalar(.151).addScaledVector(frame.up,-.202-drop)
      .addScaledVector(frame.back,back).multiplyScalar(camera.bodySize).add(camera.position);
  }
  const yaw=camera.rotation.y,cs=Math.cos(yaw),sn=Math.sin(yaw);
  // Leaning over puts the head ahead of the shoulders. Looking down
  // never rotates the shoulder forwards with the eye or extends the arm.
  const back=.047+.155*fade(.58,1.46,-camera.rotation.x);
  return out.set(.151*cs+back*sn,-.202,-.151*sn+back*cs).multiplyScalar(camera.bodySize||1).add(camera.position);
}
const joint=V(),offset=V();
export function inReach(camera,point,brace=null){
  const s=camera.bodySize||1,d=offset.subVectors(camera.position,point);
  if(brace)d.add(brace);
  const vertical=camera.footing?d.dot(camera.footing.up):d.y,delta=vertical/s;
  const drop=reachDown(camera,point);
  if(delta>lowest+drop||delta<-.312)return false;
  if(d.lengthSq()-vertical*vertical>(across*s)**2)return false;
  shoulder(camera,joint,drop);
  if(brace)joint.add(brace);
  return joint.distanceToSquared(point)<=(armReach*s)**2;
}
export function guidance(camera,point,kneeling,touch,blocked=false){
  const s=camera.bodySize||1,d=offset.subVectors(camera.position,point);
  const vertical=d.dot(camera.footing.up)/s,dy=vertical-reachDown(camera,point);
  const level=Math.sqrt(Math.max(0,d.lengthSq()/s**2-vertical**2));
  if(level<.74||blocked){
    if(!kneeling&&dy>.522)return touch?'Tap Crouch to reach down':'Press C to crouch';
    if(dy>lowest)return 'Too low to reach';
    if(dy<-.262)return kneeling?(touch?'Tap Stand up':'Press C to stand up'):'Too high to reach';
    if(blocked||level<.16)return 'Try the side or a closer edge';
  }
  return 'Step closer';
}

// Keep a forward scoop clear of the stance. Looking down between the
// shoes instead digs directly below the player. Store this in the stroke
// so the worker, undo stack and saved game all use the same cut.
export function stanceAt(camera,point,radius){
  const size=camera.bodySize||1;
  if(radius<.127*size||!camera.footing)return null;
  const toward=V().subVectors(camera.position,point).projectOnPlane(camera.footing.up);
  const span=toward.length();
  const weight=fade(.127,.211,radius/size)*fade(.057,.151,span/size);
  if(weight<=0)return null;
  return [...toward.multiplyScalar(1/span).toArray(),span-.055*size,weight];
}
