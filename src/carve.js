import {releaseCut} from './cut-lifetime.js';
// Cut the original textured triangles, retaining paint, chrome, lamps,
// bark, etc. The rendering batch stays intact until an object is touched.
import * as T from 'three/webgpu';
import {V, Surface, clamp, mix, TAU} from './lib.js';

import {stock} from './stock.js';
import {markBranches} from './branches.js';


const fallback=new WeakMap();
function staticPaint(m){
  if(!m.isNodeMaterial||m.userData?.staticIcing)return m;
  if(m.userData?.staticSkin)return m.userData.staticSkin;
  if(!fallback.has(m))fallback.set(m,new T.MeshLambertMaterial({map:m.map,color:m.color,
    side:m.side,vertexColors:m.vertexColors,alphaTest:m.alphaTest,emissive:m.emissive}));
  return fallback.get(m);
}
function setMesh(g,m,cast=true,receive=true){
  const o=new T.Mesh(g,m);
  o.castShadow=cast;o.receiveShadow=receive;
  o.layers.enable(1);
  return o;
}
// Change the draw ranges only. Remote lifts use this for one render
// pass, with all physical and navigational state still authoritative.
export function maskPaint(t,hidden){
  for(const r of t.regions){
    const ix=r.mesh.geometry.index;
    if(hidden){
      r.backup??=ix.array.slice(r.start,r.end);
      ix.array.fill(0,r.start,r.end);
    }else if(r.backup)ix.array.set(r.backup,r.start);
    else continue;
    ix.addUpdateRange(r.start,r.end-r.start);
    ix.needsUpdate=true;
  }
}
export function hideSource(t,hidden){
  maskPaint(t,hidden);
  // Porch landings and treads are floor heights, independent of the
  // original walls. Keep them underfoot when a wall changes mesh.
  for(const b of t.blocks)b.off=hidden&&b.length<5;
  if(!hidden&&t.live)disposeCuts(t);
}

// Undo can put back the original instanced draw ranges exactly. Only the
// first touch needs to pull a shell out of a street batch.
function extractRegion(t,r) {
  const {mesh:source,slot,start,end}=r;
  if(slot<0||source.material.isMeshBasicMaterial&&source.material.transparent)return;
  const part=t.parts[slot];
  if(!part)return;
  const local=t.frame.clone().invert().multiply(source.matrixWorld);
  const g=source.geometry;
  // Rebase a private index buffer, copying the original batch only once.
  const ix=r.backup?r.backup.slice():g.index.array.slice(start,end);
  if(!ix.length)return;
  let first=Infinity,last=0;
  for(let i=0;i<ix.length;i++){
    first=Math.min(first,ix[i]);last=Math.max(last,ix[i]);
  }
  for(let i=0;i<ix.length;i++)ix[i]-=first;
  if(local.determinant()<0)for(let j=0;j<ix.length;j+=3){
    const b=ix[j+1];ix[j+1]=ix[j+2];ix[j+2]=b;
  }
  const geometry=new T.BufferGeometry();
  geometry.setIndex(new T.BufferAttribute(ix,1));
  for(const k of ['position','normal','color','uv']){
    const attr=g.attributes[k],n=attr.itemSize;
    geometry.setAttribute(k,new T.BufferAttribute(attr.array.slice(n*first,n*(last+1)),n));
  }
  geometry.applyMatrix4(local);geometry.computeBoundingBox();geometry.computeBoundingSphere();
  const o=setMesh(geometry,staticPaint(source.material),source.castShadow,source.receiveShadow);
  o.portion=part;o.renderOrder=source.renderOrder;
  o.name=source.name||source.material.name;
  if(t.arbor)markBranches(o,t.arbor);
  part.root.add(o);part.bounds.union(geometry.boundingBox);
}
export function carve(t,defer=false) {
  if(t.carved){
    if(!defer)for(const p of t.parts)if(!p.empty&&!p.form){p.form=stock(p);p.ids=p.form.ids}
    return;
  }
  for(const p of t.parts){
    p.root=new T.Group();p.root.name=t.name+' shell';p.bounds=new T.Box3();
  }
  for(const r of t.regions)extractRegion(t,r);
  for(const p of t.parts){
    p.empty=p.bounds.isEmpty();
    if(p.empty)continue;
    p.size=p.bounds.getSize(V());p.center=p.bounds.getCenter(V());
    if(!defer){p.form=stock(p);p.ids=p.form.ids}
    p.attached=true;
  }
  t.carved=true;
}
export function reveal(){}
export function disposeCuts(t){
  if(!t.carved)return;
  for(const p of t.parts){
    p.root.removeFromParent();
    for(const o of p.root.children)releaseCut(o);
    p.rig=null;p.root=p.form=p.ids=null;
  }
  t.carved=false;
}

// A detached branch can land several metres from a tree, but both keep
// their original local coordinates in a saved stroke. Crowns and rails
// overlap in that space. Resolve ambiguous boxes against the surviving
// triangles before replaying a stroke or previewing a teammate's cut.
export function fragmentAt(tag,slot,point){
  if(!tag.rigs)return tag.parts[slot];
  const parts=[...tag.rigs].flatMap(r=>r.group).filter(p=>p.slot===slot);
  parts.sort((a,b)=>a.bounds.distanceToPoint(point)-b.bounds.distanceToPoint(point));
  if(parts.length<2||parts[1].bounds.distanceToPoint(point)>.0001)return parts[0];
  const face=new T.Triangle(),q=V();
  let best=parts[0],distance=Infinity;
  for(const p of parts){
    if(p.bounds.distanceToPoint(point)>.0001)break;
    for(const mesh of p.root.children){
      const g=mesh.geometry,ix=g.index.array,a=g.attributes.position;
      if(g.boundingBox?.distanceToPoint(point)>.0001)continue;
      for(let k=0;k<ix.length;k+=3){
        face.a.fromBufferAttribute(a,ix[k]);
        face.b.fromBufferAttribute(a,ix[k+1]);
        face.c.fromBufferAttribute(a,ix[k+2]);
        const d=face.closestPointToPoint(point,q).distanceToSquared(point);
        if(d<distance){distance=d;best=p}
        if(d<1e-16)return p;
      }
    }
  }
  return best;
}
