import * as T from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {clamp,mix,sCurve,fade,rng} from './scalar.js';

export const PI = Math.PI, TAU = PI*2, half = PI*.5;
export {clamp,mix,sCurve,fade,rng};
export const V = (x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const tint = (c,m)=>new T.Color(c).multiplyScalar(m);
export function cache(){
  const items=new Map();
  return (key,fn)=>{if(!items.has(key))items.set(key,fn());return items.get(key)};
}
const shapes=cache(),paints=cache();
export function mat(color,roughness=.79,metalness=0,extras){
  if(color?.isMaterial)return color;
  if(extras)return new T.MeshStandardMaterial({color,roughness,metalness,...extras});
  const k=[color?.isColor?color.getHex():color,roughness,metalness].join('-');
  return paints(k,()=>new T.MeshStandardMaterial({color,roughness,metalness}));
}
export const enamel=(c)=>mat(c,.34,.14),metal=(c=0xaaa8a2)=>mat(c,.4,.68);
export function group(parent,x=0,y=0,z=0,yaw=0,name=''){
  const g=new T.Group();
  g.position.set(x,y,z);g.rotation.y=yaw;g.name=name;
  if(parent)parent.add(g);
  return g;
}
export function mesh(p,geo,c,x=0,y=0,z=0,cast=true,receive=true){
  const o=new T.Mesh(geo,mat(c));
  o.position.set(x,y,z);o.castShadow=cast;o.receiveShadow=receive;
  if(p)p.add(o);
  return o;
}
export function box(p,c,x,y,z,w,h,d,r=0,n=1){
  const geo=r?shapes('rb'+[w,h,d,r,n],()=>new RoundedBoxGeometry(w,h,d,n,r)):shapes('b',()=>new T.BoxGeometry());
  const o=mesh(p,geo,c,x,y,z);
  if(!r)o.scale.set(w,h,d);
  return o;
}
export function ball(p,c,x,y,z,rx,ry=rx,rz=rx,n=12){
  const geo=shapes('s'+n,()=>new T.SphereGeometry(1,n,Math.max(5,Math.round(n*.62))));
  const o=mesh(p,geo,c,x,y,z);o.scale.set(rx,ry,rz);return o;
}
export function cyl(p,c,x,y,z,r,h,n=12,top=r,open=false){
  const rat=top/r;
  const geo=shapes('c'+[n,rat,open],()=>new T.CylinderGeometry(rat,1,1,n,1,open));
  const o=mesh(p,geo,c,x,y,z);o.scale.set(r,h,r);return o;
}
export function ring(p,c,x,y,z,r,t,n=24,s=6){
  const geo=shapes('t'+[r,t,n,s],()=>new T.TorusGeometry(r,t,s,n));
  return mesh(p,geo,c,x,y,z);
}
const yAxis=V(0,1,0);
function orient(o,a,b){
  const v=V(...b).sub(V(...a));
  o.scale.y=v.length();
  o.position.copy(v).multiplyScalar(.5).add(V(...a));
  o.quaternion.setFromUnitVectors(yAxis,v.normalize());
  return o;
}
export const beam=(p,c,a,b,w,d=w)=>orient(box(p,c,0,0,0,w,1,d),a,b);
export const rod=(p,c,a,b,r,n=8,top=r)=>orient(cyl(p,c,0,0,0,r,1,n,top),a,b);
export function tube(p,c,points,r,n=20,sides=6,closed=false){
  const curve=new T.CatmullRomCurve3(points.map(a=>V(...a)),closed);
  return mesh(p,new T.TubeGeometry(curve,n,r,sides,closed),c);
}
export function canvas(w,h){
  if(typeof document==='undefined')return new OffscreenCanvas(w,h);
  const can=document.createElement('canvas');can.width=w;can.height=h;
  return can;
}
// Only opt in on canvases whose pixels are read back during generation.
export const readPixels={willReadFrequently:true};
export function tex(w,h,fn,repeat=false,contextOptions){
  const can=canvas(w,h);
  const g=can.getContext('2d',contextOptions);fn(g,w,h,can);
  return canvasTexture(can,repeat);
}
export function canvasTexture(can,repeat=false){
  const t=new T.CanvasTexture(can);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;
  if(repeat)t.wrapT=t.wrapS=T.RepeatWrapping;
  return t;
}
export function flat(p,c,x,y,z,w,h,horiz=true){
  const o=mesh(p,shapes('p',()=>new T.PlaneGeometry()),c,x,y,z,false,true);
  o.scale.set(w,h,1);if(horiz)o.rotation.x=-half;return o;
}
export function shade(p,x,y,z,w,d,alpha=.55,square=1){
  const m=paints('shade'+[alpha,square],()=>{
    const map=shapes('soft'+square,()=>tex(96,96,(g,w,h)=>{
      const im=g.createImageData(w,h);
      for(let j=0;j<w;j++)for(let i=0;i<h;i++){
        const dx=Math.abs((i+.5)*2/w-1),dz=Math.abs((j+.5)*2/h-1);
        const r=Math.pow(dx**(2*square)+dz**(2*square),.5/square);
        const k=(j*w+i)*4;
        im.data.set([255,255,255,Math.round(255*fade(1,.1,r)**1.55)],k);
      }
      g.putImageData(im,0,0);
    }));
    return new T.MeshBasicMaterial({map,color:0x211725,transparent:true,opacity:alpha,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-1});
  });
  const o=flat(p,m,x,y,z,w,d);o.receiveShadow=false;o.renderOrder=1;return o;
}
// New indexed surfaces have packed xyz attributes. Accumulate each face in
// index order, with the same Float32 rounding at each addition as Three's
// computeVertexNormals. This also keeps zero-area faces and seams intact.
export function indexedNormals(g){
  const pos=g.attributes.position.array,idx=g.index.array;
  let normal=g.attributes.normal;
  if(!normal){
    normal=new T.BufferAttribute(new Float32Array(pos.length),3);
    g.setAttribute('normal',normal);
  }else normal.array.fill(0);
  // Keep the two tight loops on typed arrays only. A single call from
  // terrain can have more faces than all the small props put together.
  // Avoid specializing either pass on a particular geometry layout.
  sumFaceNormals(pos,idx,normal.array);
  unitNormals(normal.array);
  normal.needsUpdate=true;
}
function sumFaceNormals(pos,idx,n){
  for(let j=0;j<idx.length;j+=3){
    const a=3*idx[j],b=3*idx[j+1],c=3*idx[j+2];
    const x=pos[c]-pos[b],y=pos[c+1]-pos[b+1],z=pos[c+2]-pos[b+2];
    const u=pos[a]-pos[b],v=pos[a+1]-pos[b+1],w=pos[a+2]-pos[b+2];
    const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u;
    n[a]+=nx;n[a+1]+=ny;n[a+2]+=nz;
    n[b]+=nx;n[b+1]+=ny;n[b+2]+=nz;
    n[c]+=nx;n[c+1]+=ny;n[c+2]+=nz;
  }
}
function unitNormals(n){
  for(let i=0;i<n.length;i+=3){
    const x=n[i],y=n[i+1],z=n[i+2];
    const s=1/(Math.sqrt(x*x+y*y+z*z)||1);
    n[i]=x*s;n[i+1]=y*s;n[i+2]=z*s;
  }
}
export class Surface{
  pos=[];idx=[];uv=[];rgb=[];nrm=[];
  vert(x,y,z,u=0,v=0,c=1,n=null){
    const i=this.pos.length/3;
    this.pos.push(x,y,z);this.uv.push(u,v);
    if(c?.isColor)this.rgb.push(c.r,c.g,c.b);else this.rgb.push(c,c,c);
    if(n)this.nrm.push(...n);
    return i;
  }
  quad(a,b,c,d){this.idx.push(a,b,d,b,c,d)}
  tri(a,b,c){this.idx.push(a,b,c)}
  geometry(){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    geo.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
    geo.setIndex(this.idx);
    if(this.nrm.length===this.pos.length)geo.setAttribute('normal',new T.Float32BufferAttribute(this.nrm,3));
    else indexedNormals(geo);
    return geo;
  }
  finish(p,c,cast=true,receive=true){
    if(!this.idx.length)return;
    const m=mat(c);
    if(!m.vertexColors){throw new Error('Surface needs a vertex-colored material')}
    return mesh(p,this.geometry(),m,0,0,0,cast,receive);
  }
}
