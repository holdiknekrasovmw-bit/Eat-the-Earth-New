import * as T from 'three/webgpu';
import {expandMesh} from './replay-mesh.js';
import {V} from './lib.js';
import {sunlight} from './day.js';
import {encoded,pack,unpack,shape,vector,bounded} from './transfer.js';
import {carve} from './carve.js';
import {stock} from './stock.js';
import {flavor} from './portions.js';
import {hollow,layerMesh} from './scoop.js';
import {indexPurchase} from './sponge.js';
import {cutBuffers} from './cut-buffers.js';
import {pastry} from './recipes.js';
import {requestStreet,finishStreet} from './street-cut.js';
import {preloadLayers,requestCut,results,trimPatch} from './terrain-cut.js';

// Keep the sampled outline out of saves and live recipes. The worker gets
// a private copy of the same knots, normally once per overlapping brush.
const sampled=tool=>tool.pattern?[...tool.params,undefined,tool.pattern]:tool.params;

function attach(tag,forms){
  if(!forms)return;
  for(let i=0;i<forms.length;i++){
    const f=forms[i],p=tag.parts[i];
    if(!f||p.form)continue;
    p.form={...f,edge:vector(f.edge),min:vector(f.min)};
    p.ids=f.ids;
  }
}
function receive(data,input,original=false){
  const t=input.tag;
  attach(t,data.bases);
  if(data.empty)return {bit:null,parts:[]};
  const tool=shape(data.tool),old=(original?t.parts[input.slot]:input).root.children;
  const topping=layerMesh(pastry(data.bit.key));
  function load(raw,isBite=false){
    const bounds=new T.Box3(vector(raw.lo),vector(raw.hi)),root=new T.Group();
    const base={tag:t,slot:input.slot,wheel:input.wheel,root,bounds,size:bounds.getSize(V()),center:bounds.getCenter(V())};
    const p=isBite?{...base,tool,step:raw.step,key:raw.key,cal:raw.cal,volume:raw.volume,amount:raw.amount}:
      {...input,...base,form:input.form,cuts:[...input.cuts,tool],ids:raw.ids,fixed:raw.fixed,rig:null,zones:raw.zones,gaps:raw.gaps,branchFit:raw.branchFit};
    for(const m of raw.meshes){
      const src=m.source>=0?old[m.source]:
        m.flavor&&m.flavor!==data.bit.key?layerMesh(pastry(m.flavor)):topping;
      const attrs=m.data?.remap?expandMesh(m.data,src.geometry):m.data;
      const g=attrs?bounded(unpack(attrs),m.bounds):src.geometry;
      const o=new T.Mesh(g,src.material);
      o.name=src.name;o.castShadow=src.castShadow;o.receiveShadow=src.receiveShadow;
      o.renderOrder=src.renderOrder;o.layers.enable(1);o.portion=p;
      root.add(o);
    }
    return p;
  }
  const bit=load(data.bit,true);
  indexPurchase(bit,data.grip);
  return {grip:data.grip,bit,parts:data.parts.map(p=>load(p)),loose:data.loose.map(p=>load(p,true)),tool};
}

