import {compactMesh} from './replay-mesh.js';
import {bare,checkpoint} from './prop-checkpoint.js';
import {replayPages,finishReplayWrites,restoreCheckpoint} from './replay-cache.js';
import {cutStreet} from './street-cut.js';
import {Box3} from 'three/webgpu';
import {geography} from './earth-space.js';
import {populateLayers,runCut,trimPatch} from './terrain-cut.js';
import {readPlate} from './cradle.js';
import {prefit} from './sponge.js';
import {surfaceAt,groundLining,paveAhead,stamp} from './crust.js';
import {vector,pack,unpack,decoded,shape,extents} from './transfer.js';
import {stock} from './stock.js';
import {hollow} from './scoop.js';
import {cutReader} from './cut-buffers.js';
import {prepareLift} from './lift-mesh.js';

const forms=new Map(),plates=new Map();
const brushes=new Map(),pavement=new Map();
let geo;
const pageFor=replayPages(),surfaces=cutReader();
function priorCuts(older){
  for(const [id,params] of older.additions)brushes.set(id,shape(params));
  return older.ids.map(id=>brushes.get(id));
}
function register(data){
  const part=decoded(data,data.older?priorCuts(data.older):undefined);
  let form=forms.get(part.id);
  if(!form&&part.partial)return null;
  if(!form){form=stock(part);forms.set(part.id,form)}
  return {...part,form,ids:part.ids||form.ids};
}
function generate({bases,source,p,n,u,seed,stroke,original,probe,grip,savedVolume,memo}){
  const compact=!!memo&&savedVolume!=null;
  if(grip?.plate)plates.set(grip.id,readPlate(grip.plate));
  const made=bases?.map(o=>o?register(o):null);
  const shapeData=made?.map(o=>o?bare(o.form):null);
  if(probe&&!made)return {};
  const input=original!=null?made[original]:register(source);
  if(!input)return {needsShell:true,needsBase:true};
  const result=hollow(input,vector(p),vector(n),vector(u),seed,{source:-1,filling:true},stroke,savedVolume,compact);
  if(result.needsShell)return {needsShell:true};
  if(probe)return {bases:shapeData};
  if(!result.bit)return {bases:shapeData,empty:true};
  const {bit,parts,tool,loose}=result;
  const revert=grip&&savedVolume==null&&prepareLift(bit);
  let fit=grip?prefit(bit,grip,plates.get(grip.id)):null;
  // A glancing hit may rely on a single crumb. If the lower-detail
  // version misses, restore the originals before testing it again.
  if(!fit&&revert){revert();fit=prefit(bit,grip,plates.get(grip.id))}
  const encode=q=>({
    meshes:q.root.children.map(m=>({source:m.material.source,
      bounds:q!==bit&&m.geometry.source===undefined?extents(m.geometry):null,
      data:m.geometry.source===undefined?
        (compact&&m.material.source>=0?compactMesh(m.geometry):null)??pack(m.geometry):null})),
    lo:q.bounds.min.toArray(),hi:q.bounds.max.toArray(),
    fixed:q.fixed,ids:q.ids,zones:q.zones,gaps:q.gaps
  });
  return {bases:shapeData,parts:parts.map(encode),loose:loose.map(encode),tool:tool.params,grip:fit,
    bit:{...encode(bit),cal:bit.cal,volume:bit.volume,key:bit.key,amount:bit.amount,step:bit.step}};
}
function transferGrip(grip,transfer){
  const tray=grip?.tray;
  if(tray)for(const v of [...tray.seating,...tray.drape])transfer.push(v.buffer);
  for(const part of grip?.data||[])for(const a of Object.values(part))transfer.push(a.buffer);
}
self.onmessage=async e=>{
  if(e.data.clearHistory){brushes.clear();surfaces.clear();return}
  const {job,data,forget}=e.data;
  if(forget){for(const key of forget)forms.delete(key);return}
  try{
    surfaces.read(data);
    if(data.checkpoint){
      const result=await restoreCheckpoint(data.checkpoint,checkpoint);
      const buffers=new Set(),seen=new Set();
      function collect(obj){
        if(!obj||typeof obj!=='object'||seen.has(obj))return;
        seen.add(obj);
        if(ArrayBuffer.isView(obj))buffers.add(obj.buffer);
        else for(const value of Object.values(obj))collect(value);
      }
      collect(result);
      self.postMessage({job,result},[...buffers]);
      return;
    }
    if(data.flushReplays){
      await finishReplayWrites();
      self.postMessage({job,result:true});
      return;
    }
    if(data.preload){
      if(data.preload.terrain)geo??=geography(data.preload.terrain);
      if(data.preload.fields)populateLayers(data.preload.fields);
      return;
    }
    if(data.coating){
      const {sheets,params,triangles}=data.coating,tool=shape(params);
      const inset={...tool,restOnly:true,distance:(x,y,z)=>tool.distance(x,y,z)+.017*tool.r};
      const brush=stamp(inset,surfaceAt(triangles));
      const result=[],buffers=[];
      for(const {id,geometry,lo,hi,offsets,edge} of sheets){
        if(geometry){
          const world=unpack(geometry);
          pavement.set(id,{world,hidden:new Uint8Array(world.index.count/3),box:new Box3(vector(lo),vector(hi))});
        }
        const hit=paveAhead(pavement.get(id),offsets,edge?inset:brush);
        if(!hit)continue;
        const rest=hit.rest&&pack(hit.rest);
        result.push({id,offsets:hit.offsets,rest});
        buffers.push(hit.offsets.buffer);
        if(rest)for(const a of Object.values(rest))buffers.push(a.buffer);
      }
      self.postMessage({job,result},buffers);
      return;
    }
    if(data.trim){
      const {meshes,radius,cuts,triangles}=data.trim;
      for(const m of meshes){
        m.geometry=unpack(m.geometry);
        if(m.bounds)m.geometry.boundingBox=new Box3(vector(m.bounds[0]),vector(m.bounds[1]));
      }
      const result=trimPatch(meshes,radius,priorCuts(cuts),triangles).map(g=>g&&pack(g));
      const buffers=[];
      for(const g of result)if(g)for(const a of Object.values(g))buffers.push(a.buffer);
      self.postMessage({job,result},buffers);
      return;
    }
    if(data.paving){
      const {tool,older,triangles,step,profile,terrain,work,street}=data.paving;
      if(!data.paving.early)geo??=geography(terrain);
      const prior=priorCuts(older);
      const brush=shape(tool);
      const batch=work?runCut(work,brush,prior,geo,step):null;
      if(work&&!batch){self.postMessage({job,result:{fallback:true}});return}
      // Early street jobs only know the pavement. If even one point
      // requires the wider terrain, discard the prediction in full.
      let outside=false;
      const field=geo||{depth(){outside=true;return 0}};
      const pair=batch?.pair||groundLining(brush,prior,surfaceAt(triangles),step,field,profile);
      if(outside){self.postMessage({job,result:{fallback:true}});return}
      const result={volume:pair.volume},buffers=[];
      if(street){
        const grip=street.grip;
        if(grip?.plate)plates.set(grip.id,readPlate(grip.plate));
        result.street=cutStreet(street,brush,triangles,step,pair.peel,plates.get(grip?.id),buffers);
        transferGrip(result.street.grip,buffers);
      }
      // Ground.take measures every restored patch immediately. Do the
      // full cavity scan here while the packed coordinates are still hot.
      if(pair.cavity&&tool[7].restoring!=null){
        const g=pair.cavity;
        if(!g.boundingBox)g.computeBoundingBox();
        result.bounds=[g.boundingBox.min.toArray(),g.boundingBox.max.toArray()];
      }
      if(batch){
        const {edits,old,projected,rigs}=batch;
        Object.assign(result,{edits,old,projected,rigs});
        for(const row of rigs||[])if(row.data)for(const a of Object.values(row.data))buffers.push(a.buffer);
        for(const edit of edits){
          if(edit.ranges)buffers.push(edit.ranges.buffer);
          if(edit.offsets)buffers.push(edit.offsets.buffer);
          if(edit.rest)for(const a of Object.values(edit.rest))buffers.push(a.buffer);
        }
        for(const [,g] of old)if(g)for(const a of Object.values(g))buffers.push(a.buffer);
      }
      for(const key of ['cavity','peel'])if(pair[key]){
        const g=pair[key];
        result[key]=pack(g);
        for(const a of Object.values(result[key]))buffers.push(a.buffer);
      }
      self.postMessage({job,result},surfaces.transfers(buffers));
      return;
    }
    // Independent tags may share this lane. A warm continuation only
    // sends its place in the chain, never the previous roof's triangles.
    const page=data.memo&&await pageFor(data.memo,data.bases);
    if(data.check&&!page?.cached){
      self.postMessage({job,result:{needsSource:true}});
      return;
    }
    const result=page?.cached||generate(data),transfer=[];
    if(page?.cached)result.cached=true;
    page?.finish(result);
    transferGrip(result.grip,transfer);
    for(const p of result.parts?[...result.parts,...result.loose,result.bit]:[]){
      for(const m of p.meshes)if(m.data)for(const a of Object.values(m.data))transfer.push(a.buffer);
    }
    self.postMessage({job,result},surfaces.transfers(transfer));
  }catch(error){self.postMessage({job,error:String(error.stack||error)})}
};
