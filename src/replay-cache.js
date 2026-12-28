// Optional, disposable memoization for one ordered series on a dedicated
// restore worker. Saves, textures and live bites never depend on this DB.
// Split long runs into independently reusable pages. On a growing save
// only the partial tail needs recutting. No worker holds a whole house's
// edit history as decoded mesh buffers.
const pageLength=8,maxSlots=4096,maxBytes=24*1024*1024;
const budget=384*1024*1024,maxPages=2048;
let connection;
const writes=new Set();
export const finishReplayWrites=()=>Promise.all(writes);
function database(){
  return connection??=new Promise((resolve,reject)=>{
    const req=indexedDB.open('earth-cake.replay',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('series');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=req.onblocked=()=>reject(new Error('Replay cache unavailable'));
  });
}
// IDB serializes read/write transactions across all cutting workers.
// Update the byte ledger in the same transaction as the actual buffers
// so concurrent lanes never each claim the entire allowance.
function request(db,slot,value,bytes){
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('series',value?'readwrite':'readonly');
    const store=tx.objectStore('series');
    const req=value?store.put(value,slot):store.get(slot);
    if(value){
      const usage=store.get('usage');
      usage.onsuccess=()=>{
        const sizes=usage.result||{};
        delete sizes[slot];
        sizes[slot]=bytes;
        let total=0;
        const keys=Object.keys(sizes);
        for(const key of keys)total+=sizes[key];
        for(let i=0;total>budget||keys.length-i>maxPages;i++){
          const key=keys[i];
          total-=sizes[key];delete sizes[key];
          store.delete(key);
        }
        store.put(sizes,'usage');
      };
    }
    tx.oncomplete=()=>resolve(req.result);
    tx.onabort=()=>reject(tx.error);
  });
}

// Keep the original mesh bytes, material flags, slot order, strokes and
// cutter version in the key. Three's per-process object IDs are transient.
export async function replayKey(version,bases,steps){
  const views=[];
  const input=bases.map(part=>{
    if(!part)return null;
    const {id,...data}=part;
    return data;
  });
  const meta=JSON.stringify([version,input,steps],(_,v)=>{
    if(ArrayBuffer.isView(v)){
      views.push(new Uint8Array(v.buffer,v.byteOffset,v.byteLength));
      return [v.constructor.name,v.byteLength];
    }
    return v;
  });
  const bytes=await new Blob([meta,'\0',...views]).arrayBuffer();
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
}

async function read({slot,version,steps,page=0},bases){
  const [db,key]=await Promise.all([database(),replayKey(version,bases,steps)]);
  // Keys are strings so the ledger preserves insertion order across
  // different slot numbers. A revision change reuses the same space.
  const address='p'+slot+'.'+page;
  const saved=await request(db,address);
  if(saved?.key===key&&saved.results?.length===steps.length&&
     steps.every((s,i)=>saved.results[i]?.bit?.volume===s.vol)){
    return {key,hit:saved.results};
  }
  return {db,key,slot:address,steps,results:[],size:0};
}

async function bounded(job,limit=240){
  let timer;
  try{
    return await Promise.race([job,new Promise(resolve=>{timer=setTimeout(resolve,limit)})]);
  }catch{}finally{clearTimeout(timer)}
}

// On a miss, copy only complete results before transferring the live
// buffers. Never commit a prefix, a request for more mesh data or a
// stroke that didn't reproduce the saved volume.
export async function replayCache(info,bases){
  if(!info.version||!bases||!Number.isInteger(info.slot)||info.slot<0||info.slot>=maxSlots||
     !globalThis.crypto?.subtle||!('indexedDB' in globalThis))return;
  const state=await bounded(read(info,bases));
  if(!state||state.hit)return state;
  const {slot,key,steps,results,db}=state;
  let disabled=false;
  return {key,record(i,result){
    if(disabled||result.needsShell)return;
    try{
      if(results.length!==i||!result.bit||result.bit.volume!==steps[i].vol){disabled=true;return}
      const buffers=new Set();
      function collect(o){
        if(ArrayBuffer.isView(o))buffers.add(o.buffer);
        else if(o&&typeof o==='object')for(const v of Object.values(o))collect(v);
      }
      collect(result);
      state.size+=2048; // Allow for mesh records and scalar metadata.
      for(const b of buffers)state.size+=b.byteLength;
      if(state.size>maxBytes){disabled=true;results.length=0;return}
      if(i+1<steps.length)results.push(structuredClone(result));
      else{
        // IDB copies the last result synchronously before transfer. Wait
        // for commits only at worker shutdown, never on the play path.
        const write=bounded(request(db,slot,{key,results:[...results,result]},state.size));
        writes.add(write);
        write.finally(()=>writes.delete(write));
      }
    }catch{disabled=true}
  }};
}