export function baker(enabled,ground,hand,limited=false){
  let worker=null,id=0;
  const queue=new Map(),known=new Set(),plates=new Map();
  const warmTags=new WeakSet();
  function forget(tag){
    if(!known.delete(tag))return;
    worker?.postMessage({forget:tag.parts.filter(p=>!p.empty).map(p=>p.root.id)});
  }
  function failed(reason){
    worker?.terminate();worker=null;
    console.info('Using local cutting',String(reason).slice(0,175));
    for(const {reject} of queue.values())reject(reason);
    queue.clear();
  }
  function startWorker(){
    if(!enabled||typeof Worker==='undefined')return;
    try{
      const url=URL.createObjectURL(new Blob([__SCOOP_WORKER__],{type:'application/javascript'}));
      worker=new Worker(url);URL.revokeObjectURL(url);
      worker.onmessage=e=>{
        const {job,result,error}=e.data;
        const task=queue.get(job);queue.delete(job);
        // A bad individual mesh is recoverable. Only an actual worker
        // failure should put every future cut back on the render thread.
        if(error&&job==null)failed(error);
        else if(error)task?.reject(error);
        else task?.resolve(result);
      };
      worker.onerror=e=>{e.preventDefault();failed(e.message)};
      worker.onmessageerror=()=>failed('Unreadable cut response');
    }catch(e){failed(e)}
  }
  startWorker();
  function send(data){
    return new Promise((resolve,reject)=>{
      const job=++id;queue.set(job,{resolve,reject});
      try{worker.postMessage({job,data})}
      catch(error){queue.delete(job);reject(error)}
    });
  }
  const mirrored=new Set(),meshBuffers=cutBuffers();
  // The stroke of a committed cut never changes. A large scoop may
  // touch the same small holes dozens of times, so let the worker keep
  // the shape tables and only send a given stroke once per game.
  let prior=new WeakMap(),serial=0;
  function brushes(cuts){
    const additions=[];
    const ids=cuts.map(c=>{
      if(!prior.has(c)){
        const id=++serial;
        prior.set(c,id);additions.push([id,sampled(c)]);
      }
      return prior.get(c);
    });
    return {additions,ids};
  }
  function clearHistory(){
    worker?.postMessage({clearHistory:true});
    meshBuffers.clear();
    prior=new WeakMap();serial=0;
  }
  function retryLocal(reason,tag){
    if(!worker)return;
    if(tag){
      known.delete(tag);
      plates.clear();
    }else mirrored.clear();
    clearHistory();
    console.info('Using local cutting for one bite',String(reason).slice(0,175));
  }
  async function cut(source,request){
    if(request.original!=null)return send(request);
    let area=null;
    // The original stock needs every mesh. For subsequent cuts on the
    // same object, send only the neighborhood of the stroke. The worker
    // can ask for a complete shell before making a structural split.
    if(!request.bases&&source.form&&source.tag.kind!=='planet'){
      const center=vector(request.p),{biteScale,plunge=1}=request.stroke||{};
      const r=flavor(source,center,biteScale).r;
      area=new T.Box3().setFromCenterAndSize(center,V().setScalar(r*Math.max(7,4*plunge+1)));
    }
    const older=source.cuts.length?brushes(source.cuts):null;
    const batch=request.grip&&source.cuts.length>=2?meshBuffers.batch():null;
    const detail=encoded(source,area,older,batch?.encode);
    batch?.commit();
    const result=await send({...request,source:detail,dictionary:!!batch});
    if(!result.needsShell)return result;
    const bases=result.needsBase?source.tag.parts.map(a=>a.empty?null:encoded(a)):request.bases;
    return send({...request,bases,source:encoded(source)});
  }
  // During a reload the swallowed volume is already known. Return only
  // the lining that the next bite can see. If workers are unavailable the
  // caller rebuilds this particular cut with the same function locally.
  async function reline({tool,older,triangles,step,profile},early=false){
    if(!worker)return null;
    try{
      const {volume,cavity,bounds}=await send({paving:{
        tool:sampled(tool),older:brushes(older),triangles,step,early,
        profile:profile&&{...profile,tints:undefined}
      }});
      const g=cavity&&unpack(cavity);
      if(g&&bounds)g.boundingBox=new T.Box3(vector(bounds[0]),vector(bounds[1]));
      return {volume,cavity:g};
    }catch(e){retryLocal(e);return null}
  }
  const roadSheets=new Map();
  async function resurface(tool,triangles,surfaces,batched=false){
    if(!worker)return;
    const sheets=[];
    for(const {f,offsets} of surfaces){
      if((!batched&&!f.primary)||!offsets?.length)continue;
      const id=f.o.id,entry={id,offsets,edge:f.edge};
      if(!roadSheets.has(id)){
        roadSheets.set(id,f.o);
        entry.geometry=pack(f.world);
        entry.lo=f.box.min.toArray();entry.hi=f.box.max.toArray();
      }
      sheets.push(entry);
    }
    if(!sheets.length)return;
    try{
      const list=await send({coating:{sheets,triangles,params:sampled(tool)}});
      const hits=new Map();
      for(const {id,offsets,rest} of list){
        hits.set(roadSheets.get(id),{offsets,rest:rest&&unpack(rest)});
      }
      return hits;
    }catch{return undefined}
  }
  // Keep the originals until a complete reply arrives. A worker failure
  // can then repeat this patch locally without losing a triangle.
  async function trim(meshes,radius,tools,triangles){
    if(worker)try{
      const input=meshes.map(m=>{
        const b=m.geometry.boundingBox;
        return {...m,geometry:pack(m.geometry),bounds:b&&[b.min.toArray(),b.max.toArray()]};
      });
      const result=await send({trim:{meshes:input,radius,cuts:brushes(tools),triangles}});
      return result.map(g=>g&&unpack(g));
    }catch(e){retryLocal(e)}
    return trimPatch(meshes,radius,tools,triangles);
  }
  let warming=null;
  // Feed the read-only map over several idle periods while the player
  // is still small. A new game, a jump in preview scale or a busy main
  // thread can send the missing fields with the first cut instead.
  function warmMap(){
    if(!worker||warming===worker)return;
    const owner=warming=worker;
    // On phones keep only shared street layers warm. Sending every
    // house, orchard and town to a worker duplicates the entire map
    // before most of it is reachable. requestCut sends each missing
    // field once on first contact instead.
    const list=limited?ground.layers:[...ground.layers,...ground.objects,...ground.shells];
    const jobs=preloadLayers(list,mirrored,(fields,buffers)=>owner.postMessage({data:{preload:{fields}}},buffers));
    const schedule=fn=>globalThis.requestIdleCallback?requestIdleCallback(fn,{timeout:230}):setTimeout(fn,61);
    const warm=()=>{
      if(worker===owner&&!jobs.next().done)schedule(warm);
    };
    schedule(warm);
  }
  function useTerrain(field){
    if(!worker)return;
    ground=field;
    // All cutters sample the same hills. Pass the built rim too, or
    // every worker will regenerate 82 rows of mountain heights on boot.
    const {land:{h,cross},rim,heights}=ground.geo;
    worker.postMessage({data:{preload:{terrain:{h,cross,ring:rim?.ring,heights}}}});
  }
  if(ground)useTerrain(ground);
  // Called only after cancelling a live bite. A replacement worker has
  // none of the old worker's stock, brush IDs or cached cut surfaces.
  function restart(){
    if(!worker)return;
    worker.onmessage=worker.onerror=worker.onmessageerror=null;
    failed('Cut timed out');
    known.clear();plates.clear();mirrored.clear();roadSheets.clear();
    clearHistory();
    startWorker();
    if(ground)useTerrain(ground);
  }
  function local(source,p,n,u,seed,stroke,savedVolume){
    for(const part of source.tag.parts){
      if(part.empty)continue;
      if(!part.form?.depth){
        part.form=stock(part);
        part.ids=part.form.ids;
      }
    }
    source.form=source.tag.parts[source.slot].form;
    return hollow(source,p,n,u,seed,pastry(stroke?.flavor||flavor(source,p).key),stroke,savedVolume);
  }
  // Keep the presentation of a nearby player's cut off the render
  // thread. Do not attach a reply to a world that was reset, reconciled
  // or unloaded while the worker was running.
  async function preview(source,{p,n,u,stroke},seed,current,savedVolume,memo){
    if(!worker){
      if(current())return local(source,vector(p),vector(n),vector(u),seed,stroke,savedVolume);
      return null;
    }
    const {tag}=source;
    let data;
    try{
      if(memo?.i&&warmTags.has(tag))data=await send({memo,check:true});
      if(!data||data.needsSource){
        const first=!known.has(tag);
        const bases=first?tag.parts.map(a=>a.empty?null:encoded(a)):null;
        const original=first&&source===tag.parts[source.slot]?source.slot:null;
        known.add(tag);
        data=await cut(source,{bases,original,p,n,u,seed,stroke,savedVolume,memo});
      }
      // A hit skipped stock generation. If a later page misses, rebuild
      // from the uncut object, never from a fragment of the current shell.
      if(data.cached){warmTags.add(tag);forget(tag)}
      else warmTags.delete(tag);
    }
    catch(e){
      retryLocal(e,tag);
      return current()?local(source,vector(p),vector(n),vector(u),seed,stroke,savedVolume):null;
    }
    // Later cuts may already reference this worker cache. Keep the base
    // forms even if the remote stroke was withdrawn while it was in flight.
    if(!current()){attach(tag,data.bases);return null}
    const result=receive(data,source);
    if(data.cached)result.cached=true;
    return result;
  }
  // Only final painted shells cross back to the scene. The small
  // intermediate records are consumed in exactly the original order.
  async function sequence(tag,memo){
    const bases=tag.parts.map(a=>a.empty?null:encoded(a));
    const data=await send({checkpoint:{...memo,bases}});
    if(!data?.history?.length)return;
    const {history,reused,joined=0}=data;
    // A compact row is only valid for a consecutive run of fixed house
    // edits. Decode and validate the complete reply before yielding any
    // skip records. An invalid result takes the ordinary per-cut path.
    if(!Number.isInteger(joined)||joined<0||joined>history.length||
       joined&&(!memo.join||tag.kind!=='house'||tag.parts.length!==1)||
       history.length>memo.steps.length||
       !history.every((r,i)=>r.bit?.volume===memo.steps[i].vol))return;
    const parts=tag.parts.slice(),items=[];
    for(let i=Math.max(0,joined-1);i<history.length;i++){
      const row=history[i];
      const source=parts[row.from];
      const result=receive(row,source,true);
      result.crumbs=row.crumbs;
      result.cached=i<reused;
      parts.push(...result.parts);
      const item={source,result,checkpoint:true};
      items.push(item);
      if(i===joined-1&&joined>1){
        const p=result.parts[0];
        if(row.from!==0||result.parts.length!==1||!p?.fixed||p.zones?.length||
           !p.root.children.length&&history[joined]?.from!==1)return;
        p.cuts=history.slice(0,i).map(r=>shape(r.tool)).concat(result.tool);
        // Install the real editable shell at the first stroke. The
        // simulation never sees a hole where that wall should stand.
        item.joined=joined;
        item.result.crumbs=true;
        result.cached=!!reused;
        for(let j=1;j<joined;j++)items.push({skip:true,result:{cached:j<reused}});
      }
    }
    // Decoding a truncated cache must not replace valid collision
    // samples with stale ones before the per-cut fallback runs.
    attach(tag,data.bases);
    for(const part of parts)if(part&&!part.form)part.form=tag.parts[part.slot].form;
    return items;
  }
  const worldFrame=new T.Matrix4();
  function prediction(b,matrix){
    const grip=hand.predict?.(b,matrix);
    if(grip?.plate){
      if(plates.get(grip.id)===grip.plate)delete grip.plate;
      else plates.set(grip.id,grip.plate);
    }
    return grip;
  }
  function prepare(b,seed){
    if(b.body>5)warmMap();
    if(b.cell){
      b.pending=false;b.paving=null;
      if(!worker)return;
      const plan=b.paving=ground.plan(b.cell,seed,b.up,b.stroke,true);
      const {tool,older,triangles,step,profile}=plan;
      const batch=plan.waiting&&plan.rigs?.size?meshBuffers.batch():null;
      const work=plan.waiting&&requestCut(plan,mirrored,batch?.encode);
      if(work?.rigs)batch?.commit();
      const street=requestStreet(plan,mirrored);
      if(street){
        plan.epoch=ground.revision;
        street.key=b.cell.key;
        street.grip=prediction(b,worldFrame);
      }
      b.pending=!!(work||street);
      send({dictionary:!!work?.rigs,paving:{tool:sampled(tool),older:brushes(older),triangles,step,profile,work,street}}).then(data=>{
        if(b.abandoned||b.aim||b.paving!==plan||data.fallback)return;
        const prepared={volume:data.volume,...results(plan,data)};
        if(data.street)Object.assign(prepared,finishStreet(plan,data.street));
        if(data.peel)prepared.peel=unpack(data.peel);
        if(data.cavity)prepared.cavity=unpack(data.cavity);
        plan.prepared=prepared;
      }).catch(e=>retryLocal(e)).finally(()=>{if(b.paving===plan)b.pending=false});
      return;
    }
    const source=b.bit;
    carve(source.tag,!!worker&&!source.tag.live);
    const matrix=source.rig?.root.matrixWorld||source.tag.frame;
    const inverse=matrix.clone().invert(),p=b.point.clone().applyMatrix4(inverse);
    const n=b.normal.clone().transformDirection(inverse),u=b.up.clone().transformDirection(inverse);
    b.contact=p;b.localNormal=n;
    b.radius=flavor(source,p,b.biteScale).r*matrix.getMaxScaleOnAxis()/(b.body||1);
    const stroke={...b.stroke,light:sunlight.clone().transformDirection(inverse).toArray()};
    const filling=source.tag.recipeAt?.(p);
    if(filling)stroke.flavor=filling;
    if(matrix.determinant()<0){stroke.cant*=-1;stroke.twist*=-1}
    b.recipe={p:p.toArray(),n:n.toArray(),u:u.toArray(),stroke,slot:source.slot,tag:source.tag.order};
    b.fallback=()=>local(source,p,n,u,seed,stroke);
    if(!worker||source.tag.live)return;
    b.pending=true;b.result=null;
    const ticket=b.job=(b.job||0)+1;
    const first=!known.has(source.tag);
    const bases=first?source.tag.parts.map(a=>a.empty?null:encoded(a)):null;
    const original=first&&source===source.tag.parts[source.slot]?source.slot:null;
    const grip=prediction(b,matrix);
    const data={grip,original,bases,p:p.toArray(),n:n.toArray(),u:u.toArray(),seed,stroke};
    known.add(source.tag);
    cut(source,data).then(result=>{
      if(!b.abandoned&&ticket===b.job)b.result=receive(result,source);
      else attach(source.tag,result.bases);
    }).catch(e=>retryLocal(e,source.tag)).finally(()=>{if(ticket===b.job)b.pending=false});
  }
  function prime(car){
    if(!worker)return;
    const bases=car.parts.map(p=>p.empty?null:encoded(p));
    known.add(car);
    send({bases,original:0,probe:true,p:[-.52,.78,1.803],n:[-.465,.33,.821],u:[0,1,0],seed:3023})
      .then(data=>attach(car,data.bases)).catch(e=>retryLocal(e,car));
  }
  return {prime,prepare,local,preview,reline,sequence,forget,useTerrain,resurface,trim,clearHistory,restart,get enabled(){return !!worker},get pending(){return queue.size},
    flushReplays:()=>worker&&send({flushReplays:true}),
    dispose(){worker?.terminate();worker=null;for(const task of queue.values())task.reject(new Error('Cutter disposed'));queue.clear();known.clear()}};
}
