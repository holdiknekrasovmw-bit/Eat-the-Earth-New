import {encoded} from './transfer.js';
import {paidPiece,fixedHouse} from './prop-checkpoint.js';
import {background,cancelBackground,compactCache} from './checkpoint-budget.js';

// A heavily worked wall can have megabytes of paint. Copy to transferable
// buffers in small idle slices. The renderer and Undo keep the originals.
function snapshotTransfer(data,compact){
  const seen=new Map(),copies=[],buffers=[];
  let bytes=0;
  function duplicate(v){
    if(!v||typeof v!=='object')return v;
    if(seen.has(v))return seen.get(v);
    if(ArrayBuffer.isView(v)){
      bytes+=v.byteLength;
      if(compact&&bytes>20*1048576)throw Error('Object exceeds idle copy budget');
      const out=new v.constructor(v.length);
      seen.set(v,out);buffers.push(out.buffer);
      copies.push([new Uint8Array(v.buffer,v.byteOffset,v.byteLength),new Uint8Array(out.buffer)]);
      return out;
    }
    const out=Array.isArray(v)?[]:{};
    seen.set(v,out);
    for(const key of Object.keys(v))out[key]=duplicate(v[key]);
    return out;
  }
  const packet=duplicate(data);
  let at=0,offset=0;
  return {packet,buffers,advance(deadline){
    let quota=compact?384*1024:2*1024*1024;
    while(at<copies.length&&quota>0&&deadline.timeRemaining()>1){
      const [src,dst]=copies[at],n=Math.min(quota,src.length-offset);
      dst.set(src.subarray(offset,offset+n),offset);
      offset+=n;quota-=n;
      if(offset===src.length){offset=0;at++}
    }
    return at===copies.length;
  }};
}

// Only committed single-player strokes are eligible. The authoritative
// save and its independent live Undo log never depend on this cache.
export function idleCheckpoints(visit,tags,available,limited){
  if(typeof __CHECKPOINT_WORKER__==='undefined'||typeof __CUTTER_REVISION__==='undefined'||
     typeof Worker==='undefined'||!('indexedDB' in globalThis))return;
  const compact=compactCache(limited);
  const dirty=new Set(),paid=new WeakMap(),objects=new Map();
  let timer,idle,worker,running=false,indexed=0,tail,pending;
  // Incremental index for ordinary play. Undo can replace the entire
  // tail at the same length, so check identity as well as the count.
  function lookup(id){
    const list=visit.events;
    if(indexed&&list[indexed-1]!==tail){objects.clear();indexed=0}
    for(;indexed<list.length;indexed++){
      const event=list[indexed],tag=event.recipe?.tag;
      if(tag==null||event.cell)continue;
      if(!objects.has(tag))objects.set(tag,{events:[],first:indexed});
      const group=objects.get(tag);
      group.events.push(event);group.last=indexed;
    }
    tail=list[indexed-1];
    return objects.get(id);
  }
  function close(){
    clearTimeout(timer);timer=null;
    if(idle!=null)cancelBackground(idle);
    idle=null;pending=null;
    worker?.terminate();worker=null;running=false;
  }
  // New bites do not reset an already scheduled timer. Otherwise holding
  // Eat, or alternating between props, can starve this worker indefinitely.
  function later(delay=compact?1500:950){
    if(running||idle!=null||timer!=null)return;
    timer=setTimeout(()=>{timer=null;idle=background(run,compact)},delay);
  }
  function run(deadline){
    idle=null;
    if((!dirty.size&&!pending)||visit.ratio>=1){close();return}
    if(!available()||deadline.timeRemaining()<(compact?1:2)){later(370);return}
    try{
      let data,transfer;
      if(!pending){
        const id=dirty.values().next().value;
        dirty.delete(id);
        const t=tags[id];
        if(!t?.carved||t.largeCut||t.live||t.cord||t.kind==='planet'){later(120);return}
        const group=lookup(id);
        if(!group||!compact&&group.events.length<2){later(120);return}
        const steps=group.events.map(({recipe,seed,vol})=>({recipe,seed,vol}));
        if(steps.some(s=>!s.recipe.stroke||!Number.isFinite(s.vol)||s.vol<=0)){
          later(120);return;
        }
        const bases=t.parts.map(part=>{
          if(part.empty)return null;
          // Match the uncarved launch bases, before support sampling.
          const raw=encoded(part);raw.ids=undefined;return raw;
        });
        const join=t.kind==='house'&&group.last-group.first+1===steps.length;
        const snapshot=join&&fixedHouse(t,steps,paid.get(group.events.at(-1)));
        data={version:__CUTTER_REVISION__,slot:0,bases,steps,join,compact,idle:true};
        if(snapshot)data.snapshot=snapshot;
        // Structured clone of the untouched car alone can stall a slow
        // frame. Copy those bases in slices as well as a live house.
        if(snapshot||compact)pending=snapshotTransfer(data,compact);
      }
      if(pending){
        if(!pending.advance(deadline)){idle=background(run,compact);return}
        data=pending.packet;transfer=pending.buffers;pending=null;
      }
      if(!worker){
        const url=URL.createObjectURL(__CHECKPOINT_WORKER__);
        try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
        worker.onerror=()=>close();
        worker.onmessage=()=>{
          running=false;
          if(dirty.size)later(120);else close();
        };
      }
      running=true;
      worker.postMessage(data,transfer);
    }catch{close();if(dirty.size)later()}
  }
  return {
    changed(event,bit){
      if(!event?.recipe)return;
      const id=event.recipe.tag;
      if(bit?.bounds&&tags[id]?.kind==='house')paid.set(event,paidPiece(bit));
      dirty.delete(id);dirty.add(id);
      later();
    },
    clear(){dirty.clear();objects.clear();indexed=0;tail=null;close()}
  };
}
