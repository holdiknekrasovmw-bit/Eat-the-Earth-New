// Everything the game remembers goes through here. A page of its own
// keeps it in localStorage. On Patch the game is a frame inside another
// site, and Safari empties a frame's own storage when it closes. There
// the page around the game keeps a second copy, in storage of its own.
import {storageKey as worldKey,biteLog,pageSize,decodePage} from './bite-log.js';
export {worldKey};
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
    if(!sides.has(key))await take(key);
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
    if(parts.some(p=>typeof p?.text!=='string'))throw Error('Incomplete save record');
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
export function openLocal(host=globalThis,name='localStorage'){
  try{
    const s=host[name];
    s.getItem(worldKey);
    return s;
  }catch{return null}
}
const pagesOf=text=>{
  const ids=JSON.parse(text)?.pages;
  return Array.isArray(ids)?ids.map(id=>worldKey+'.cuts.'+id):[];
};

// A missing page makes the entire save unusable. Check the log before
// replacing an existing copy or sending a browser copy back to Patch.
export function readCopy(storage){
  try{
    const text=storage?.getItem(worldKey);
    if(!text)return null;
    const data=biteLog(storage).read(),h=data?.here;
    if(![1,2,3,4].includes(data?.version)||!Array.isArray(h?.events)||!(h.size>=1)||
       ![h.size,h.ratio,h.cal,h.volume].every(Number.isFinite)||
       !h.events.every(e=>e&&typeof e.key==='string'))return null;
    return {text,at:saveTime(storage),count:h.events.length,cal:h.cal};
  }catch{return null}
}

// Preserve the old header and all pages it references on a full disk.
// Settings are independent. A failed preference write must never erase a run.
export function installCopy(local,values,at){
  const text=values.get(worldKey),added=[];
  let old=[];
  try{old=pagesOf(local.getItem(worldKey))}catch{}
  try{
    for(const key of pagesOf(text)){
      const page=values.get(key);
      if(typeof page!=='string')throw Error('Missing saved page');
      if(local.getItem(key)===page)continue;
      local.setItem(key,page);
      if(!old.includes(key))added.push(key);
    }
    local.setItem(worldKey,text);
  }catch{
    for(const key of added)try{local.removeItem(key)}catch{}
    return false;
  }
  for(const key of old)if(!values.has(key))try{local.removeItem(key)}catch{}
  try{local.setItem(stampKey,String(at))}catch{return false}
  return true;
}

export function copyValues(from,text){
  const values=new Map([[worldKey,text]]);
  for(const key of pagesOf(text))values.set(key,from.getItem(key));
  return values;
}

// A reset is explicit. An orphaned timestamp (e.g. after storage eviction)
// must never be allowed to erase a backup.
const resetPrefix='reset:';
export function saveTime(local){
  const raw=local?.getItem(stampKey);
  const time=Number(raw?.startsWith(resetPrefix)?raw.slice(resetPrefix.length):raw);
  return Number.isFinite(time)?time:0;
}
export function pendingReset(local){
  return !local?.getItem(worldKey)&&local?.getItem(stampKey)===resetPrefix+saveTime(local);
}
function mark(local,at,reset=false){
  // The header has committed. Never roll its pages back if the separate
  // timestamp cannot be updated (for instance, on the last byte of quota).
  try{local.setItem(stampKey,(reset?resetPrefix:'')+at)}catch{}
}

// Runs before the title. Compare the two copies and take the newer.
export async function gather(saves,local=openLocal(),current=()=>true){
  const box=vault(saves),values=new Map();
  const [remote,settings]=await Promise.all([box.take(worldKey),box.take(settingsKey).catch(()=>null)]);
  if(!current())return null;
  try{for(const [k,v] of Object.entries(JSON.parse(settings?.text??'{}')))
    if(typeof v==='string'&&k!==worldKey&&k!==stampKey&&!isPage(k))values.set(k,v)}catch{}
  const mine=local?.getItem(worldKey)??null,at=saveTime(local);
  const kept={box,local,values,behind:false,at:Math.max(at,remote?.at||0)};
  const reset=!mine&&at&&pendingReset(local);
  if(reset&&(!remote||at>remote.at)){
    kept.behind=true;
    return kept;
  }
  if(remote?.text===null&&(!mine||remote.at>=at)){
    if(local)try{
      local.removeItem(worldKey);local.setItem(stampKey,String(kept.at));
      if(mine)for(const k of pagesOf(mine))local.removeItem(k);
    }catch{kept.local=null}
    return kept;
  }
  if(!remote&&!mine)return kept;
  // Identical headers do not prove the pages still decode correctly.
  const own=mine&&readCopy(local);
  if(own&&(!remote||at>=remote.at)){
    kept.behind=!remote||at>remote.at;
    return kept;
  }

  // Sealed pages are immutable. Try the newest header first, recovering
  // individual pages from either store, before reverting to an older tail.
  const theirs=remote?.text;
  const candidates=mine&&at>=kept.at?[mine,theirs]:[theirs,mine];
  const fetched=new Map();
  let error=Error('Incomplete saved game');
  for(const text of new Set(candidates)){
    if(typeof text!=='string')continue;
    if(text===mine&&own)return kept;
    const source=new Map([[worldKey,text]]);
    let repaired=false;
    try{
      const keys=pagesOf(text);
      for(const key of keys)if(!fetched.has(key))fetched.set(key,box.take(key));
      const rows=await Promise.all(keys.map(key=>fetched.get(key)));
      if(!current())return null;
      for(const [i,key] of keys.entries()){
        const page=rows[i]?.text,other=local?.getItem(key);
        if(other&&other!==page&&!validPage(page)){
          source.set(key,other);repaired=true;
        }else source.set(key,page);
      }
      if(!readCopy({getItem:k=>source.get(k)}))throw Error('Incomplete saved game');
    }catch(e){
      if(!current())return null;
      error=e;continue;
    }
    // A user can save or reset in another tab while the page reads wait.
    if(local&&(local.getItem(worldKey)!==mine||saveTime(local)!==at))return gather(saves,local,current);
    for(const [k,v] of source)values.set(k,v);
    kept.behind=repaired||text!==theirs||kept.at>remote.at;
    if(local){
      if(!installCopy(local,values,kept.at))kept.local=null;
      else for(const [k,v] of values)if(k!==worldKey&&!isPage(k))try{local.setItem(k,v)}catch{}
    }
    return kept;
  }
  throw error;
}
function validPage(text){
  try{
    const events=decodePage(text);
    return events.length===pageSize&&events.every(e=>typeof e?.key==='string');
  }catch{return false}
}

