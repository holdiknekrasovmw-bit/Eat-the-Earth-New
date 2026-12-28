import {handGeometry,wristPoint} from './grip.js';
import {spin} from './figure-deform.js';
import {armWidth,wristRadius} from './neighbors.js';
import * as T from 'three/webgpu';
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js';
import {clamp,fade,V,TAU,Surface,group,mesh,mat} from './lib.js';

// The same right-hand pinch as the first person view. Local +Y points
// to the tines, +Z out of the bowl. Keep the index under the collar
// and the thumb on top. Round the heel underneath the handle so the
// wrist can supinate as the elbow bends.
function atTable(out,x,y,z){
  const base=clamp((-219-y)/133,0,1);
  // Tuck the palm under the shaft. Rotate the heel about the pinch,
  // leaving the fingertips and the ferrule in the same local frame.
  const h=(y+230)*.656+9*base,d=z*.747-43.5*base;
  const a=.327*fade(3,-52,h),sn=Math.sin(a),cs=Math.cos(a);
  return out.set(x*.775-17*base*fade(34,-8,z),h*cs-d*sn,d*cs+h*sn);
}
const heel=atTable(V(),...wristPoint.toArray());
function tableGrip(){
  const {surface,nail}=handGeometry(94);
  const p=V();
  for(const g of [surface,nail]){
    const a=g.attributes.position;
    for(let i=0;i<a.count;i++){
      if(g===surface){
        // The first-person sculpt darkens where its long cuff starts.
        // Here the same wrist joins a bare forearm in continuous light.
        const tone=g.attributes.color,w=fade(-302,-341,a.getY(i));
        for(let j=0;j<3;j++)tone.array[i*3+j]+=(.99-tone.array[i*3+j])*w;
      }
      atTable(p,a.getX(i),a.getY(i),a.getZ(i));
      // The neck of the handle is narrower than its heel. Seat the
      // finger pads on either side of the ferrule, including the nails.
      const tip=fade(5,23,p.y)*fade(26,7,p.x);
      p.z-=tip*(p.z>0?1.27+.58*fade(26,39,p.y):2.79*fade(28,36,p.y));
      a.setXYZ(i,p.x,p.y,p.z);
    }
    g.computeVertexNormals();
  }
  return [surface,nail];
}
const bell=x=>Math.exp(-x*x);
function sculpt(gestures){
  const n=88,span=234,unit=span/n;
  const center=[-7,-65,0];
  const mc=new MarchingCubes(n,undefined,false,false,72000);
  const d=mc.field;
  d.fill(-80);mc.isolation=0;
  function run(blend,...path){
    for(let m=1;m<path.length;m++){
      const a=path[m-1],b=path[m];
      const [x,y,z,r]=a,dx=b[0]-x,dy=b[1]-y,dz=b[2]-z,dr=b[3]-r;
      const inv=1/(dx*dx+dy*dy+dz*dz+.001),reach=Math.max(a[3],b[3])+blend+2*unit;
      const lo=center.map((v,i)=>Math.max(0,Math.floor((Math.min(a[i],b[i])-v-reach)/unit+n/2)));
      const hi=center.map((v,i)=>Math.min(n,Math.ceil((Math.max(a[i],b[i])-v+reach)/unit+n/2)));
      for(let k=lo[2];k<hi[2];k++)for(let j=lo[1];j<hi[1];j++)for(let i=lo[0];i<hi[0];i++){
        const u=(i-n/2)*unit+center[0]-x,v=(j-n/2)*unit+center[1]-y,w=(k-n/2)*unit+center[2]-z;
        const t=clamp((dx*u+dy*v+dz*w)*inv,0,1);
        const s=r+dr*t-Math.sqrt((u-dx*t)**2+(v-dy*t)**2+(w-dz*t)**2);
        const idx=i+n*(j+n*k),old=d[idx],knee=Math.max(0,blend-Math.abs(s-old));
        d[idx]=Math.max(s,old)+knee*knee/(4*blend);
      }
    }
  }
  const tips=[];
  {
    run(11,[0,0,0,31],[0,-19,1,28],[1,-51,-4,24],[2,-75,-4,21]);
    run(10,[2,-9,-12,21],[1,-56,-23,18],[-1,-76,-26,14]);
    run(9,[-2,-24,10,23],[1,-54,20,21],[3,-81,19,16]);
    if(gestures){
      // A separated thumb and individual fingertips give the wave,
      // open palm and stop gesture a readable silhouette. Keep the
      // same heel, width and wrist joint as the relaxed hand.
      run(8,[-11,-26,13,17],[-11,-41,28,18],[-16,-54,42,15],[-21,-69,54,13],[-25,-85,58,11]);
      tips.push([[-23,-79,56],[-.27,-1,.28],[.17,-.12,.99],7.1,9.1]);
      for(let j=0;j<4;j++){
        const z=28-19.8*j,fan=[11,4,-4,-13][j],r=11.25-.76*j;
        const h=[67,76,69,57][j],a=j*1.44;
        run(3.47,[4,-70,z,13],[6,-87+j,z+fan*.18,r+.88],
          [5-a*.34,-87-h*.361,z+fan*.52,r],[1-a*.61,-86-h*.699,z+fan*.791,r*.91],
          [-6-a,-85-h*.88,z+fan*.96,r*.84],[-10-a,-86-h*.933,z+fan,r*.74]);
        tips.push([[-6-a,-85-h*.871,z+fan*.956],[-.47,-.85,fan*.012],[.87,-.48,.016],r*.613,r*.777]);
      }
    }else{
      run(8,[-11,-26,13,17],[-11,-41,28,18],[-15,-53,39,15],[-21,-72,46,13],[-24,-87,44,11]);
      tips.push([[-22,-82,45],[-.2,-1,0],[.19,-.16,.98],7.3,9.3]);
      for(let j=0;j<4;j++){
        const z=28-j*19.8,w=11.5-.8*j,h=[62,71,64,52][j],a=j*3;
        run(4.4,[4,-70,z,13], [6,-88+a*.4,z,w+.65],[5-a*.36,-91-h*.38,z,w],
          [-3-a*.6,-90-h*.72,z+1,w*.91],[-14-a,-85-h*.89,z+1,w*.83],[-19-a,-85-h*.93,z+1,w*.73]);
        tips.push([[-13-a,-84-h*.889,z+1],[-.87,-.58,0],[.54,-.86,.018],w*.611,w*.712]);
      }
    }
  }
  mc.update();
  function value(v){
    const x=(v.x-center[0])/unit+n/2,y=(v.y-center[1])/unit+n/2,z=(v.z-center[2])/unit+n/2;
    const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
    if(i<0||j<0||k<0||i>=n-1||j>=n-1||k>=n-1)return -80;
    const row=a=>d[a]+(x-i)*(d[a+1]-d[a]);
    const col=a=>row(a)+(y-j)*(row(a+n)-row(a));
    const base=i+n*(j+n*k);
    return col(base)+(z-k)*(col(base+n*n)-col(base));
  }
  const surface=new Surface(),added=new Map(),p=V(),normal=V(),q=V(),tone=new T.Color();
  const centerV=V(...center);
  for(let k=0;k<mc.count;k++){
    p.fromArray(mc.positionArray,k*3).multiplyScalar(span*.5).add(centerV);
    const {x,y,z}=p;
    const key=Math.round((x+120)*100)*1e10+Math.round((y+200)*100)*1e5+Math.round((z+120)*100);
    if(added.has(key)){surface.idx.push(added.get(key));continue}
    normal.fromArray(mc.normalArray,k*3).normalize();
    const ao=fade(-7.5,4,value(q.copy(p).addScaledVector(normal,9)));
    const warmth=fade(-45,-114,y);
    const creases=bell((y+8-x*.184)/1.8)*.62;
    const gain=(1-.4*ao)*(1-.076*creases);
    tone.setRGB(gain*(1+.048*warmth),gain*(1-.115*warmth),gain*(1-.123*warmth));
    const id=surface.vert(x,y,z,0,0,tone,normal.toArray());
    surface.idx.push(id);added.set(key,id);
  }
  const nails=new Surface();
  for(const [pt,u,b,w,h] of tips){
    const base=V(...pt),out=V(...b).normalize(),right=V(...u).cross(out).normalize(),up=out.clone().cross(right);
    const start=nails.pos.length/3,count=24;
    for(let j=0;j<=6;j++)for(let i=0;i<(j?count:1);i++){
      const a=i*TAU/count,r=j/6;
      const s=r*Math.cos(a),t=r*Math.sin(a);
      p.copy(base).addScaledVector(right,w*s*(1+.07*t)).addScaledVector(up,h*t);
      let low=0,high=18;
      for(let k=0;k<10;k++){
        const distance=.5*(low+high);
        if(value(q.copy(p).addScaledVector(out,distance))>0)low=distance;else high=distance;
      }
      p.addScaledVector(out,high+.36+.65*(1-r*r));
      tone.setRGB(.98,.935,.933).multiplyScalar(.99-.085*r*r+.112*fade(.68,.9,t));
      const id=nails.vert(p.x,p.y,p.z,s,t,tone),next=i===count-1?id-count+1:id+1;
      if(j===1)nails.tri(start,id,next);
      else if(j)nails.quad(id-count,id,next,next-count);
    }
  }
  mc.geometry.dispose();
  return [surface.geometry(),nails.geometry()];
}

