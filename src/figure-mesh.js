import {spin} from './figure-deform.js';
// Helpers for the articulated player meshes. Work in millimetres, +Z
// toward the viewer. Each moving joint has a single vertex-painted batch.
import * as T from 'three/webgpu';
import {bindSurface} from './figure-finish.js';
import {Surface,V,group,mesh,ball,tube,TAU,clamp} from './lib.js';
export {V,group,ball,tube,TAU,clamp};
export const color=c=>new T.Color(c);
export const dark=(c,v=.7)=>color(c).multiplyScalar(v);
export const lit=(c,v=.16)=>color(c).lerp(color(0xffd9aa),v);
export const sides=[-1,1];
const pow=(u,q)=>Math.sign(u)*Math.pow(Math.abs(u),q);
const white=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.78});
const cloth=white.clone();
cloth.roughness=.87;
const axis=V(0,1,0);

// Horizontal sections [height, half width, half depth, center Z, center X,
// exponent, shade]. A modifier can tailor local hue, folds and expression.
export function shape(p,dye,rows,steps=20,modify,bias=0){
  const s=new Surface(),base=color(dye),tint=new T.Color(),pos=V();
  for(let i=0;i<rows.length;i++){
    const [y,w,d,z=0,x=0,q=1,gain=1]=rows[i];
    for(let j=0;j<steps;j++){
      const theta=TAU*j/steps,a=theta-bias*Math.sin(theta),u=pow(Math.sin(a),q),v=pow(Math.cos(a),q);
      pos.set(x+w*u,y,z+d*v);tint.copy(base).multiplyScalar(gain);
      if(modify)modify(pos,tint,u,v,i);
      const k=s.vert(pos.x,pos.y,pos.z,0,0,tint),n=i*steps+(j+1)%steps;
      if(i)s.quad(k-steps,n-steps,n,k);
    }
  }
  const end=(rows.length-1)*steps;
  for(let j=1;j<steps-1;j++){
    s.tri(0,j+1,j);s.tri(end,end+j,end+j+1);
  }
  return s.finish(p,white);
}
// Tapered curved stroke for brows, folds, seams, fingers and combed locks.
export function stroke(p,dye,points,sides=8,depth=1,face=[0,0,1]){
  const s=new Surface(),base=color(dye);
  const roll=V(...face),dir=V(),along=V(),z=V(),pt=V(),tint=new T.Color();
  const positions=points.map(a=>V(...a));
  for(let i=0;i<points.length;i++){
    const r=points[i][3];
    dir.subVectors(positions[Math.min(points.length-1,i+1)],positions[Math.max(i-1,0)]).normalize();
    along.crossVectors(dir,roll);
    if(along.lengthSq()<1e-6)along.crossVectors(dir,axis);
    along.normalize();z.crossVectors(along,dir).normalize();roll.copy(z);
    for(let j=0;j<sides;j++){
      const a=j*TAU/sides,u=Math.sin(a),v=Math.cos(a);
      pt.copy(positions[i]).addScaledVector(along,r*u).addScaledVector(z,r*(points[i][4]??depth)*v);
      tint.copy(base).multiplyScalar(.91+.09*v);
      const k=s.vert(pt.x,pt.y,pt.z,0,0,tint),n=i*sides+(j+1)%sides;
      if(i)s.quad(k-sides,n-sides,n,k);
    }
  }
  const end=(points.length-1)*sides;
  for(let j=1;j<sides-1;j++){
    s.tri(0,j+1,j);s.tri(end,end+j,end+j+1);
  }
  return s.finish(p,white);
}
export function oval(p,c,x,y,z,w,h,d,a=0,b=0,k=0,n=16){
  const o=ball(p,c,x,y,z,w,h,d,n);
  o.rotation.set(a,b,k,'YXZ');return o;
}
export function seam(p,c,pts,w,n=12){
  return tube(p,c,pts,w,n,6);
}
// Bake in joint space, preserving seams and the rounded normals of the
// original pieces. Never bake the motion or scale of a parent joint.
export function stitch(root,name,material=cloth){
  const output=new Surface(),point=V(),normal=V(),tone=color(0xffffff);
  const parts=new Map();
  const normalMat=new T.Matrix3(),relative=new T.Matrix4();
  root.updateWorldMatrix(true,true);
  const inverse=root.matrixWorld.clone().invert();
  root.traverseVisible(obj=>{
    if(!obj.isMesh)return;
    const g=obj.geometry,{position:p,normal:n,color:c}=g.attributes,index=g.index;
    relative.multiplyMatrices(inverse,obj.matrixWorld);
    normalMat.getNormalMatrix(relative);
    const start=output.pos.length/3;
    for(let tag=obj;tag!==root&&tag;tag=tag.parent){
      if(!tag.userData.part)continue;
      const key=tag.userData.part;
      if(!parts.has(key))parts.set(key,[]);
      parts.get(key).push([start,start+p.count]);
      break;
    }
    for(let i=0;i<p.count;i++){
      point.fromBufferAttribute(p,i).applyMatrix4(relative);
      normal.fromBufferAttribute(n,i).applyNormalMatrix(normalMat);
      tone.copy(obj.material.color);
      if(c&&obj.material.vertexColors){
        tone.r*=c.getX(i);tone.g*=c.getY(i);tone.b*=c.getZ(i);
      }
      output.vert(point.x,point.y,point.z,0,0,tone,[normal.x,normal.y,normal.z]);
    }
    const flip=relative.determinant()<0;
    for(let i=0;i<(index?.count||p.count);i++){
      const idx=flip?i+2-2*(i%3):i;
      output.idx.push(start+(index?index.getX(idx):idx));
    }
  });
  root.clear();
  const result=output.finish(root,typeof material==='string'?cloth:material);
  const kind=typeof material==='string'?material:material!==cloth?'':name==='Profile'?'brush':'cloth';
  if(kind)result.material=bindSurface(result.geometry,kind);
  if(parts.size)result.userData.parts=parts;
  result.name=name;
  return result;
}