export function mirrored(kept,clock=Date.now){
  const {box,values,tab}=kept,sets=new Map(),drops=new Set();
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
        // A different tab changed a preference. Its settings win without
        // stranding the unrelated world and cut pages behind that write.
        if(code==='save_conflict'&&key===settingsKey)continue;
        if(code==='save_conflict'||code==='storage_unavailable'||code==='no_patch'||++wait>6){
          failure=code==='save_conflict'?'conflict':'gone';
          // A losing tab may have written its own private checkpoint.
          // It must not outrank the accepted host revision on reload.
          if(failure==='conflict'&&local)try{
            if(saveTime(local)===at&&local.getItem(worldKey)===(values.get(worldKey)??null))mark(local,0);
          }catch{}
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
  // The host writes asynchronously. If browser storage is blocked or
  // fills up, keep the last complete commit across an immediate reload.
  // Healthy browsers still write only one local copy per scoop.
  function switchToTab(pending){
    if(!tab||tab===local)return false;
    try{
      if(pending||values.has(worldKey)){
        // A page may already have been sealed when the header hit quota.
        const source=pending?new Map(values).set(worldKey,pending):values;
        if(!installCopy(tab,source,at))return false;
      }else if(tab.getItem(worldKey))return false;
      local=tab;
      return true;
    }catch{return false}
  }
  if(!local)switchToTab();
  function here(action,pending){
    if(!local)return;
    try{action()}catch{
      // Preserve the committed world on disk. Read its immutable pages
      // into the in-memory mirror before we stop using this storage.
      try{
        const text=local.getItem(worldKey);
        if(text)for(const [k,v] of copyValues(local,text))if(!values.has(k))values.set(k,v);
      }catch{}
      if(switchToTab(pending))try{if(!pending)action();return}catch{}
      local=null;
    }
  }
  const api={
    keys:prefix=>settingKeys(prefix,local,values),
    getItem(key){
      if(local)try{const v=local.getItem(key);if(v!==null||key===worldKey)return v}catch{}
      return values.get(key)??null;
    },
    setItem(key,text){
      text=String(text);
      if(failure==='conflict'&&key===worldKey)throw Error('Another tab has saved this world');
      if(key===worldKey)at=Math.max(clock(),at+1);
      here(()=>{local.setItem(key,text);if(key===worldKey)mark(local,at)},key===worldKey?text:null);
      if(failure&&!local)throw Error('Nothing here can keep a save');
      values.set(key,text);
      if(key===worldKey)queue(key,{text,extra:{at}});
      else if(isPage(key))queue(key,{text});
      else queue(settingsKey,{text:settings()});
    },
    removeItem(key){
      if(failure==='conflict'&&key===worldKey)throw Error('Another tab has saved this world');
      if(key===worldKey)at=Math.max(clock(),at+1);
      here(()=>{local.removeItem(key);if(key===worldKey)mark(local,at,true)});
      if(failure&&!local&&key===worldKey)throw Error('Nothing here can keep a reset');
      values.delete(key);
      if(key===worldKey)return queue(key,{text:null,extra:{at}});
      if(!isPage(key))return queue(settingsKey,{text:settings()});
      sets.delete(key);drops.add(key);run();
    },
    async settled(){while(working)await working},
    get failure(){return failure},
    get temporary(){return !!failure&&(!local||local===tab)},
    get stamp(){return at}
  };
  if(kept.behind){
    const text=api.getItem(worldKey);
    let pages=[];
    if(text!==null)try{pages=pagesOf(text)}catch{}
    for(const key of pages){const page=api.getItem(key);if(page!==null)queue(key,{text:page})}
    at=Math.max(at,1);queue(worldKey,{text,extra:{at}});
    if(local)mark(local,at,text===null);
  }
  return api;
}

function stampDirect(key,reset=false){
  if(key!==worldKey||!globalThis.__cakeLocalFallback)return;
  const local=directStorage();
  try{mark(local,Math.max(Date.now(),saveTime(local)+1),reset)}catch{}
}
const directStorage=()=>globalThis.__cakeTabSave?globalThis.sessionStorage:globalThis.localStorage;
const direct={
  keys:prefix=>settingKeys(prefix,openLocal(globalThis,globalThis.__cakeTabSave?'sessionStorage':'localStorage')),
  getItem(key){
    if(key===worldKey&&globalThis.__cakeWithoutSave)throw Error('Save unavailable');
    return directStorage().getItem(key);
  },
  setItem(key,text){directStorage().setItem(key,text);stampDirect(key)},
  removeItem(key){directStorage().removeItem(key);stampDirect(key,true)}
};
export const store=globalThis.__cakeKept?mirrored(globalThis.__cakeKept):direct;
