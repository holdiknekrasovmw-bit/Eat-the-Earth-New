// One small ground job owns the paving, the older rims it crosses, and
// the grip. No live mesh is masked until the tool actually breaks through.
import * as T from 'three/webgpu';
import {mirror,mirroredLayer,populateLayers,enclosed} from './terrain-cut.js';
import {lifts,portion,stamp,streetSkin,surfaceAt} from './crust.js';
import {pack,unpack,extents,bounded} from './transfer.js';
import {split} from './scoop.js';
import {prefit} from './sponge.js';

export function requestStreet(plan,seen){
  const {tool,previous,surfaces,triangles,outer,props}=plan;
  if(plan.waiting||tool.r>.94||props.length||outer.length||(!surfaces.length&&!previous.length))return;
  const surface=surfaceAt(triangles);
  const fresh=surfaces.map(({f,offsets})=>({order:f.order,offsets,carry:lifts(f,surface,tool)}));
  const old=[];
  for(const c of previous){
    if(c.tool.r<.025*tool.r&&enclosed(tool,c.bounds))continue;
    for(const m of c.patch.children){
      const g=m.geometry;
      const flat=!!(m.sheet&&!m.edge&&!m.earthLayer);
      if(!flat&&g.boundingBox&&!g.boundingBox.intersectsBox(tool.box))continue;
      old.push({id:m.id,flat,r:c.tool.r,sheet:!!m.sheet,carry:!m.sheet||lifts(m.sheet,surface,tool),raw:pack(g)});
    }
  }
  return {fresh,old,added:mirror(surfaces.map(s=>s.f),seen)};
}

// On the worker. Each list has the exact order of the layers on the
// fork. Its grip weights therefore line up even for a slice of a slice.
export function cutStreet(job,tool,triangles,step,peel,plate,buffers){
  populateLayers(job.added);
  const overlap=seam=>({...tool,seam,distance:(x,y,z)=>tool.distance(x,y,z)+seam});
  const inset=overlap(.017*tool.r),projected=stamp(inset,surfaceAt(triangles));
  const children=[];
  function encode(g){
    if(!g)return null;
    if(!g.boundingBox)g.computeBoundingBox();
    if(!g.boundingSphere)g.computeBoundingSphere();
    const raw=pack(g);
    for(const a of Object.values(raw))buffers.push(a.buffer);
    return {raw,bounds:extents(g)};
  }
  function record(hit,carry){
    if(!hit?.take&&!hit?.removed)return null;
    const take=carry&&hit.take;
    if(take)children.push({geometry:take});
    return {rest:encode(hit.rest),take:encode(take)};
  }
  const fresh=job.fresh.map(({order,offsets,carry})=>{
    const f=mirroredLayer(order);
    // gather() already excluded hidden triangles on the main thread.
    return record(portion({...f,record:{}},offsets,f.edge?inset:projected,[]),carry);
  });
  const old=job.old.map(({id,raw,flat,sheet,r,carry})=>{
    const brush=flat?projected:sheet?inset:overlap(.009*Math.min(r,tool.r));
    return [id,record(split(unpack(raw),brush),carry)];
  });
  if(peel)children.push({geometry:peel});
  const piece={root:{children},step,tool,key:job.key,tag:{kind:'ground'}};
  return {fresh,old,grip:job.grip&&prefit(piece,job.grip,plate)};
}

export function finishStreet(plan,output){
  const coating=new Map(),trims=new Map(),rims=[],tops=[];
  const read=g=>g?bounded(unpack(g.raw),g.bounds):null;
  for(let i=0;i<plan.surfaces.length;i++){
    const {f,offsets}=plan.surfaces[i],hit=output.fresh[i];
    if(!hit){coating.set(f.o,null);continue}
    const rest=read(hit.rest),take=read(hit.take),mat=streetSkin(f);
    if(rest){
      const m=new T.Mesh(rest,mat);
      m.castShadow=f.o.castShadow;m.receiveShadow=f.o.receiveShadow;
      rims.push(m);
    }
    if(take)tops.push(new T.Mesh(take,f.topping||f.mat));
    coating.set(f.o,{offsets,rest,take});
  }
  const byId=new Map(output.old);
  for(const c of plan.previous)for(const m of c.patch.children){
    const hit=byId.get(m.id);
    if(!hit)continue;
    const rest=read(hit.rest),take=read(hit.take);
    // A covered subgrade still loses its cut faces even though it
    // contributes no topping to the fork.
    trims.set(m,{rest,take,removed:true});
    if(take)tops.push(new T.Mesh(take,m.sheet?(m.sheet.topping||m.sheet.mat):m.material));
  }
  for(const m of tops)m.receiveShadow=m.castShadow=true;
  return {coating,trims,rims,tops,grip:output.grip};
}
