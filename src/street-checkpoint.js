import {streetEntry} from './replay-cache.js';
import {pack} from './transfer.js';
import {indexRevision} from './serving.js';
import {background,compactCache,streetBudget} from './checkpoint-budget.js';

// Store the surviving street surfaces, never the chain of intermediate
// meshes. Dynamic bodies, landscape cuts and support changes still use
// the authoritative stroke log. This optional prefix can end before them.
const group=12,minimum=96;
const available=()=>typeof __TILE_WORKER__!=='undefined'&&'indexedDB' in globalThis&&
  typeof Worker!=='undefined';
// A narrow desktop can use the mobile atlas but still request full
// terrain detail after a recovery launch. Match both choices.
const stamp=(lite,compact,limited)=>__STREET_REVISION__+(lite?'.mobile':'.desktop')+
  (limited?'.limited':compact?'.compact':'');
const address=(page,compact,alternate)=>compact?'small.'+page+(alternate?'.b':'.a'):page;
const signature=e=>JSON.stringify([e.cell,e.seed,e.up,e.stroke,e.vol]);
function worker(){
  const url=URL.createObjectURL(__TILE_WORKER__);
  try{return new Worker(url)}finally{URL.revokeObjectURL(url)}
}
function job(w,packet,buffers){
  return new Promise((resolve,reject)=>{
    const fail=()=>{clearTimeout(timer);reject(Error('Street page unavailable'))};
    const timer=setTimeout(fail,4000);
    w.onmessage=({data})=>{clearTimeout(timer);if(data)resolve(data);else fail()};
    w.onerror=w.onmessageerror=fail;
    w.postMessage(packet,buffers||[]);
  });
}
function within(promise,limit){
  let timer;
  return Promise.race([promise,new Promise(resolve=>{timer=setTimeout(resolve,limit)})]).finally(()=>clearTimeout(timer));
}

// Fetch before world construction. A missing, stale, evicted or incomplete
// page discards the entire preview before a single triangle is masked.
export function previewTiles(events,lite,limited){
  if(events.length<minimum||!available())return;
  const compact=compactCache(limited),budget=streetBudget(compact);
  const preview={};
  preview.ready=(async()=>{
    const pool=[];
    try{
      const header=await within(streetEntry('head'),compact?560:200);
      if(!header||header.revision!==stamp(lite,compact,limited))return;
      const {keys,pages}=header;
      if(keys.length<minimum||keys.length>budget.tiles||pages.length!==Math.ceil(keys.length/group))return;
      let bytes=0,stored=0;
      for(const page of pages){
        if(!page.id||!Number.isSafeInteger(page.size)||page.size<0||!Number.isSafeInteger(page.bytes)||page.bytes<0)return;
        bytes+=page.size;stored+=page.bytes;
        if(compact&&page.size>12*1048576||bytes>budget.draw||stored>budget.storage)return;
      }
      let n=0;
      for(const e of events)if(e.cell){
        if(signature(e)!==keys[n++])return;
        if(n===keys.length)break;
      }
      if(n!==keys.length)return;
      let cursor=0;
      const rows=[];
      async function read(){
        const w=worker();pool.push(w);
        if(compact){
          // No round trip through a busy main thread between pages.
          // The single reader transfers one page, then decodes the next
          // while the world is still being prepared.
          const read=pages.map(({id,size,alternate},i)=>({page:address(i,true,alternate),id,size}));
          return new Promise((resolve,reject)=>{
            const fail=()=>reject(Error('Incomplete mobile street'));
            w.onerror=w.onmessageerror=fail;
            w.onmessage=({data})=>{
              if(!data?.rows||data.rows.length!==Math.min(group,n-group*rows.length)){fail();return}
              rows.push(data.rows);
              if(rows.length===pages.length)resolve(true);
            };
            w.postMessage({read});
          });
        }
        while(cursor<pages.length){
          const i=cursor++,{id,size,alternate}=pages[i];
          const page=address(i,compact,alternate);
          const data=await job(w,{page,id,size,compact});
          if(data.rows.length!==Math.min(group,n-group*i))throw Error('Incomplete tile range');
          rows[i]=data.rows;
        }
        return true;
      }
      const lanes=compact?1:Math.min(4,pages.length,Math.floor(navigator.hardwareConcurrency/3));
      const work=Array.from({length:lanes},read);
      preview.loading=true;
      if(await within(Promise.all(work),compact?5400:3400))return {header,rows:rows.flat()};
    }catch{}finally{for(const w of pool)w.terminate()}
  })();
  return preview;
}

function shape(f){
  return JSON.stringify([f.o.name,f.original.index.count,f.original.attributes.position.count,
    f.edge,f.blades,f.overlay,...f.box.min.toArray(),...f.box.max.toArray()]);
}