// Include the digest of every earlier page. A roof edited on the first
// stroke cannot borrow a later patch even if that stroke is identical.
export function replayPages(){
  const active=new Map();
  return async function pageFor(memo,bases){
    const {slot,i}=memo;
    if(!Number.isInteger(slot)||slot<0||slot>=maxSlots)return;
    if(i===0)active.set(slot,{steps:memo.steps,version:memo.version,start:-1});
    const job=active.get(slot);
    if(!job||i>=job.steps.length)return;
    const start=i-i%pageLength;
    if(start!==job.start){
      const version=start?job.page?.key:job.version;
      job.start=start;
      job.page=version&&await replayCache({
        version,slot,page:start/pageLength,steps:job.steps.slice(start,start+pageLength)
      },start?[]:bases);
    }
    const index=i-start;
    return {
      cached:job.page?.hit?.[index],
      finish(result){
        if(result.needsShell)return;
        job.page?.record?.(index,result);
        // Do not retain a page when the last stroke precedes another
        // object by hundreds of events. Keep only the prefix digest.
        if(i+1===job.steps.length)active.delete(slot);
        else if(index===pageLength-1)job.page={key:job.page?.key};
      }
    };
  };
}

// Store the typed arrays in one compressed stream per object. Metadata
// stays structured, retaining signed zero, infinities and optional fields.
// Blob snapshots its inputs before the worker transfers the live buffers.
const types={Uint8Array,Uint8ClampedArray,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,Float32Array,Float64Array};
export async function deflateCheckpoint(data,compact=false){
  const views=[],encoded=new Map();
  let length=0;
  function encode(v){
    if(!v||typeof v!=='object')return v;
    if(ArrayBuffer.isView(v)){
      if(encoded.has(v))return encoded.get(v);
      const offset=length;
      length+=v.byteLength;views.push(v);
      const ref={arrayType:v.constructor.name,offset,bytes:v.byteLength};
      encoded.set(v,ref);return ref;
    }
    if(Array.isArray(v))return v.map(encode);
    const result={};
    for(const k of Object.keys(v))result[k]=encode(v[k]);
    return result;
  }
  const skeleton=encode(data);
  if(length>(compact?maxBytes:256*1024*1024))return;
  const raw=new Blob(views);
  if(compact||length<128*1024||typeof CompressionStream==='undefined'||typeof DecompressionStream==='undefined'){
    return {skeleton,payload:await raw.arrayBuffer()};
  }
  const stream=raw.stream().pipeThrough(new CompressionStream('deflate'));
  return {skeleton,payload:await new Response(stream).arrayBuffer(),compressed:true};
}
export async function inflateCheckpoint({skeleton,payload,compressed}){
  const bytes=compressed?await new Response(new Blob([payload]).stream()
    .pipeThrough(new DecompressionStream('deflate'))).arrayBuffer():payload;
  const decoded=new Map();
  function decode(v){
    if(!v||typeof v!=='object')return v;
    if(v.arrayType&&Object.hasOwn(types,v.arrayType)){
      if(!Number.isInteger(v.offset)||!Number.isInteger(v.bytes)||v.offset<0||v.bytes<0||
         v.offset+v.bytes>bytes.byteLength)throw Error('Invalid object buffer');
      if(decoded.has(v))return decoded.get(v);
      const view=new types[v.arrayType](bytes.slice(v.offset,v.offset+v.bytes));
      decoded.set(v,view);return view;
    }
    for(const k of Object.keys(v))v[k]=decode(v[k]);
    return v;
  }
  return decode(skeleton);
}

// Street pages and props share the same storage limit and eviction queue.
export async function streetEntry(page,data,bytes){
  return request(await database(),'street.'+page,data,bytes);
}

