// Private caches for the picnic. Nothing in an actual street is baked
// or disposed when the cinematic goes away.
import * as T from 'three/webgpu';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {V,half,TAU} from './lib.js';
import {batch} from './static.js';

export function picnicKit(limited=false){
  const cache=new Map(),finishes=new Map(),items=new Set();
  function own(value){items.add(value);return value}
  function geo(key,build){
    if(!cache.has(key))cache.set(key,own(build()));
    return cache.get(key);
  }
  function mat(color,roughness=.67,metalness=0){
    if(color?.isMaterial)return color;
    const key=[color,roughness,metalness].join('/');
    if(!finishes.has(key))finishes.set(key,own(new T.MeshStandardMaterial({color,roughness,metalness})));
    return finishes.get(key);
  }
  function mesh(parent,g,c,x=0,y=0,z=0,cast=true){
    const part=new T.Mesh(own(g),mat(c));
    part.position.set(x,y,z);part.castShadow=cast;part.receiveShadow=true;
    parent.add(part);return part;
  }
  function box(parent,c,x,y,z,w,h,d,r=0){
    const g=r?geo('round'+[w,h,d,r],()=>new RoundedBoxGeometry(w,h,d,2,r))
      :geo('cube',()=>new T.BoxGeometry());
    const part=mesh(parent,g,c,x,y,z);
    if(!r)part.scale.set(w,h,d);
    return part;
  }
  function ball(parent,c,x,y,z,rx,ry=rx,rz=rx,n=20){
    const g=geo('oval'+n,()=>new T.SphereGeometry(1,n,Math.ceil(n*.66)));
    const part=mesh(parent,g,c,x,y,z);
    part.scale.set(rx,ry,rz);
    return part;
  }
  function cylinder(parent,c,x,y,z,r,h,n=36,top=r){
    const g=geo('disc'+[n,top/r],()=>new T.CylinderGeometry(top/r,1,1,n));
    const part=mesh(parent,g,c,x,y,z);
    part.scale.set(r,h,r);return part;
  }
  function tube(parent,c,path,r,n=24,sides=8,closed=false){
    const curve=new T.CatmullRomCurve3(path.map(p=>p.isVector3?p:V(...p)),closed);
    return mesh(parent,new T.TubeGeometry(curve,n,r,sides,closed),c);
  }
  function ring(parent,c,x,y,z,r,t,n=96,s=8){
    const g=geo('loop'+[r,t,n,s],()=>new T.TorusGeometry(r,t,s,n));
    const part=mesh(parent,g,c,x,y,z);
    part.rotation.x=half;
    return part;
  }
  function spin(parent,c,path,segments=96){
    const points=path.map(([x,y])=>new T.Vector2(x,y));
    return mesh(parent,new T.LatheGeometry(points,segments,0,TAU),c);
  }
  function repeat(parent,g,m,count,place){
    const mesh=new T.InstancedMesh(own(g),mat(m),count);
    const p=new T.Object3D();
    for(let i=0;i<count;i++){
      p.position.set(0,0,0);p.rotation.set(0,0,0);p.scale.setScalar(1);
      const c=place(p,i,TAU*i/count);
      p.updateMatrix();mesh.setMatrixAt(i,p.matrix);
      if(c!=null)mesh.setColorAt(i,new T.Color(c));
    }
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);return own(mesh);
  }
  function dispose(){
    for(const item of items)item.dispose();
    items.clear();cache.clear();finishes.clear();
  }
  // Merge rigid ornaments with the same finish. The global material
  // layout cache must never own a one-off banner, shadow or cloth map.
  // Keep textured objects and independently moving groups out of it.
  function pack(root){
    if(!limited)return;
    root.traverse(o=>{if(o.material?.map||o.material?.transparent)o.userData.live=true});
    batch(root,o=>own(o.geometry));
  }
  return {mesh,mat,ball,box,ring,cylinder,tube,spin,repeat,own,dispose,limited,pack};
}