export function prefixEnd(events,brushes,limited=false){
  let n=0,estimate=0;
  const compact=compactCache(limited),budget=streetBudget(compact);
  for(const event of events)if(event.cell){
    const {x,z}=event.cell,tool=brushes.get(event);
    if(n>=budget.tiles||event.stroke?.closed||tool?.r>.94||Math.abs(x)>55||Math.abs(z)>86)return event;
    if(compact){
      // The sphere has 10*(detail+1)^2+2 vertices before clipping.
      // Allow for pavement and trims. Check the actual size before
      // copying any meshes, since curb geometry varies between blocks.
      estimate+=(tool?.r<.4?144:24)*1024+560*((tool?.params?.[7]?.detail??27)+1)**2;
      if(n>=minimum&&estimate>budget.draw*.9)return event;
    }
    n++;
  }
}

export function matchTiles(data,retained,ground,brushes){
  if(!data)return;
  try{
    const {header,rows}=data,masks=[],tiles=new Map(),sheets=new Set();
    if(!rows.length||rows.length!==header.keys.length)return;
    for(const entry of header.layers){
      const f=ground.layers[entry.id];
      if(!f||f.hidden||sheets.has(entry.id)||entry.shape!==shape(f)||!(entry.offsets instanceof Uint32Array))return;
      let prior=-1;
      for(const offset of entry.offsets){
        if(offset<=prior||offset%3||offset>=f.original.index.count)return;
        prior=offset;
      }
      masks.push({f,offsets:entry.offsets});sheets.add(entry.id);
    }
    for(const event of retained){
      if(!event.cell)continue;
      const i=tiles.size,row=rows[i],tool=brushes.get(event);
      if(!tool||tool.r>.94||event.stroke.closed||signature(event)!==header.keys[i]||
        !row?.box||row.box.length!==6||!row.box.every(Number.isFinite)||
        row.parts.some(part=>part.sheet!==-1&&!sheets.has(part.sheet)))return;
      tiles.set(event,{row,tool,masks:i===0?masks:null});
      if(tiles.size===rows.length)return tiles;
    }
  }catch{}
}

// Capture references before yielding. Trimming replaces geometry. An
// impression may temporarily modify the index in place, so check its
// revision again when copying the corresponding buffers in an idle slice.
export function streetSnapshot(ground,events,compact=false){
  const n=ground.cells.size,budget=streetBudget(compact);
  if(n<minimum||n>budget.tiles||ground.shells.some(f=>f.hidden||f.consumed))return;
  const keys=[];
  for(const e of events)if(e.cell){
    if(!e.stroke?.links||e.stroke.closed||e.vol==null)return;
    keys.push(signature(e));
    if(keys.length===n)break;
  }
  if(keys.length!==n)return;
  const layers=[],sheets=new Map();
  for(const [id,f] of ground.layers.entries()){
    if(!f.hidden||!f.count)continue;
    const offsets=new Uint32Array(f.count);
    let at=0;
    for(let j=f.hidden.indexOf(1);j>=0;j=f.hidden.indexOf(1,j+1))offsets[at++]=j*3;
    if(at!==offsets.length)return;
    sheets.set(f,id);layers.push({id,offsets,shape:shape(f)});
  }
  const groups=[];
  let bytes=0,pageBytes=0;
  for(const tile of ground.cells){
    const patch=tile.patch;
    if(!patch||tile.tool.r>.94)return;
    const box=patch.cutBounds,parts=[];
    let batch=groups.at(-1);
    if(!batch||batch.length===group){batch=[];groups.push(batch);pageBytes=0}
    for(const o of patch.children){
      const g=o.geometry;
      if(!o.tile&&!sheets.has(o.sheet)||o.earthLayer||!g.index||!g.attributes.color)return;
      if(compact){
        let length=g.index.array.byteLength;
        for(const key in g.attributes)length+=g.attributes[key].array.byteLength;
        bytes+=length;pageBytes+=length;
        if(bytes>budget.draw||pageBytes>12*1048576)return;
      }
      parts.push({g,revision:indexRevision(g.index),sheet:o.tile?-1:sheets.get(o.sheet)});
    }
    batch.push({box:[...box.min.toArray(),...box.max.toArray()],parts});
  }
  return {keys,layers,groups};
}