// Naming a moving region before batching retains its vertex spans,
// including nested mirrored groups, without another draw call.
export function part(mesh,name){mesh.userData.part=name;return mesh}

// Rounded fitted sections without the sharp transitions between rows.
// The duplicated rows on either side of a seam still meet exactly.
export function soften(rows,spacing=13){
  const a=rows.map(([y,x,z,d=0,h=0,f=1,k=1])=>[y,x,z,d,h,f,k]),out=[];
  for(let i=0;i<a.length-1;i++){
    const u=a[i],v=a[i+1],dist=v[0]-u[0],N=Math.ceil(dist/spacing);
    out.push(u);
    const prev=a[i-1],next=a[i+2];
    for(let k=1;k<N;k++){
      const f=k/N;
      out.push(u.map((e,j)=>{
        if(!j)return e+dist*f;
        const diff=v[j]-e;
        const da=prev?dist*(e-prev[j])/(u[0]-prev[0]||1):diff;
        const db=next?dist*(next[j]-v[j])/(next[0]-v[0]||1):diff;
        const p=da*diff>0?2*da*diff/(da+diff):0;
        const q=db*diff>0?2*db*diff/(db+diff):0;
        return e+f*f*(3-2*f)*diff+f*(1-f)*((1-f)*p-f*q);
      }));
    }
  }
  out.push(a.at(-1));
  return out;
}

// Bend a continuous fabric tube about the elbow or knee. Rotate the
// cross-sections through the bend so the outside keeps its full radius.
// A separate rigid cuff can still follow the wrist without a seam here.
export function tailorBend(g,a,b,length,margin,shift=0){
  const {position,normal}=g.attributes;
  const points=position.array.slice(),directions=normal.array.slice();
  const rows=new Map();
  const swing=new T.Quaternion(),pose=new T.Quaternion(),v=V();
  for(let i=0;i<position.count;i++){
    const h=position.getY(i)+length-shift;
    if(h>=margin)continue;
    const factor=clamp((margin-h)/(margin*2),0,1);
    const eased=length?factor*(.696+.304*factor*(3-2*factor)):factor*factor*(3-2*factor);
    const w=Math.round(eased*128)/128;
    if(!rows.has(w))rows.set(w,[]);
    rows.get(w).push(3*i);
  }
  position.setUsage(T.DynamicDrawUsage);normal.setUsage(T.DynamicDrawUsage);
  // The rest bounds point down. Leave room for a raised hand or heel.
  g.boundingSphere=length?new T.Sphere(V(0,-length,0),length+178):new T.Sphere(V(0,225,0),412);
  return ()=>{
    swing.copy(a.quaternion).invert().multiply(b.quaternion);
    for(const [w,idx] of rows){
      pose.identity().slerp(swing,w);
      spin(pose,length,position.array,normal.array,points,directions,idx);
    }
    position.needsUpdate=normal.needsUpdate=true;
  };
}

// A swept sculpted lock, with individually controlled radius and depth.
// The curve also makes smooth, very thin accents such as a lip or lash.
export function sweep(p,c,knots,depth=.72,face=[0,0,1],sides=14,steps=5){
  const f=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
  const row=i=>knots[clamp(i,0,knots.length-1)],samples=[];
  for(let i=0;i<knots.length-1;i++)for(let j=0;j<steps;j++){
    const pt=row(i).slice(0,4).map((_,k)=>f(row(i-1)[k],row(i)[k],row(i+1)[k],row(i+2)[k],j/steps));
    pt[3]=Math.max(.18,pt[3]);samples.push(pt);
  }
  samples.push(knots.at(-1));
  return stroke(p,c,samples,sides,depth,face);
}
// A shaped patch with thickness, for the lapels, brow ridges and sharp
// profiles. Outline ordered counterclockwise when viewed from the front.
export function patch(p,c,points,depth=6,rise=2){
  const s=new Surface(),hue=color(c),pts=points.map(pt=>V(...pt));
  const n=pts.length,center=pts.reduce((v,u)=>v.add(u),V()).divideScalar(n);
  let wind=0;
  pts.forEach((a,i)=>{const b=pts[(i+1)%n];wind+=a.x*b.y-a.y*b.x});
  if(wind<0)pts.reverse();
  for(const [size,d,light] of [[.95,-depth,.58],[1,-depth*.43,.86],[.993,0,1],[.86,1.6,1]]){
    for(const a of pts){
      const v=center.clone().lerp(a,size);
      s.vert(v.x,v.y,v.z+d,0,0,hue.clone().multiplyScalar(light));
    }
  }
  const top=s.vert(center.x,center.y,center.z+rise,0,0,hue);
  const bottom=s.vert(center.x,center.y,center.z-depth,0,0,hue);
  for(let i=0;i<n;i++){
    const j=(i+1)%n;
    for(let k=0;k<3*n;k+=n)s.quad(k+i,k+j,k+j+n,k+i+n);
    s.tri(3*n+i,3*n+j,top);s.tri(j,i,bottom);
  }
  return s.finish(p,white);
}