const shapes=[];
export function mannequinHand(wrist,c,closed,gestures=false){
  const [skin,nails]=shapes[gestures&&!closed?2:+closed]??=closed?tableGrip():sculpt(gestures);
  const g=group(wrist);
  const palm=closed?group(g):g;
  const surface=mesh(palm,skin.clone(),mat(c.skin,.69,0,{vertexColors:true}));
  surface.name=closed?'Utensil grip':'Relaxed hand';
  const lacquer=mesh(palm,nails.clone(),mat(c.nail,.43,0,{vertexColors:true}));
  lacquer.name='Nails';
  const skinAttr=surface.geometry.attributes;
  const base=skinAttr.position.array.slice(),normal=skinAttr.normal.array.slice();
  const move=[],p=V(),rot=new T.Quaternion(),delta=new T.Quaternion(),a=V(),b=V();
  const axis=V(0,0,1);
  for(const node of [surface,lacquer]){
    const {position,normal:dir}=node.geometry.attributes;
    const original=node===surface?base:position.array.slice(),vectors=node===surface?normal:dir.array.slice();
    position.setUsage(T.DynamicDrawUsage);dir.setUsage(T.DynamicDrawUsage);
    const weights=new Map(),pads=[];
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i);
      if(closed&&p.y>4){
        const w=fade(4,24,p.y)*fade(33,4,p.x);
        if(w)pads.push(i*3,w,w*(p.z>0?-.88:.73));
      }
      const k=closed?fade(4,-56,p.y):fade(-69,-132,p.y)*(.83-.004*p.z);
      if(!k)continue;
      const w=gestures?Math.round(96*k)/96:Math.round(24*k)/24;
      if(!weights.has(w))weights.set(w,[]);
      weights.get(w).push(3*i);
    }
    move.push({position,dir,original,vectors,weights,pads});
    node.geometry.boundingSphere=new T.Sphere(V(0,closed?0:-60,0),137);
  }
  // The end of the sculpt shares the forearm's rounded section. Form
  // that ring in the moving wrist frame, preserving the fingertip pinch.
  const radius=wristRadius*armWidth(c)/c.mitt;
  const tilt=new T.Quaternion();
  const seam=[],blend=[];
  if(closed)for(let i=0;i<surface.geometry.attributes.position.count;i++){
    const y=base[i*3+1];
    if(y< -6){seam.push(3*i);blend.push(fade(-6,-23,y))}
  }
  // This patch contains thousands of vertices on four simultaneous
  // grips. Evaluate the moving wrist frame once. The inner loop only
  // uses scalars, including when writing directly to GPU attributes.
  const frame=new T.Matrix4();
  function join(offset,wristAxis){
    const {position,normal}=skinAttr;
    const points=position.array,normals=normal.array;
    const {x:ox,y:oy,z:oz}=offset;
    a.copy(offset).normalize();
    const {x:ax,y:ay,z:az}=a;
    tilt.setFromUnitVectors(a,wristAxis);
    const R=frame.makeRotationFromQuaternion(tilt).elements;
    const r00=R[0]-1,r01=R[4],r02=R[8],r10=R[1],r11=R[5]-1,r12=R[9],r20=R[2],r21=R[6],r22=R[10]-1;
    for(let j=0;j<seam.length;j++){
      const i=seam[j];
      let x=points[i]+ox,y=points[i+1]+oy,z=points[i+2]+oz;
      const t=ax*x+ay*y+az*z;
      if(t>=46)continue;
      x-=t*ax;y-=t*ay;z-=t*az;
      const d=Math.sqrt(x*x+y*y+z*z);
      if(d<.002)continue;
      const rad=fade(39,9,t)*fade(4,13,d)*blend[j];
      const r=d+(radius+(t<0?-.021:.0043)*t*t-d)*rad;
      const w=fade(46,0,t)*blend[j],s=.0086*Math.max(0,t);
      x/=d;y/=d;z/=d;
      const nx=(1-rad)*normals[i]+rad*(x-s*ax);
      const ny=(1-rad)*normals[i+1]+rad*(y-s*ay);
      const nz=(1-rad)*normals[i+2]+rad*(z-s*az);
      const u=nx+w*(r00*nx+r01*ny+r02*nz);
      const v=ny+w*(r10*nx+r11*ny+r12*nz);
      const f=nz+w*(r20*nx+r21*ny+r22*nz);
      const inv=1/(Math.sqrt(u*u+v*v+f*f)||1);
      normals[i]=u*inv;normals[i+1]=v*inv;normals[i+2]=f*inv;
      x=x*r+ax*t;y=y*r+ay*t;z=z*r+az*t;
      points[i]=x+w*(r00*x+r01*y+r02*z)-ox;
      points[i+1]=y+w*(r10*x+r11*y+r12*z)-oy;
      points[i+2]=z+w*(r20*x+r21*y+r22*z)-oz;
    }
  }
  const unroll=new T.Quaternion(),anchor=V(),stitch=V(),palmAxis=V();
  const zeroRoll=Math.atan2(-heel.x,-heel.z);
  function cradle(direction){
    // Thumb and index stay on the ferrule. A modest forearm roll
    // under the round handle keeps the knuckles in line with the wrist.
    const angle=Math.atan2(direction.x,direction.z)-zeroRoll;
    palm.rotation.y=.92+Math.sin(angle-.92)*.41;
    unroll.copy(palm.quaternion).invert();
    return anchor.copy(heel).applyQuaternion(palm.quaternion);
  }
  let last;
  function flex(offset,curl=0,wristAxis){
    if(!closed&&last===curl)return;
    const press=closed&&last!==curl;
    last=curl;
    if(closed){
      g.position.copy(offset);
      offset=stitch.copy(offset).applyQuaternion(unroll);
      wristAxis=palmAxis.copy(wristAxis).applyQuaternion(unroll);
      a.copy(heel).normalize();b.copy(offset).normalize().negate();
      delta.setFromUnitVectors(a,b);
    }else delta.setFromAxisAngle(axis,curl);
    for(const {position,dir,original,vectors,weights,pads} of move){
      for(const [w,indices] of weights){
        rot.identity().slerp(delta,w);
        spin(rot,closed?0:82,position.array,dir.array,original,vectors,indices);
      }
      if(press)for(let j=0;j<pads.length;j+=3){
        const i=pads[j],w=pads[j+1]*curl;
        position.array[i]=original[i]+.82*w;
        position.array[i+1]=original[i+1]-1.54*w;
        position.array[i+2]=original[i+2]+pads[j+2]*curl;
      }
      position.needsUpdate=dir.needsUpdate=true;
    }
    if(closed)join(offset,wristAxis);
  }
  return {g,flex,heel:closed?anchor.copy(heel):heel,cradle};
}