// Key each object independently. Adding a bite to a car must not
// invalidate a house or even require recutting the rest of that car.
export async function restoreCheckpoint({slot,version,steps,bases,join=false,snapshot:live,compact=false,idle=false},create){
  // Small devices use bounded, directly readable entries. Never inflate
  // a desktop record into their smaller working set on a quality switch.
  const address=(compact?'actor.small.':'actor.')+(steps[0]?.recipe?.tag??slot);
  let db,key,prefix,reason='unavailable';
  if(version&&Number.isInteger(slot)&&slot>=0&&slot<maxSlots&&
     globalThis.crypto?.subtle&&'indexedDB' in globalThis){
    try{
      db=await bounded(database(),compact?400:1500);
      if(db&&!live){
        const row=await bounded(request(db,address),compact?480:3500);
        reason=row?'changed':'empty';
        const n=row?.count;
        if(n>0&&n<=steps.length&&(!compact||!row.compressed&&row.payload?.byteLength<=maxBytes)){
          const oldKey=await replayKey(version,bases,steps.slice(0,n));
          if(row.key===oldKey){
            reason='decode';
            // A disposable entry can be truncated by cache eviction.
            // Rebuild and replace it instead of missing on every reload.
            const snapshot=await inflateCheckpoint(row).catch(()=>null);
            // The same prop strokes can occur in two different worlds,
            // one with a terrain cut between them. Never coalesce the
            // latter even if its per-prop stroke key matches exactly.
            if(snapshot&&(!snapshot.joined||join&&validHouse(snapshot,steps))&&
               snapshot.history?.length===n&&snapshot.history.every((r,i)=>r?.bit?.volume===steps[i].vol)){
              if(n===steps.length)return {...snapshot,reused:n,reason:'hit'};
              prefix=snapshot;reason='append';
            }
          }
        }
      }
      if(db)key=await replayKey(version,bases,steps);
    }catch{prefix=null}
  }
  // Idle writes are best effort. Avoid re-cutting a long prop in the
  // background if its earlier prefix was evicted. An actual Continue
  // always rebuilds as needed and installs a fresh checkpoint.
  if(compact&&idle&&(!db||!key||!live&&steps.length-(prefix?.history.length||0)>12))return;
  let data=live;
  if(live){
    if(!join||live.history?.length!==steps.length||!validHouse(live,steps))throw Error('Incomplete live checkpoint');
  }else{
    try{data=create(bases,steps,prefix,join)}catch(err){
      if(!prefix)throw err;
      data=create(bases,steps,null,join);
    }
  }
  // Even an older, partially replayable object may have a long valid
  // prefix. Its final unrecognized bite takes the ordinary cutter path.
  data.reason=reason;
  const count=data.history.length;
  if(db&&key&&count>data.reused&&(!compact||writes.size<2)){
    if(count<steps.length)key=await replayKey(version,bases,steps.slice(0,count));
    const save=deflateCheckpoint(data,compact).then(record=>{
      if(!record)return;
      const bytes=record.payload.byteLength+4096*count;
      if(bytes<budget/3)return request(db,address,{key,count,...record},bytes);
    });
    const write=bounded(save,6000);
    writes.add(write);
    write.finally(()=>writes.delete(write));
  }
  return data;
}

function validHouse({history,joined,bases},steps){
  const form=bases?.[0];
  if(!Array.isArray(history)||!Number.isInteger(joined)||joined<2||joined>history.length||
     !(form?.ids instanceof Int32Array)||!(form.xyz instanceof Float32Array)||
     form.xyz.length!==3*form.count)return false;
  const row=history[joined-1],part=row?.parts?.[0];
  if(row?.from!==0||row.parts?.length!==1||!part?.fixed||part.zones?.length||
     !(part.ids instanceof Int32Array)||!part.meshes?.length&&joined===history.length)return false;
  return history.every((entry,i)=>{
    const tool=entry?.tool,step=steps[i],recipe=step?.recipe;
    return recipe?.slot===0&&entry?.bit?.volume===step.vol&&tool?.[4]===step.seed&&
      [recipe.p,recipe.n,recipe.u].every((v,j)=>v?.length===3&&v.every((x,k)=>tool[j]?.[k]===x));
  });
}