function idleSlice(ready,compact){
  return new Promise(resolve=>{
    function next(deadline){
      const state=ready();
      if(state===null)resolve(false);
      else if(!state)setTimeout(()=>background(next,compact),120);
      else if(deadline.timeRemaining()>(compact?1:2))resolve(true);
      else background(next,compact);
    }
    background(next,compact);
  });
}
const identities=rows=>rows.map(row=>row.parts.map(p=>p.g.id+'.'+p.revision).join(',')).join('/');
async function publish(snapshot,revision,previous,available,compact){
  const {keys,layers,groups}=snapshot,pages=[],cache=[];
  const budget=streetBudget(compact);
  let bytes=0,raw=0,w;
  try{
    // Even if a slow or interrupted read fell back to replay, do not
    // replace pages belonging to the old header until this one commits.
    if(compact&&!previous.length){
      const head=await within(streetEntry('head'),560);
      if(head?.revision===revision)previous=head.pages;
    }
    for(let page=0;page<groups.length;page++){
      const groupRows=groups[page],identity=identities(groupRows);
      let ref=previous[page];
      if(!ref||ref.identity!==identity){
        if(!await idleSlice(available,compact))return;
        w??=worker();
        const buffers=[],write=[];
        let copied=0;
        for(const row of groupRows){
          const parts=[];
          for(const {g,sheet,revision} of row.parts){
            if(copied>=(compact?1536*1024:1048576)){
              if(!await idleSlice(available,compact))return;
              copied=0;
            }
            if(indexRevision(g.index)!==revision)return;
            const data=pack(g);
            for(const [k,a] of Object.entries(data)){
              data[k]=a.slice();buffers.push(data[k].buffer);copied+=a.byteLength;
            }
            parts.push({sheet,data});
          }
          write.push({box:row.box,parts});
        }
        const id=crypto.randomUUID(),size=buffers.reduce((s,b)=>s+b.byteLength,0);
        // Alternate changed pages so an interrupted mobile write leaves
        // the last committed prefix intact, even across a tab closure.
        const alternate=compact&&!ref?.alternate;
        const result=await job(w,{page:address(page,compact,alternate),id,size,write,compact},buffers);
        ref={identity,id,size,bytes:result.bytes,alternate};
      }
      bytes+=ref.bytes;raw+=ref.size;
      if(bytes>budget.storage||raw>budget.draw)return;
      pages.push({id:ref.id,size:ref.size,bytes:ref.bytes,alternate:ref.alternate});cache.push(ref);
    }
    if(!await idleSlice(available,compact))return;
    const charge=keys.reduce((sum,k)=>sum+k.length*2,0)+layers.reduce((sum,l)=>sum+l.offsets.byteLength+512,0);
    await streetEntry('head',{keys,pages,layers,revision},charge);
    return cache;
  }finally{w?.terminate()}
}

export function idleTiles(visit,ground,lite,ready,limited){
  if(!available())return;
  const compact=compactCache(limited);
  let pending=false,running=false,timer,serial=0,cache=[],prepared,lastSize=0,after=0,restoring=false;
  const free=()=>restoring||ready();
  function later(){
    if(!pending||running||timer!=null)return;
    timer=setTimeout(()=>{timer=null;background(run,compact)},Math.max(450,after-performance.now()));
  }
  async function run(deadline){
    if(!pending||running)return;
    if(!free()||deadline.timeRemaining()<(compact?1:2)||performance.now()<after){later();return}
    pending=false;running=true;
    const ticket=serial;
    try{
      const snapshot=prepared||streetSnapshot(ground,visit.events,compact);
      prepared=null;
      if(!snapshot)return;
      const result=await publish(snapshot,stamp(lite,compact,limited),cache,()=>ticket===serial?free():null,compact);
      if(ticket===serial&&result){cache=result;lastSize=snapshot.keys.length}
      else if(ticket===serial&&!ready())pending=true;
    }catch{}finally{running=false;later()}
  }
  function changed(){
    restoring=false;
    if(!prepared&&(ground.cells.size<minimum||ground.cells.size>streetBudget(compact).tiles))return;
    // While eating continuously, coalesce edits. Flush the tail once
    // the player moves on, or regularly during a long run.
    after=performance.now()+(!prepared&&Math.abs(ground.cells.size-lastSize)<24?2200:450);
    pending=true;later();
  }
  return {changed,adopt(pages){
    lastSize=ground.cells.size;
    let i=0,rows=[];
    for(const {patch} of ground.cells){
      rows.push({parts:patch.children.map(({geometry:g})=>({g,revision:indexRevision(g.index)}))});
      if(rows.length===group||i*group+rows.length===ground.cells.size){
        cache[i]={...pages[i],identity:identities(rows)};
        i++;rows=[];
      }
    }
  },savePrefix(){
    if(!prepared)prepared=streetSnapshot(ground,visit.events,compact);
    // A stable prefix may be far behind the last saved stroke. Start
    // the idle writer while the remaining terrain replays, when there
    // is a spare core. A live cut always gets priority after restore.
    if(prepared&&compact&&navigator.hardwareConcurrency>=4){
      restoring=pending=true;later();
    }
  },clear(){
    serial++;restoring=pending=false;cache=[];prepared=null;lastSize=0;clearTimeout(timer);timer=null;
  }};
}
