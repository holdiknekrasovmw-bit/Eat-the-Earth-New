/* The cars are drawn in metres, positive Z forward. Surfaces share a set of
 * longitudinal sections, so the shut lines and lamps follow the stamped metal. */
import * as T from 'three/webgpu'
import {indexedNormals} from './lib.js'

export const PI = Math.PI, TAU = 2 * PI
export const v = (x=0,y=0,z=0) => new T.Vector3(x,y,z)
export const mix = (a,b,t)=>a+(b-a)*t
export const sat = t=>Math.min(1,Math.max(0,t))
export const smooth = (a,b,t)=>{let x=sat((t-a)/(b-a));return x*x*(3-2*x)}
export const range = (n,a=0,b=1)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n))
export const unique = (...parts)=>Array.from(new Set(parts.flat().map(x=>+x.toFixed(7)))).sort((a,b)=>a-b)
export const cProfile = (pts,x)=>{
 if(x<=pts[0][0])return pts[0][1]
 for(let i=1;i<pts.length;i++){
  let [x1,b]=pts[i], [x0,a]=pts[i-1]
  if(x<=x1)return mix(a,b,(x-x0)/(x1-x0))
 }
 return pts[pts.length-1][1]
}
export const group = (parent,name,x=0,y=0,z=0)=>{
 const g = new T.Group()
 g.position.set(x,y,z)
 g.name=name
 parent.add(g)
 return g
}
const meshCache=new Map()
export const geo=(id,make)=>{if(!meshCache.has(id))meshCache.set(id,make());return meshCache.get(id)}
export function mesh(p,m,g,x=0,y=0,z=0){
 const o=new T.Mesh(g,m)
 o.position.set(x,y,z)
 o.castShadow=!m.transparent && !m.isMeshBasicMaterial
 o.receiveShadow=!m.isMeshBasicMaterial
 p.add(o)
 return o
}
const materialCache = new Map()
export function standard(color,roughness=.5,metalness=.05,extra={}) {
 const key=JSON.stringify([color,roughness,metalness,extra])
 if(!materialCache.has(key)){
  let m=new T.MeshStandardMaterial({color,roughness,metalness,...extra})
  materialCache.set(key,m)
 }
 return materialCache.get(key)
}
function glazing(opacity) {
 return new T.MeshPhysicalMaterial({color:0xffffff,roughness:.089,metalness:.05,ior:2.97,specularIntensity:1.58,transparent:true,depthWrite:true,opacity,vertexColors:true})
}
export const M={
 rubber:standard(0x1a1e25,.82,.01),
 black:standard(0x11151d,.50,.035),
 seal:standard(0x131821,.68,.025),
 glossBlack:standard(0x090d14,.19,.2),
 blackTrim:standard(0x28303a,.38,.24),
 dark:standard(0x080a0e,.95,0),
 gunmetal:standard(0x505968,.28,.57),
 aluminum:standard(0xb1bac6,.28,.48),
 bright:standard(0xd5dae5,.19,.42),
 darkChrome:standard(0x495465,.14,.68),
 mirror:standard(0x8b9eae,.07,.75),
 glass:glazing(.773),
 wind:glazing(.723),
 innerGlass:standard(0x0f1d2d,.23,.11,{transparent:true,depthWrite:false,opacity:.79,side:T.BackSide}),
 tint:glazing(.78),
 seat:standard(0x28313b,.86,0),
 stitch:standard(0x3c4450,.85,0),
 lens:standard(0xabc8df,.08,.35,{transparent:true,depthWrite:false,opacity:.27}),
 redLens:standard(0xb80b18,.16,.19),
 orange:standard(0xff7717,.25,.22),
 led:standard(0xd7eaff,.20,.22,{emissive:0x485359}),
 brake:standard(0xff2833,.22,.15,{emissive:0x5d0c03}),
}
export function box(p,m,x,y,z,w,h,d,r=0){
 const key='box:'+ [w,h,d,r].join(',')
 let g=geo(key,()=>{
  if(!r)return new T.BoxGeometry(w,h,d)
  let segs=3
  let b=new T.BoxGeometry(1,1,1,segs,segs,segs)
  let pos=b.attributes.position, normal=b.attributes.normal
  r=Math.min(w*.495,h*.495,d*.495,r)
  let scales=v(w*.5-r,h*.5-r,d*.5-r)
  for(let i=0;i<pos.count;i++){
   const q=v().fromBufferAttribute(pos,i)
   const delta=v(Math.abs(q.x)>.4?Math.sign(q.x):0,Math.abs(q.y)>.4?Math.sign(q.y):0,Math.abs(q.z)>.4?Math.sign(q.z):0).normalize()
   normal.setXYZ(i,delta.x,delta.y,delta.z)
   q.set(Math.sign(q.x),Math.sign(q.y),Math.sign(q.z)).multiply(scales).addScaledVector(delta,r)
   pos.setXYZ(i,q.x,q.y,q.z)
  }
  return b
 })
 return mesh(p,m,g,x,y,z)
}
export function disc(p,m,x,y,z,r,d,axis='x',n=28,r2=r){
 let o=mesh(p,m,geo('disc:'+ [r,d,n,r2],()=>new T.CylinderGeometry(r2,r,d,n)),x,y,z)
 if(axis==='x')o.rotation.z=-PI/2
 if(axis==='z')o.rotation.x=PI/2
 return o
}
export function ellipsoid(p,m,x,y,z,w,h,d,n=16){
 const o=mesh(p,m,geo('sphere:'+n,()=>new T.SphereGeometry(1,n,n/2)),x,y,z)
 o.scale.set(w,h,d)
 return o
}
export function bar(p,m,a,b,r,n=8,r2=r){
 let d=b.clone().sub(a)
 let q=disc(p,m,(a.x+b.x)*.5,(a.y+b.y)*.5,(a.z+b.z)*.5,r,d.length(),'y',n,r2)
 q.quaternion.setFromUnitVectors(v(0,1,0),d.normalize())
 return q
}
export const at=(fn,count)=>range(count).map(fn)
export function cable(p,m,path,r=.003,sides=5){
 if(path.length<2)return
 const closed=path[0].distanceToSquared(path[path.length-1])<1e-10
 const curve=new T.CatmullRomCurve3(closed?path.slice(0,-1):path,closed)
 const segments=Math.max(2,path.length-(closed?0:1))
 return mesh(p,m,new T.TubeGeometry(curve,segments,r,sides,closed))
}
// Shared section loft. An explicit direction is useful for mirrored bodywork.
export const X=v(1,0,0),Y=v(0,1,0),Z=v(0,0,1)
export function patch(p,m,u,vv,point,face,uv=null,customNormals=false) {
 const U=Array.isArray(u)?u:range(u), V=Array.isArray(vv)?vv:range(vv)
 const n=U.length, l=V.length, pos=new Float32Array(n*l*3), tex=new Float32Array(n*l*2)
 const Ids=n*l>65535?Uint32Array:Uint16Array,idx=new Ids((n-1)*(l-1)*6)
 for(let j=0;j<l;j++)for(let i=0;i<n;i++){
  let k=j*n+i, a=U[i],b=V[j]
  const r=point(a,b,i,j)
  pos[3*k]=r.x;pos[3*k+1]=r.y;pos[3*k+2]=r.z
  if(uv){
   const coord=uv(a,b,i,j)
   tex[k*2]=coord[0];tex[k*2+1]=coord[1]
  }else{
   tex[k*2]=i/(n-1);tex[k*2+1]=j/(l-1)
  }
 }
 let backward=false
 if(typeof face==='boolean') backward=face
 else if(face) {
  let k=(Math.floor((l-1)/2)*n+Math.floor((n-1)/2))*3
  const q=v().fromArray(pos,k)
  let norm=v().fromArray(pos,k+3).sub(q).cross(v().fromArray(pos,k+n*3).sub(q))
  backward=norm.dot(face)<0
 }
 let k=0
 for(let j=1;j<l;j++)for(let i=1;i<n;i++){
  let d=j*n+i,c=d-1,b=d-n,a=b-1
  idx[k++]=a;idx[k++]=backward?c:b;idx[k++]=backward?b:c
  idx[k++]=b;idx[k++]=backward?c:d;idx[k++]=backward?d:c
 }
 let g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(pos,3))
 g.setAttribute('uv',new T.BufferAttribute(tex,2));g.setIndex(new T.BufferAttribute(idx,1))
 if(customNormals)g.setAttribute('normal',new T.BufferAttribute(new Float32Array(pos.length),3))
 else indexedNormals(g)
 return mesh(p,m,g)
}
export function soften(points,n=2){
 let p=points
 for(let j=0;j<n;j++){
  let q=[]
  for(let i=0;i<p.length;i++){
   const a=p[i],b=p[(i+1)%p.length]
   for(let k of [.14,.86])q.push([mix(a[0],b[0],k),mix(a[1],b[1],k)])
  }
  p=q
 }
 return p
}
export function panel(p,m,coordinates,fn,face,depth=0,trim=null,trimRadius=.0035,steps=1){
 let pts=soften(coordinates,steps)
 let center=pts.reduce(([x,y],[a,b])=>[x+a/pts.length,y+b/pts.length],[0,0])
 pts.push(pts[0])
 const contour=pts.map(([x,y])=>fn(x,y,depth))
 if(trim)cable(p,trim,contour,trimRadius)
 let g=patch(p,m,pts.length-1,[.001,.32,.69,1],(u,f,i)=>{
  const [x,y]=pts[i]
  return fn(mix(center[0],x,f),mix(center[1],y,f),depth)
 },face)
 return g
}
export function canvasMap(w,h,draw,name) {
 // A street worker only needs a stable paint ID to batch each mesh.
 // The main thread runs the same canvas recipes, including local fonts.
 if(typeof document==='undefined'&&name){
  const placeholder=new T.Texture()
  placeholder.name=name
  return placeholder
 }
 const c=document.createElement('canvas')
 c.width=w;c.height=h
 const ctx=c.getContext('2d');draw(ctx,w,h)
 const tex=new T.CanvasTexture(c)
 tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;tex.wrapS=tex.wrapT=T.RepeatWrapping
 return tex
}
let shadows
export function shadowPaint(){
 if(!shadows){
  const tex=canvasMap(128,128,(g,n)=>{
   let grad=g.createRadialGradient(n*.5,n*.5,0,n*.5,n*.5,n*.5)
   for(let [t,c] of [[0,'#130e24fb'],[.55,'#130f22d5'],[.86,'#180f2227'],[1,'#170e2200']]){
    grad.addColorStop(t,c)
   }
   g.fillStyle=grad;g.fillRect(0,0,n,n)
  },'shadow')
  shadows=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,opacity:.68,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-1})
 }
 return shadows
}
export function groundShade(p,x,z,w,d) {
 const o=mesh(p,shadowPaint(),geo('shadePlane',()=>new T.PlaneGeometry(1,1)),x,.008,z)
 o.rotation.x=-PI/2;o.scale.set(w,d,1)
 return o
}
