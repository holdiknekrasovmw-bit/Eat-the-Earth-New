// Shared geometry for vegetation. Y is up, distances in metres.
import * as T from 'three/webgpu';
import { shade, tex, rng, readPixels } from './lib.js';
import { PlantBuffer } from './plant-buffer.js';

const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const C=hex=>new T.Color(hex);
const up=V(0,1,0);
const pi=Math.PI, tau=pi*2;
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const spun=(a,y=0)=>V(Math.cos(a),y,Math.sin(a));
const ring=(a,d,y=0)=>V(Math.cos(a)*d,y,Math.sin(a)*d);
const local=(p,d,u)=>p.clone().addScaledVector(d,u);
const between=(a,b,t)=>a.clone().lerp(b,t);
const tint=(c,x)=>c.clone().multiplyScalar(x);

class Batch extends PlantBuffer {
  vertex(p,n,c,u=0,v=0){
    this.point(p.x,p.y,p.z,n.x,n.y,n.z,c,u,v);
  }
  quad(a,b,c,d,both=false){
    this.tri(a,b,c);this.tri(c,d,a);
    if(both){this.tri(c,b,a);this.tri(a,d,c)}
  }
  mesh(parent,mat,name){
    if(!this.length)return;
    const o=new T.Mesh(this.geometry(),mat);
    o.name=name;
    o.castShadow=o.receiveShadow=true;
    parent.add(o);
    return o;
  }
}

function group(parent,x,z,name){
  const g=new T.Group();
  g.name=name;g.position.set(x,0,z);
  parent.add(g);
  return g;
}

function spanOf(dir,angle,a=V()){
  if(Math.abs(dir.y)>.96)a.set(0,0,1);else a.set(0,1,0);
  return a.cross(dir).normalize().applyAxisAngle(dir,angle);
}

const satin=new T.MeshLambertMaterial({name:'Orchard colors',vertexColors:true});
// Stems and petals share a draw. Use one triangle per face and let the
// material cover both sides in the color and shadow passes. Otherwise
// reverse copies of a petal would compete at the exact same depth.
const petalPaint=new T.MeshLambertMaterial({name:'Orchard colors',vertexColors:true,side:T.DoubleSide});
let wood;
function gouache(){
  if(wood)return wood;
  const map=tex(384,768,(g,w,h)=>{
    const r=rng(814);
    g.fillStyle='#eadccc';g.fillRect(0,0,w,h);
    // Short dry-brush strokes, elongated in the grain of the taper.
    for(let i=0;i<152;i++){
      const x=r()*w,y=r()*h,m=r()**3;
      const width=1.6+m*17,length=r.range(18,196);
      const bend=r.range(-9,9),tip=r.range(-17,17);
      g.fillStyle=i%3===1 ? 'rgba(255,250,225,.19)' : i%3===2 ? 'rgba(125,88,70,.12)' : 'rgba(133,105,98,.14)';
      for(let u of [0,x<w*.5 ? w : -w])for(let v of [0,-h]){
        g.save();g.translate(x+u,y+v);g.beginPath();
        g.moveTo(0,0);g.lineTo(bend+width*.71,length*.23);
        g.lineTo(tip+width*.88,length*.91);g.lineTo(tip,length);
        g.lineTo(bend-width*.25,length*.36);g.fill();g.restore();
      }
    }
  },true,readPixels);
  map.anisotropy=2;
  wood=new T.MeshLambertMaterial({name:'Brushed maple bark',vertexColors:true,map});
  wood.userData.trunk=true;
  return wood;
}
function grounding(parent,w,d){shade(parent,0,.01,0,w,d,.53)}

