import {V} from './lib.js';
import {carve,fragmentAt} from './carve.js';
import {baker} from './baker.js';
import {scoopRadius} from './portions.js';

function eligible(t,{recipe,vol}){
  return t?.parts[recipe.slot]&&!t.live&&!t.cord&&!t.largeCut&&t.kind!=='planet'&&
    Number.isFinite(vol)&&vol>0&&!!recipe.stroke;
}

const version=typeof __CUTTER_REVISION__==='undefined'?null:__CUTTER_REVISION__;
function memo(events,i,slot){
  if(!version)return;
  if(i)return {i,slot};
  return {i,version,slot,steps:events.map(({recipe,seed,vol})=>({recipe,seed,vol}))};
}
async function finish(worker){
  try{if(version)await worker.flushReplays()}
  catch{}finally{worker.dispose()}
}

// A series of cuts on one detailed tree or roof can take longer than
// the rest of the street. Work in its untransformed mesh space. Each
// cut depends on the last remaining pieces, never on the ground or on
// how far the pieces have fallen. A vehicle can have several slots on
// different bodies. fragmentAt resolves each stroke in its saved slot.
async function nextCut(worker,chain,i){
  const {t,events,slot}=chain,{recipe,seed,vol}=events[i];
  if(!worker.enabled||t.largeCut)return;
  if(!chain.group){
    if(t.carved)return;
    carve(t,true);
    chain.group=t.parts.slice();
    if(chain.whole&&(events.length>=2||chain.compact)&&version){
      const request=memo(events,0,slot);
      if(chain.join)request.join=true;
      // Keep even a single cut on a detailed prop as a reusable shell.
      // A further cut can extend that shell instead of starting over.
      if(chain.compact)request.compact=true;
      try{chain.batch=await worker.sequence(t,request)}catch{}
    }
  }
  if(chain.batch?.[i]){
    const item=chain.batch[i];
    chain.batch[i]=null;
    if(item.skip)return item;
    chain.group=chain.group.filter(p=>p!==item.source).concat(item.result.parts);
    return item;
  }
  const source=fragmentAt({rigs:[{group:chain.group}]},recipe.slot,V().fromArray(recipe.p));
  if(!source||source.empty)return;
  const result=await worker.preview(source,recipe,seed,()=>!t.largeCut,vol,memo(events,i,slot));
  if(result?.bit?.volume!==vol)return;
  chain.group=chain.group.filter(p=>p!==source).concat(result.parts);
  return {source,result};
}
function series(t,events,jobs,worker,previous,slot){
  const chain={t,events,slot};
  for(const [i,event] of events.entries()){
    previous=previous.then(valid=>valid&&nextCut(worker,chain,i)).catch(()=>null);
    jobs.set(event,previous);
  }
  return previous.then(()=>{worker.forget(t);return true});
}

