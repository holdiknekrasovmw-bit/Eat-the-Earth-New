import * as T from 'three/webgpu';
import {V,clamp,fade,mix} from './lib.js';
import {timings,glide} from './gesture.js';
import {gatheredRadius} from './cradle.js';

// Unlike the arm or the tool, the jaw is fixed to the head. The opening
// is centred about 85 mm below the eyes. The rim of a serving tool stays
// outside it. Only the narrow ends of the eating utensils come inside.
const stop={dessert:0,mint:.014,cherry:.007,honey:.021,plum:.006,tongs:.014,scoop:.023,tide:.024,ember:.027,melon:.012,pizza:.033,icecream:.026,whisk:.024,star:.03,golden:.019};
const retreat={dessert:.034,mint:.032,cherry:.037,honey:.036,plum:.045,tongs:.033,scoop:.041,tide:.039,ember:.047,melon:.038,pizza:.046,icecream:.051,whisk:.043,star:.05,golden:.052};

// Preserve the uncompressed centre, round the overhanging edge gently
// into contact, and never invert two adjacent layers when the jaw closes.
function cushion(x,r){
  const d=Math.abs(x)-r*.46;
  if(d<=0)return x;
  const room=r*.54;
  return Math.sign(x)*(r-room*room/(room+d));
}

export function mouthful(bite,seat,rotation,scale,angle,lip){
  const dish=bite.cradle,id=bite.reaction.id;
  const q=angle.clone().multiply(dish?.end||rotation);
  const ratio=gatheredRadius(bite.radius,id)/bite.radius;
  const frame=new T.Matrix4().compose(V(),q,scale.clone().multiplyScalar(ratio));
  const offset=dish?dish.offset.clone().applyQuaternion(angle):V();
  const bounds=new T.Box3();
  // Only the six extrema survive this pass. Keep the exact vertex
  // projection without mutating a Vector3 for each point in a dense cut.
  const {min,max}=bounds,e=frame.elements;
  for(const m of bite.bit.root.children){
    const g=m.geometry,a=(g.attributes.cakeRest||g.attributes.position).array;
    for(let i=0;i<a.length;i+=3){
      const x=a[i]-seat.x,y=a[i+1]-seat.y,z=a[i+2]-seat.z;
      const u=e[0]*x+e[4]*y+e[8]*z+offset.x;
      const v=e[1]*x+e[5]*y+e[9]*z+offset.y;
      const w=e[2]*x+e[6]*y+e[10]*z+offset.z;
      min.x=Math.min(min.x,u);max.x=Math.max(max.x,u);
      min.y=Math.min(min.y,v);max.y=Math.max(max.y,v);
      min.z=Math.min(min.z,w);max.z=Math.max(max.z,w);
    }
  }
  // Steer the food to the opening. A large piece sits above a ladle,
  // while a fork can carry a small crescent almost entirely on one side.
  const center=bounds.getCenter(V()),size=bounds.getSize(V());
  const high=clamp(bounds.max.y-.038,0,.114);
  const broad=fade(.071,.164,Math.max(size.x,size.y,size.z));
  const target=lip.clone().sub(V(0,stop[id],0).applyQuaternion(angle));
  target.x-=clamp(center.x*.53,-.022,.026);
  target.y-=clamp(center.y*.68,-.011,.033);
  const drop=.44*high+.017*broad;
  const lower=.054*fade(.072,.163,bounds.max.y)+.014*fade(.135,.208,size.y);
  const across=clamp(center.x*.44,-.022,.026);
  const clear=retreat[id];
  const map=new T.Matrix4(),unmap=new T.Matrix4();
  const m=map.elements,k=unmap.elements;
  let close,draw,advance,seal,first,passed,total,force,leading;
  function begin(handle){
    const time=bite.chew;
    if(time<.09)return false;
    // The food must come within one mouthful of the face. Advancing
    // the animation clock with a distant or obstructed wrist cannot
    // pull a loose bite off a fork on the far side of the view.
    const room=handle.position.distanceTo(target);
    const near=1-fade(.066,.181,room);
    if(!near)return false;
    bite.bit.root.updateWorldMatrix(true,false);
    map.copy(bite.bit.root.matrixWorld);unmap.copy(map).invert();
    // First contact is measured below. Until that happens the fork can
    // guide food to the lips but cannot make them bite an empty fork.
    const t=bite.firstContact;
    close=t?glide(t,Math.min(t+.161,timings.bite-.065),time,.42,.37):0;
    draw=t?glide(t+.013,timings.bite-.035,time,.29,.51):0;
    advance=near*fade(.234,timings.lip,time);
    seal=near*fade(.284,timings.lip,time);
    first=false;passed=0;total=0;force=0;leading=-Infinity;
    return true;
  }
  // Solve the oval aperture and the two opposed lips for each material
  // point in head space. The front compresses first. Frosting and sponge
  // that still trail over the utensil arrive as it starts to withdraw.
  function press(a,b,c,out){
    const cx=m[0]*a+m[4]*b+m[8]*c+m[12];
    const cy=m[1]*a+m[5]*b+m[9]*c+m[13];
    const cz=m[2]*a+m[6]*b+m[10]*c+m[14];
    const x=cx-lip.x,y=cy-lip.y,z=cz-lip.z;
    const approach=fade(-.102,-.008,z);
    const enter=Math.max(approach,seal);
    const corner=clamp(Math.abs(x)/.041,0,1);
    const width=.034-.007*close;
    const height=(y>=0?.021-.017*close:.023-.015*close)*(1-.26*corner*corner);
    const u=mix(x,cushion(x,width),enter);
    const v=mix(y,cushion(y,height),enter);
    // Material crossing the teeth stays inside the head. Trailing crumb
    // folds round the lip, progressively drawn forward by the closed jaw.
    const front=z>.013?.013+.012*(z-.013)/(.012+z-.013):z;
    let w=mix(front,cushion(front+.012,.016),advance*.72+seal*.28);
    w=mix(w,.012+cushion(w-.012,.016),draw);
    const dx=u-x,dy=v-y,dz=w-z;
    if(Math.abs(u)<.034&&Math.abs(v)<.023){
      leading=Math.max(leading,w);
      if(w>=-.017)first=true;
      if(w>=-.005)passed++;
    }
    force=Math.max(force,Math.abs(dy)*enter);
    total++;
    return out.set(a+k[0]*dx+k[4]*dy+k[8]*dz,
      b+k[1]*dx+k[5]*dy+k[9]*dz,c+k[2]*dx+k[6]*dy+k[10]*dz);
  }
  function end(){
    if(!bite.firstContact&&first)bite.firstContact=bite.chew;
    bite.mouthPressure=clamp(force/.037,0,1);
    bite.taken=!!total&&passed===total&&close>=.995;
    bite.inside=total?passed/total:0;
    bite.leading=leading;
  }
  return {begin,press,end,target,clear,drop,across,broad,lower};
}