// A gently twisting polygonal cross-section. Each plane has a painted value
// and each corner retains enough roundness to catch a rim of sunlight.
function branch(b,path,radii,n,col,r,parent=0){
  // Round the shoulder of the main forks, preserving the branch centers.
  if(n>=8&&path.length>=3){
    const curve=[path[0]],sizes=[radii[0]];
    for(let i=1;i<path.length-1;i++)for(const j of [i-1,i+1]){
      const u=Math.min(.19,radii[i]*1.3/Math.max(.01,path[i].distanceTo(path[j])));
      curve.push(between(path[i],path[j],u));
      sizes.push(radii[i]+u*(radii[j]-radii[i]));
    }
    curve.push(path[path.length-1]);sizes.push(radii[radii.length-1]);
    path=curve;radii=sizes;
  }
  // Keep the rounded sweep in tree-local metres. Its rings also define
  // the load-bearing cross sections when the bark is cut.
  const iArm=b.arms?.length;
  const rings=b.arms&&new Float32Array(path.length*n*3);
  if(b.arms)b.arms.push({start:b.length,n,parent,rings,path:path.map((p,i)=>[p.x,p.y,p.z,radii[i]])});
  const turn=(r()-.5)*.54;
  let tangent,prev,span=0;
  const u=r(),v=r(),s=Math.max(.12,tau*radii[0]);
  const paint=Array.from({length:n},()=>.9+.2*r());
  const wobble=Array.from({length:n},()=>.94+.13*r());
  const side=V(),shadeN=V(),color=C(),shadeC=C();
  function vert(q,j,t){
    b.vertex(q.p,shadeN.copy(q.n).lerp(side,.5).normalize(),
      shadeC.copy(color).multiplyScalar(q.c),u+j/n,v+t/(1.38*s));
  }
  for(let i=0;i<path.length;i++){
    const root=path[i],lo=path[Math.max(0,i-1)],hi=path[Math.min(i+1,path.length-1)];
    const axis=hi.clone().sub(lo).normalize();
    if(!tangent)tangent=spanOf(axis,r()*tau);
    tangent.addScaledVector(axis,-axis.dot(tangent)).normalize();
    const across=axis.clone().cross(tangent);
    const f=i/(path.length-1);
    const ring=[];
    const step=i?root.distanceTo(lo):0;
    span+=step;
    for(let j=0;j<n;j++){
      const t=tau*j/n+turn*f;
      const normal=tangent.clone().multiplyScalar(Math.cos(t)).addScaledVector(across,Math.sin(t));
      const p=local(root,normal,radii[i]*wobble[j]);
      if(rings)p.toArray(rings,3*(i*n+j));
      ring.push({p,n : normal,c : root.y<.012 ? .52 : f>.78 ? .75 : .98});
    }
    if(i)for(let j=0;j<n;j++){
      const id=b.length;
      const k=(j+1)%n;
      side.copy(ring[j].n).add(ring[k].n).normalize();
      color.copy(col).multiplyScalar(paint[j]);
      vert(prev[j],j,span-step);vert(prev[k],j+1,span-step);
      vert(ring[k],j+1,span);vert(ring[j],j,span);
      b.quad(id,id+1,id+2,id+3);
    }
    // Close the tube at its hidden ends. The stock sampler looks down
    // through the crown as well as across the bark. Without a base it
    // can mistake a branch above a cut for the bottom of the tree.
    if(!i||i===path.length-1){
      const first=b.length,normal=axis.clone().multiplyScalar(i?1:-1);
      const shade=tint(col,i?.75:.52);
      for(let j=0;j<n;j++){
        const theta=tau*j/n;
        b.vertex(ring[j].p,normal,shade,u+.12*Math.cos(theta),v+.12*Math.sin(theta));
      }
      for(let j=1;j<n-1;j++){
        if(i)b.tri(first,first+j,first+j+1);
        else b.tri(first,first+j+1,first+j);
      }
    }
    prev=ring;
  }
  return iArm;
}