// A long restore can contain hundreds of independent objects interleaved
// with dozens of strokes on a single roof. Bind each series to one worker
// for its stock and cache, but issue just one cut at a time per worker.
// The nearest unstarted event wins. The simulation still commits the log
// in order, checking each source against the actually attached fragment.
function rollingProps(tags,events,cores,shared){
  const compact=!(cores>=6);
  const groups=new Map(),jobs=new Map(),lanes=[];
  for(const [position,event] of events.entries()){
    if(!event.recipe||event.cell)continue;
    const t=tags[event.recipe.tag];
    if(!t||t.carved)continue;
    if(!groups.has(t))groups.set(t,{t,events:[],positions:[],next:0,applied:0,whole:true});
    const chain=groups.get(t);
    chain.events.push(event);chain.positions.push(position);
  }
  const chains=[];
  for(const chain of groups.values()){
    if(!chain.events.every(event=>eligible(chain.t,event)))continue;
    // No ground cut, moving object or neighboring edit may observe an
    // intermediate assembly. The worker also checks each support split.
    chain.join=chain.t.kind==='house'&&chain.t.parts.length===1&&
      chain.positions.at(-1)-chain.positions[0]+1===chain.events.length;
    chain.compact=compact;
    chain.slot=chains.length; // independent of core count and completion order
    chains.push(chain);
    for(const event of chain.events)jobs.set(event,{chain});
  }
  const limit=Math.min(chains.length,6,compact?1:Math.floor(cores/2)-2,Math.ceil(jobs.size/10));
  while(lanes.length<limit){
    const worker=shared||baker(true);
    if(!worker.enabled)break;
    lanes.push({worker,stock:new Set()});
  }
  if(!lanes.length)return;
  let pending=0,unfinished=chains.length;
  const capacity=compact?2:lanes.length*5;
  function dispatch(lane,chain){
    const {t,events}=chain,i=chain.next++,job=jobs.get(events[i]);
    chain.lane=lane;job.dispatched=true;pending++;
    lane.stock.delete(t);
    lane.current=job.result=nextCut(lane.worker,chain,i).catch(()=>null).then(result=>{
      lane.current=null;
      // A finished object needs no more worker tickets. Let the other
      // cuts commit immediately, even if this lane is baking another car.
      if(chain.batch?.length===events.length){
        for(let j=chain.next;j<events.length;j++)jobs.get(events[j]).result=chain.batch[j];
        chain.batch=null;chain.next=events.length;
      }
      if(!result||chain.next===events.length){
        chain.done=true;chain.group=null;
        lane.worker.forget(t);
        // A very small device borrows the live terrain cutter. It stays
        // alive after Continue so the first scoop needs no worker boot.
        if(!--unfinished&&!shared)for(const other of lanes)finish(other.worker);
      }else{
        // Evict working stock for sparse revisits without discarding the
        // series memo. The next request can re-send the original base.
        lane.stock.add(t);
        if(lane.stock.size>(compact?1:3)){
          const oldest=lane.stock.values().next().value;
          lane.stock.delete(oldest);lane.worker.forget(oldest);
        }
      }
      pump();
      return result;
    });
  }
  function pump(){
    for(const lane of lanes){
      if(lane.current||lane.reserved||pending>=capacity||!lane.worker.enabled)continue;
      let best,position=Infinity;
      for(const chain of chains){
        if(chain.done||chain.lane&&chain.lane!==lane||chain.next-chain.applied>=4)continue;
        const next=chain.positions[chain.next];
        if(next<position){best=chain;position=next}
      }
      if(best)dispatch(lane,best);
    }
  }
  Promise.resolve().then(pump);
  return {
    async get(event){
      const job=jobs.get(event);
      if(!job)return;
      const {chain}=job;
      // Later, cheaper objects can fill the window before the critical
      // chain catches up. Reserve one extra request for the consumer.
      if(!job.result&&!chain.done){
        const lane=chain.lane||lanes.find(l=>!l.current)||lanes[0];
        if(lane.current){
          chain.lane=lane;lane.reserved=true;
          await lane.current;
          lane.reserved=false;
        }
        if(!job.result&&!chain.done)dispatch(lane,chain);
      }
      const result=await job.result;
      // Do not skip even a single edit if the base stopped being the
      // original one while its worker was busy. Replay that chain locally.
      if(result?.joined){
        if(chain.t.rigs||chain.t.largeCut||result.source!==chain.t.parts[0])chain.stale=true;
        else chain.joined=result.result.parts[0];
      }
      if(result?.skip&&!chain.joined?.rig)chain.stale=true;
      if(!chain.stale&&!chain.t.largeCut)return result;
    },
    applied(event){
      const job=jobs.get(event);
      if(!job)return;
      jobs.delete(event);job.chain.applied++;
      if(job.dispatched)pending--;
      pump();
    }
  };
}

