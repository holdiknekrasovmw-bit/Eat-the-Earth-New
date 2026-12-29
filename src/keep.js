// Everything the game remembers goes through here. A page of its own
// keeps it in localStorage. On Patch the game is a frame inside another
// site, and Safari empties a frame's own storage when it closes. There
// the page around the game keeps a second copy, in storage of its own.
export const worldKey='earth-cake.scale.v1';
export const stampKey=worldKey+'.at';
const settingsKey='settings';
const isPage=key=>key.startsWith(worldKey+'.cuts.');
// A record may hold 256 KB of JSON. Longer text travels in pieces, and
// the record that names them is written after they have all arrived.
const room=240*1024,piece=72*1024;
const encoder=new TextEncoder();
const fits=value=>encoder.encode(JSON.stringify(value)).length<=room;

export function vault(saves){
  const sides=new Map();
  async function put(key,text,extra){
    const value={...extra,text};
    // Writing over a record needs the version that is there now.
    if(!sides.has(key))await saves.get(key);
    const before=sides.get(key);
    if(text===null||fits(value)){
      await saves.set(key,value);
      sides.set(key,null);
    }else{
      const side=before?.side==='a'?'b':'a',count=Math.ceil(text.length/piece);
      for(let i=0;i<count;i++)await saves.set(key+':'+side+i,{text:text.slice(i*piece,(i+1)*piece)});
      await saves.set(key,{...extra,side,count});
      sides.set(key,{side,count});
    }
    if(before)for(let i=0;i<before.count;i++)await saves.delete(key+':'+before.side+i);
  }
  async function take(key){
    const value=await saves.get(key);
    if(!value||typeof value!=='object'){sides.set(key,null);return null}
    if(value.side===undefined){sides.set(key,null);return value}
    const {side,count}=value;
    sides.set(key,{side,count});
    const parts=await Promise.all(Array.from({length:count},(_,i)=>saves.get(key+':'+side+i)));
    if(parts.some(p=>typeof p?.text!=='string'))return null;
    return {...value,text:parts.map(p=>p.text).join('')};
  }
  async function drop(key){
    const before=sides.get(key);
    if(!sides.has(key))await saves.get(key);
    await saves.delete(key);
    sides.delete(key);
    if(before)for(let i=0;i<before.count;i++)await saves.delete(key+':'+before.side+i);
  }
  return {put,take,drop};
}

// Read just the matching settings keys, without loading the cut pages.
function settingKeys(prefix,local,values){
  const keys=new Set();
  if(values)for(const k of values.keys())if(k.startsWith(prefix))keys.add(k);
  if(local)try{
    for(let i=0,n=local.length;i<n;i++){
      const k=local.key(i);
      if(k?.startsWith(prefix))keys.add(k);
    }
  }catch{}
  return [...keys];
}
function openLocal(){
  try{
    const s=globalThis.localStorage;
    s.getItem(worldKey);
    return s;
  }catch{return null}
}
const pagesOf=text=>{
  const ids=JSON.parse(text)?.pages;
  return Array.isArray(ids)?ids.map(id=>worldKey+'.cuts.'+id):[];
};

// Runs before the title. Compare the two copies and take the newer.
export async function gather(saves,local=openLocal(),current=()=>true){
  const box=vault(saves),values=new Map();
  const [remote,settings]=await Promise.all([box.take(worldKey),box.take(settingsKey)]);
  // A slow host can answer after Continue has already opened the local
  // world. From that point the running game owns all writes.
  if(!current())return null;
  try{for(const [k,v] of Object.entries(JSON.parse(settings?.text??'{}')))if(typeof v==='string')values.set(k,v)}catch{}
  const mine=local?.getItem(worldKey)??null,at=Number(local?.getItem(stampKey))||0;
  const theirs=typeof remote?.text==='string'?remote.text:null;
  const kept={box,local,values,behind:false,at:Math.max(at,remote?.at||0)};
  const useLocal=()=>{
    // The page closed before the other copy caught up, or this browser
    // played before there was one.
    kept.behind=!remote?mine!==null:at!==remote.at;
    return kept;
  };
  if(!remote||at>remote.at||at===remote.at&&mine!==null)return useLocal();
  if(theirs===null){
    // The world was cleared. An older copy here must not bring it back.
    if(mine!==null)try{for(const k of pagesOf(mine))local.removeItem(k)}catch{}
    if(local)try{local.removeItem(worldKey);local.setItem(stampKey,String(remote.at||0))}catch{}
    return kept;
  }
  try{
    const list=await Promise.all(pagesOf(theirs).map(async key=>[key,local?.getItem(key)??(await box.take(key))?.text]));
    if(!current())return null;
    if(list.some(([,text])=>typeof text!=='string')){
      if(mine!==null)return useLocal();
    }else for(const [key,text] of list)values.set(key,text);
  }catch(error){if(mine!==null)return useLocal();throw error}
  values.set(worldKey,theirs);
  // Bring this browser's own copy up to date, or do without it.
  if(local)try{
    const old=mine===null?[]:pagesOf(mine);
    local.removeItem(worldKey);
    for(const key of old)if(!values.has(key))local.removeItem(key);
    for(const [key,text] of values)local.setItem(key,text);
    local.setItem(stampKey,String(remote.at));
  }catch{
    try{local.removeItem(stampKey);local.removeItem(worldKey)}catch{}
    kept.local=null;
  }
  return kept;
}

