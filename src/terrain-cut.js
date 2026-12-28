// The worker holds read-only copies of the original terrain and buildings.
// A request brings the latest visibility and index masks. Worker output
// is a small list of ranges to hide and replacement triangles for the rim.
// Cancellation, moving the fork or undo can never leave a half-cut scene.
import * as T from 'three/webgpu';
import {worldGeometry,trimLayer,stamp,gather,surfaceAt,groundLining,scan} from './crust.js';
import {preparedSections} from './ray-sections.js';
import {profileOf,bodyLimits} from './topography.js';
import {pack,unpack,vector} from './transfer.js';
import {split} from './scoop.js';
import {clearOf} from './tear.js';
import {requestRigs,trimRigs,finishRigs} from './rig-cut.js';

function input(f){
  const {attributes:a,index}=f.original;
  const paint={};
  for(const k of ['position','normal','uv','color'])if(a[k])paint[k]=a[k].array;
  let indices=index.array;
  const saved=f.o.regions?.filter(r=>r.backup);
  if(saved?.length){
    indices=indices.slice();
    for(const r of saved)indices.set(r.backup,r.start);
  }
  return {order:f.order,indices,paint,transform:f.o.matrixWorld.toArray(),
    lo:f.box.min.toArray(),hi:f.box.max.toArray(),kind:f.kind,edge:f.edge,
    blades:f.blades,decoration:f.decoration,envelopes:f.envelopes,spans:f.spans,treeRanges:f.treeRanges};
}

export function mirror(fields,seen){
  const added=[];
  for(const f of fields){
    if(seen.has(f.order))continue;
    added.push(input(f));seen.add(f.order);
  }
  return added;
}

// A single forest mesh can exceed 60 MB. Copy its immutable buffers in
// small idle slices, then transfer ownership of the copies in one message.
// Keep the originals live for picking, undo and an intervening real cut.
export function* preloadLayers(list,seen,send){
  const budget=3*1024*1024;
  let batch=[],size=0;
  function flush(){
    send(batch,[]);
    for(const item of batch)seen.add(item.order);
    batch=[];size=0;
  }
  layers:for(const f of list){
    if(seen.has(f.order)||!f.original.index)continue;
    const item=input(f);
    const bytes=Object.values(item.paint).reduce((n,a)=>n+a.byteLength,item.indices.byteLength);
    if(bytes<=budget||f.o.regions){
      batch.push(item);size+=bytes;
      if(size>=budget){flush();yield}
      continue;
    }
    if(size){flush();yield}
    if(seen.has(f.order))continue;
    const buffers=[];
    let left=budget;
    for(const [target,key] of [[item,'indices'],...Object.keys(item.paint).map(k=>[item.paint,k])]){
      const src=target[key],copy=new src.constructor(src.length);
      for(let offset=0;offset<src.length;){
        if(left<src.BYTES_PER_ELEMENT){
          yield;
          if(seen.has(f.order))continue layers;
          left=budget;
        }
        const end=Math.min(src.length,offset+Math.floor(left/src.BYTES_PER_ELEMENT));
        copy.set(src.subarray(offset,end),offset);
        left-=(end-offset)*src.BYTES_PER_ELEMENT;offset=end;
      }
      target[key]=copy;buffers.push(copy.buffer);
    }
    send([item],buffers);seen.add(f.order);
    yield;
  }
  if(batch.length)flush();
}

// Earlier holes retain two surfaces. The icing has a fixed overlap
// with the new lining. Exposed cake uses the smaller of the two radii.
// For a large cut gather() leaves the road projection to heightAt().
// Include its full vertical range for projected paint and paving.
export function previousSide(tool,box,seam,projected){
  if(!tool.boxSide)return 0;
  if(!projected)return tool.boxSide(box,seam);
  const flat=box.clone();
  flat.min.y=-.5;flat.max.y=.5;
  return tool.boxSide(flat,seam);
}

// Once an open bite has landed, nothing in its patch can affect the
// clipping of a different patch. Preserve stroke order within each one.
// Paving uses the original projected surface, while the exposed filling
// uses the smaller radius of the two strokes, exactly as in ground.take.
export function trimPatch(meshes,radius,tools,triangles){
  const brushes=tools.map((tool,i)=>{
    const pad=seam=>({r:tool.r,box:tool.box,restOnly:true,distance:(x,y,z)=>tool.distance(x,y,z)+seam});
    const sheet=pad(.017*tool.r);
    return {sheet,cavity:pad(.009*Math.min(radius,tool.r)),
      projected:triangles[i]&&stamp(sheet,surfaceAt(triangles[i]))};
  });
  return meshes.map(({geometry,sheet,projected})=>{
    let g=geometry;
    for(const brush of brushes){
      const cutter=projected?brush.projected:sheet?brush.sheet:brush.cavity;
      g=split(g,cutter).rest;
      if(!g)break;
    }
    return g===geometry?undefined:g;
  });
}

// Country meshes can straddle the entire town with no faces on the street.
// A wide stroke with town props uses the brush box for both projection and
// trimming. The other projections can need a building's distant back wall.
const identity=new T.Matrix4();
function touchesStreet(f,box){
  const g=f.original;
  if(!f.o.matrixWorld.equals(identity)||!preparedSections(g))return true;
  let found=false;
  scan({world:g},box,()=>{found=true});
  return found;
}