// A leafy shell can be expensive even when the mesh has few triangles.
// Start the earliest repeated cuts first. Chain a few more objects on
// those same workers, bounding both retained results and CPU use.
function worthwhile(tags,list){
  if(list.length>=60)return true;
  const counts=new Map();
  for(const event of list){
    const t=tags[event.recipe.tag];
    if(!eligible(t,event))continue;
    const n=(counts.get(t)||0)+1;
    if(n>=(t.kind==='house'?2:4))return true;
    counts.set(t,n);
  }
  return false;
}
function stageHeavy(tags,list,cores,events,prep){
  if(worthwhile(tags,list)||cores<6&&events.length>=96){
    const pool=rollingProps(tags,events,cores,cores<6&&prep?.sequence?prep:null);
    if(pool)return pool;
  }
  const candidates=new Map(),jobs=new Map(),waiting=new Map();
  if(cores>=8)for(const event of list){
    const t=tags[event.recipe.tag];
    if(!t||t.carved)continue;
    if(!candidates.has(t))candidates.set(t,[]);
    const a=candidates.get(t);
    if(a.length<(t.kind==='bed'?12:t.kind==='car'?6:4))a.push(event);
  }
  // A long branch chain needs a fresh support analysis at every cut.
  // Launch it alongside the first car on large machines, even if it
  // appears far down the list. Keep the shared terrain pool free.
  const branch=cores>=16&&[...candidates].find(([t,a])=>t.arbor&&a.length>1);
  const lanes=[],limit=branch?4:cores>=14?3:cores>=12?2:1;
  if(branch)candidates.delete(branch[0]);
  let index=0;
  for(const [t,events] of branch?[branch,...candidates]:candidates){
    if(!events.every(e=>eligible(t,e)))continue;
    const count=t.regions.reduce((n,r)=>n+r.end-r.start,0);
    // A vehicle builds its frame and all four wheel fields for even a
    // single cut. Small flower beds can take many closely spaced cuts.
    const leafy=t.arbor||t.kind==='bush';
    if(t.kind!=='car'&&(events.length<2||!leafy&&!(cores>=12&&t.kind==='bed')&&count*events.length<60000&&events.length<6))continue;
    if(lanes.length<limit){
      const worker=baker(true);
      if(!worker.enabled)break;
      lanes.push({worker,ready:Promise.resolve(true),load:0});
    }
    const lane=lanes.reduce((a,b)=>a.load<=b.load?a:b);
    // An estimate in index counts balances the queues. Leaf masks and
    // branches need much more sampling per triangle than a car panel.
    lane.load+=(t.arbor?200000:leafy?120000:Math.min(200000,Math.max(10000,count)))*events.length;
    lane.ready=series(t,events,jobs,lane.worker,lane.ready,index);
    waiting.set(t,events.at(-1));
    if(++index===limit*3)break;
  }
  for(const {worker,ready} of lanes)ready.then(()=>finish(worker));
  return {jobs,waiting};
}

// Start assembling object interiors while the lighting, tools, collision
// grid and navigation data are initialized. If a later scoop could retire
// the town, wait for ground.history to determine which strokes survive.
export function startPropReplay(events,tags,cores){
  if(!(cores>=3)||events.length<2||events.some(e=>e.cell&&e.stroke?.biteScale*scoopRadius>350))return;
  const list=events.filter(e=>e.recipe&&!e.cell);
  if(!list.length||(cores<10||events.length<96)&&!worthwhile(tags,list))return;
  return stageHeavy(tags,list,cores,events);
}

// Stage up to two independent objects on the game cutter. Earlier
// strokes on the same shell always commit first. The simulation applies
// every impulse in the original order and verifies fragment identity.
export function previewProps(events,tags,prep,cores,early){
  const list=events.filter(e=>e.recipe&&!e.cell);
  if(!list.length||!early&&events.length<96&&!worthwhile(tags,list))return;
  const staged=early||stageHeavy(tags,list,cores,events,prep);
  if(staged.get)return staged;
  const {jobs,waiting}=staged;
  const pending=new Map(),busy=new Set();
  let cursor=0;
  function fill(){
    while(cursor<list.length&&pending.size<(cores>=12?4:2)&&prep.enabled){
      const event=list[cursor],{recipe,seed,vol}=event;
      const t=tags[recipe.tag];
      if(busy.has(t)||waiting.has(t)&&!jobs.has(event))break;
      cursor++;
      if(jobs.has(event)||!eligible(t,event))continue;
      carve(t,true);
      const source=fragmentAt(t,recipe.slot,V().fromArray(recipe.p));
      if(!source||source.empty)continue;
      busy.add(t);
      const current=()=>!t.largeCut&&source===fragmentAt(t,recipe.slot,V().fromArray(recipe.p));
      const job=prep.preview(source,recipe,seed,current,vol)
        .then(result=>result?.bit?.volume===vol?{source,result}:null,()=>null);
      pending.set(event,job);
    }
  }
  fill();
  return {
    async get(event){
      if(tags[event.recipe.tag]?.largeCut)return;
      return jobs.get(event)||pending.get(event);
    },
    applied(event){
      const t=tags[event.recipe.tag];
      if(waiting.get(t)===event)waiting.delete(t);
      jobs.delete(event);
      if(pending.delete(event))busy.delete(tags[event.recipe.tag]);
      fill();
    }
  };
}