export function mirrored(kept,clock=Date.now){
  const {box,values}=kept,sets=new Map(),drops=new Set();
  let {local,at}=kept,working=null,failure=null,wait=0;
  const settings=()=>JSON.stringify(Object.fromEntries([...values].filter(([k])=>k!==worldKey&&!isPage(k))));
  function queue(key,job){
    // A record always leaves after the pages it names, however often
    // it changes while they are on their way.
    drops.delete(key);sets.delete(key);sets.set(key,job);run();
  }
  async function work(){
    while(sets.size||drops.size){
      const isSet=sets.size>0,key=(isSet?sets.keys():drops.values()).next().value;
      const job=sets.get(key);
      if(isSet)sets.delete(key);else drops.delete(key);
      try{
        if(isSet)await box.put(key,job.text,job.extra);else await box.drop(key);
        wait=0;
      }catch(error){
        const code=error?.code;
        if(code==='save_conflict'||code==='storage_unavailable'||code==='no_patch'||++wait>6){
          failure=code==='save_conflict'?'conflict':'gone';
          sets.clear();drops.clear();return;
        }
        // Newer text may be waiting already. Keep that instead.
        if(isSet){if(!sets.has(key)){const rest=[...sets];sets.clear();sets.set(key,job);for(const [k,v] of rest)sets.set(k,v)}}
        else drops.add(key);
        await new Promise(r=>setTimeout(r,400*2**wait));
      }
    }
  }
  function run(){
    if(failure)return;
    working??=work().finally(()=>{working=null;if(!failure&&(sets.size||drops.size))run()});
  }
  function here(action){
    if(!local)return;
    try{action()}catch{
      // Full or switched off. The other copy carries on alone, and a
      // stale one must not look like the newest next time.
      try{local.removeItem(stampKey);local.removeItem(worldKey)}catch{}
      local=null;
    }
  }
  const api={
    keys:prefix=>settingKeys(prefix,local,values),
    getItem(key){
      if(local)try{const v=local.getItem(key);if(v!==null)return v}catch{}
      return values.get(key)??null;
    },
    setItem(key,text){
      text=String(text);
      if(failure==='conflict'&&key===worldKey)throw Error('Another tab has saved this world');
      if(key===worldKey)at=Math.max(clock(),at+1);
      here(()=>{local.setItem(key,text);if(key===worldKey)local.setItem(stampKey,String(at))});
      if(failure&&!local)throw Error('Nothing here can keep a save');
      values.set(key,text);
      if(key===worldKey)queue(key,{text,extra:{at}});
      else if(isPage(key))queue(key,{text});
      else queue(settingsKey,{text:settings()});
    },
    removeItem(key){
      if(failure==='conflict'&&key===worldKey)throw Error('Another tab has saved this world');
      if(key===worldKey)at=Math.max(clock(),at+1);
      here(()=>{local.removeItem(key);if(key===worldKey)local.setItem(stampKey,String(at))});
      values.delete(key);
      if(key===worldKey)return queue(key,{text:null,extra:{at}});
      if(!isPage(key))return queue(settingsKey,{text:settings()});
      sets.delete(key);drops.add(key);run();
    },
    async settled(){while(working)await working},
    get failure(){return failure}
  };
  if(kept.behind){
    const text=api.getItem(worldKey);
    let pages=[];
    if(text!==null)try{pages=pagesOf(text)}catch{}
    for(const key of pages){const page=api.getItem(key);if(page!==null)queue(key,{text:page})}
    at=Math.max(at,1);queue(worldKey,{text,extra:{at}});
    here(()=>local.setItem(stampKey,String(at)));
  }
  return api;
}

function stampFallback(key){
  if(key!==worldKey||!globalThis.__cakeLocalFallback)return;
  const local=globalThis.localStorage;
  local.setItem(stampKey,String(Math.max(Date.now(),(Number(local.getItem(stampKey))||0)+1)));
}
const direct={
  keys:prefix=>settingKeys(prefix,openLocal()),
  getItem:key=>globalThis.localStorage.getItem(key),
  setItem(key,text){globalThis.localStorage.setItem(key,text);stampFallback(key)},
  removeItem(key){globalThis.localStorage.removeItem(key);stampFallback(key)}
};
export const store=globalThis.__cakeKept?mirrored(globalThis.__cakeKept):direct;
