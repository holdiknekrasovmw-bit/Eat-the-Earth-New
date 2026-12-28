// Geometry messages use ordinary typed arrays. Positions stay relative
// to the object so a falling target keeps moving while a scoop is computed.
import * as T from 'three/webgpu';
import {V} from './lib.js';
import {leafMask} from './leaf-cut.js';
import {spoon} from './tear.js';

export const vector=v=>V().fromArray(v);
export function shape([p,n,up,...input]){return spoon(vector(p),vector(n),vector(up),...input)}
// A committed lining may occupy just one slice of a street batch.
// Structured clone otherwise sends the backing store of every neighbour
// to the cutter, even if only one rim is touched.
function localArray(a){
  return a.byteLength===a.buffer.byteLength?a:a.slice();
}
export function pack(g){
  const a=g.attributes;
  return {index:g.index.array,position:localArray(a.position.array),normal:localArray(a.normal.array),
    color:localArray(a.color.array),uv:localArray(a.uv.array),...(a.twig?{twig:a.twig.array}:{}),...(a.glaze?{glaze:a.glaze.array}:{})};
}
export function unpack(raw){
  const g=new T.BufferGeometry();
  g.setIndex(new T.BufferAttribute(raw.index,1));
  for(const k of ['position','normal','color','uv']){
    g.setAttribute(k,new T.BufferAttribute(raw[k],k==='uv'?2:3));
  }
  if(raw.twig)g.setAttribute('twig',new T.BufferAttribute(raw.twig,1));
  if(raw.glaze)g.setAttribute('glaze',new T.BufferAttribute(raw.glaze,4));
  return g;
}
// The cutter already measures both bounds on every retained shell. Send
// those ten numbers with a changed mesh instead of rescanning it at draw.
export function extents(g){
  const {boundingBox:b,boundingSphere:s}=g;
  return b&&s?[...b.min.toArray(),...b.max.toArray(),...s.center.toArray(),s.radius]:null;
}
export function bounded(g,values){
  if(values){
    g.boundingBox=new T.Box3(V().fromArray(values),V().fromArray(values,3));
    g.boundingSphere=new T.Sphere(V().fromArray(values,6),values[9]);
  }
  return g;
}
export function encoded(p,area=null,older=null,encode=pack){
  const {tag:t,slot,wheel,key,fixed,zones,gaps}=p;
  const tag={kind:t.kind,radius:t.radius,type:t.type,style:t.style,h:t.h,name:t.name,units:t.units,volumeScale:t.volumeScale,timber:t.timber,arbor:t.arbor,cord:t.cord};
  let partial=false;
  const meshes=p.root.children.map(({geometry:g,material,name})=>{
    const bounds=extents(g);
    // Keep the slot, material and bounds even for far-away trim. If
    // this stroke severs the object the worker requests all triangles.
    if(area&&bounds&&!area.intersectsBox(g.boundingBox)){
      partial=true;
      return {bounds};
    }
    return {...encode(g),bounds,sprig:leafMask(material),filling:!!material.filling,...(t.arbor?{name}:{})};
  });
  return {tag,slot,wheel,key,fixed,zones,gaps,meshes,id:t.parts[slot].root.id,ids:p.ids,partial,
    older,cuts:older?null:p.cuts.map(c=>c.params),lo:p.bounds.min.toArray(),hi:p.bounds.max.toArray()};
}
export function decoded(raw,cuts=raw.cuts.map(shape)){
  const root=new T.Group(),bounds=new T.Box3(vector(raw.lo),vector(raw.hi));
  for(let i=0;i<raw.meshes.length;i++){
    const m=raw.meshes[i],g=bounded(m.index?unpack(m):new T.BufferGeometry(),m.bounds);
    const o=new T.Mesh(g,{source:i,sprig:m.sprig,filling:m.filling});
    if(m.name)o.name=m.name;
    o.geometry.source=i;root.add(o);
  }
  return {...raw,root,bounds,size:bounds.getSize(V()),center:bounds.getCenter(V()),cuts};
}