// A broad, folded blade. Its ridge and asymmetrical shoulders continue
// outside the painted volume, breaking the silhouette in angular groups.
function blade(b,p,n,d,length,width,color){
  const a=b.length;
  const side=n.clone().cross(d).normalize();
  const end=local(local(p,d,length),n,length*.17);
  const shoulder=local(local(p,d,length*.52),n,length*.06);
  const l=local(shoulder,side,-width*.53),r=local(shoulder,side,width*.47);
  const left=local(n,side,-.27).normalize(),right=local(n,side,.22).normalize();
  b.vertex(p,n,tint(color,.72));
  b.vertex(l,left,tint(color,.91));
  b.vertex(local(local(l,d,length*.24),side,width*.12),left,tint(color,1.04));
  b.vertex(end,n,tint(color,1.20));
  b.vertex(local(local(r,d,length*.23),side,-width*.14),right,tint(color,1.12));
  b.vertex(r,right,tint(color,1.01));
  b.tri(a,a+1,a+2);b.tri(a,a+2,a+3);
  b.tri(a,a+3,a+4);b.tri(a,a+4,a+5);
}

function floret(b,p,n,radius,color,petals,phase,disc){
  const a=spanOf(n,phase);
  for(let j=0;j<petals;j++){
    const d=a.clone().applyAxisAngle(n,tau*j/petals);
    const side=n.clone().cross(d);
    const middle=local(p,d,.63*radius);
    const end=local(local(p,d,radius),n,radius*(.17+.09*Math.sin(j*3)));
    const w=radius*2.07/petals;
    const i=b.length;
    b.vertex(p,n,tint(color,.62));
    b.vertex(local(middle,side,-w),local(n,side,.19).normalize(),tint(color,.93));
    b.vertex(local(end,side,-w*.6),local(n,d,-.3).normalize(),tint(color,1.16));
    b.vertex(local(end,side,w*.58),local(n,d,-.28).normalize(),tint(color,1.11));
    b.vertex(local(middle,side,w),local(n,side,-.23).normalize(),color);
    b.tri(i,i+1,i+4);b.quad(i+1,i+2,i+3,i+4);
  }
  const m=b.length;
  b.vertex(local(p,n,radius*.25),n,tint(disc,1.34));
  for(let k=0;k<5;k++){
    const d=a.clone().applyAxisAngle(n,tau*k/5);
    b.vertex(local(local(p,d,radius*.31),n,radius*.061),local(n,d,.55).normalize(),disc);
    b.tri(m,m+k+1,m+(k+1)%5+1);
  }
}
export {V,C,up,pi,tau,clamp,spun,ring,local,between,tint,Batch,group,spanOf,satin,petalPaint,gouache,
  grounding,branch,blade,floret,rng};

let painted;
export function paintLeaves(){
  if(painted)return painted;
  const map=tex(768,384,(g,w,h)=>{
    g.fillStyle='#d8e3cc';g.fillRect(0,0,w,h);
    const r=rng(508);
    // Overlapping, folded brush marks cover the shaded interior of the tree.
    // Keep a close value range so distant patches read as a single shape.
    for(let i=0;i<595;i++){
      const x=w*r(),y=h*r();
      const length=24+r()*48;
      const width=length*(.55+.33*r());
      const tilt=r.range(-2.14,2.14);
      const dark=i%5===0;
      const colors=dark ? ['#8fa882','#abc09b'] : i%3===0 ? ['#fdf9da','#f1f1cf'] : ['#d1dfc2','#e4eccd'];
      const ku=x<length ? [0,w] : x+length>w ? [0,-w] : [0];
      const kv=y<length ? [0,h] : y+length>h ? [0,-h] : [0];
      for(let dx of ku)for(let dy of kv){
        g.save();g.translate(x+dx,y+dy);g.rotate(tilt);g.scale(width,length);
        for(let k=0;k<2;k++){
          const side=k===0 ? 1 : -1;
          g.beginPath();g.moveTo(0,.47);g.lineTo(side*.49,.08);
          g.lineTo(side*.37,-.22);g.lineTo(-.08,-.53);
          g.closePath();g.fillStyle=colors[k];g.fill();
        }
        g.restore();
      }
    }
  },true);
  map.anisotropy=2;
  painted=new T.MeshLambertMaterial({name:'Painted foliage',vertexColors:true,emissive:0x0d1d13,map});
  return painted;
}