export function requestCut(plan,seen,encode){
  const {street,props,roof,previous,tool}=plan;
  const outer=roof.length&&tool.r>.94&&tool.r<=16?
    plan.outer.filter(f=>seen.has(f.order)||touchesStreet(f,tool.box)):plan.outer;
  const fields=new Set([...street,...outer,...props,...roof]);
  const state=[],bodies=new Map();
  for(const f of fields){
    const frozen=[];
    if(f.kind==='prop')for(const r of f.o.regions)if(r.tag.rigs)frozen.push(r.start/3,r.end/3);
    state.push({order:f.order,visible:f.o.visible,hidden:f.hidden,frozen,freeHeights:f.freeHeights,goneTrees:f.goneTrees,
      limits:frozen.length?bodyLimits(f,tool,bodies):undefined});
  }
  const orders=list=>list.map(f=>f.order);
  const interiors=[];
  for(const c of previous){
    if(enclosed(tool,c.bounds))continue;
    for(const o of c.patch.children){
      const g=o.geometry;
      if(!g.boundingBox)g.computeBoundingBox();
      if(enclosed(tool,g.boundingBox)||clearOf(tool,g.boundingBox))continue;
      const projected=o.sheet&&!o.edge&&!o.earthLayer;
      if(!projected&&!g.boundingBox.intersectsBox(tool.box))continue;
      const seam=o.sheet?.017*tool.r:.009*Math.min(c.tool.r,tool.r);
      const side=previousSide(tool,g.boundingBox,seam,projected);
      if(side<0)interiors.push({id:o.id,whole:true,projected});
      else if(!side)interiors.push({id:o.id,geometry:pack(g),projected,seam});
    }
  }
  return {added:mirror(fields,seen),state,street:orders(street),outer:orders(outer),props:orders(props),roof:orders(roof),interiors,
    rigs:requestRigs(plan,encode)};
}

export function enclosed(tool,box){
  const mid=box.getCenter(new T.Vector3()),width=box.getSize(new T.Vector3()).length();
  if(width>tool.r*.81)return false;
  return tool.distance(mid.x,mid.y,mid.z)<-1.18*width-tool.r*.118;
}

const layers=new Map();
export const mirroredLayer=order=>layers.get(order);
export function populateLayers(added){
  for(const item of added){
    const {order,kind,paint,indices,transform,edge,blades,decoration,lo,hi,envelopes}=item;
    const source=new T.BufferGeometry();
    source.setIndex(new T.BufferAttribute(indices,1));
    for(const [k,data] of Object.entries(paint)){
      source.setAttribute(k,new T.BufferAttribute(data,k==='uv'?2:3));
    }
    const world=worldGeometry({geometry:source,matrixWorld:new T.Matrix4().fromArray(transform)});
    const o={geometry:world,regions:kind==='prop',visible:true};
    const box=new T.Box3(vector(lo),vector(hi));
    layers.set(order,{o,order,box,world,original:world,kind,edge,blades,decoration,envelopes,spans:item.spans,treeRanges:item.treeRanges});
  }
}
export function runCut(work,tool,older,geo,step){
  populateLayers(work.added);
  for(const {order,visible,hidden,frozen,freeHeights,limits,goneTrees} of work.state){
    const f=layers.get(order);
    f.limits=limits;
    f.goneTrees=goneTrees;
    f.o.visible=visible;f.hidden=hidden;f.freeHeights=freeHeights;
    if(frozen.length){
      f.hidden||=new Uint8Array(f.world.index.count/3);
      for(let i=0;i<frozen.length;i+=2)f.hidden.fill(1,frozen[i],frozen[i+1]);
    }
    f.record={order};
  }
  const get=id=>layers.get(id);
  const outer=work.outer.map(get),roof=work.roof.map(get);
  const {triangles,surfaces}=gather(work.street.map(get),tool);
  const surface=surfaceAt(triangles);
  const profile=profileOf(tool,outer,roof,older.length>0);
  const pair=groundLining(tool,older,surface,step,geo,profile);
  if(!pair.peel?.attributes.glaze)return null;
  const edits=[],old=[];
  const overlap=seam=>({...tool,closed:true,distance:(x,y,z)=>tool.distance(x,y,z)+seam});
  const inset=overlap(.017*tool.r);
  inset.seam=.017*tool.r;
  // A previous patch may be the only icing left under the tines.
  const projected=stamp(inset,surface);
  function slice(f,brush){
    const hit=trimLayer(f,brush,[]);
    if(!hit)return;
    if(hit.rest)f.record.rest=pack(hit.rest);
    edits.push(f.record);
  }
  for(const {f} of surfaces)slice(f,f.edge||tool.r>8?inset:projected);
  for(const f of outer)slice(f,inset);
  for(const order of work.props)slice(get(order),inset);
  for(const {geometry,id,seam,whole,projected:flat} of work.interiors){
    const brush=flat?projected:overlap(seam);
    if(whole){old.push([id,null]);continue}
    const {rest,take}=split(unpack(geometry),brush);
    if(take)old.push([id,rest?pack(rest):null]);
  }
  return {pair,edits,old,projected:surfaces.length>0,rigs:trimRigs(work.rigs,inset)};
}
export function results(plan,data){
  const {edits,old}=data;
  if(!edits)return;
  const finished=new Map();
  for(const e of edits){
    if(e.rest)e.rest=unpack(e.rest);
    finished.set(e.order,e);
  }
  plan.surfaces=data.projected?plan.street.map(f=>({f})):[];
  plan.triangles=new Float32Array();
  const patches=new Map(old.map(([id,raw])=>[id,raw?unpack(raw):null]));
  return {finished,patches,rigCuts:finishRigs(plan,data.rigs)};
}
