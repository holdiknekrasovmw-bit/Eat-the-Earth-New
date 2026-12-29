import {store} from './keep.js';

export const statKeys={solo:'earth-solo',coop:'earth-coop'};
export const isTime=t=>Number.isFinite(t)&&t>0&&t<=1e10;
export function clockText(time){
  if(!isTime(time))return '—';
  const ticks=Math.round(time*100);
  const two=n=>String(n).padStart(2,'0');
  return Math.floor(ticks/360000)+':'+two(Math.floor(ticks/6000)%60)+':'+
    two(Math.floor(ticks/100)%60)+'.'+two(ticks%100);
}

// A shared scoop belongs to the saved world even after the room closes.
// Hosting an empty table or visiting someone else's world doesn't mark
// the player's own save. Read the history only on opening or finishing.
export function runMode(route){
  return route.guest||route.here.events.some(e=>e.players>1)?'coop':'solo';
}
export function finishTime(route){
  const h=route.here;
  if(route.lab||route.preview||h.priorRun||h.ratio!==1||!h.events.length||!isTime(h.seconds))return null;
  // Someone still downloading the world when the host finished alone
  // can receive the final packet before the host seats them.
  if(route.guest&&!(h.events.at(-1).players>1))return null;
  const time=Math.round(h.seconds*100)/100;
  return time>0?{mode:runMode(route),time}:null;
}

// A finished world survives between visits. Check the parts of the save
// needed for ranking, independently of old camera and utensil formats.
// Never estimate a time from milestones or from the save's timestamp.
function savedFinish(route){
  const h=route.here;
  if(route.guest||!route.canSave||h.ratio!==1||!(h.size>1)||
     !Number.isFinite(h.volume)||!(h.volume>=route.place.goal*1e6)||
     !isTime(h.seconds)||!(h.cal>0)||!Number.isFinite(h.cal)||
     !(h.townSeconds>=0&&h.townSeconds<=h.seconds))return null;
  let total=0;
  for(const e of h.events){
    if(!Number.isInteger(e.seed)||!Number.isInteger(e.cal)||e.cal<1||
       e.players!==undefined&&(!Number.isInteger(e.players)||e.players<1||e.players>4)||
       e.reachedAt!==undefined&&!(Number.isFinite(e.reachedAt)&&e.reachedAt>=0&&e.reachedAt<=h.seconds))return null;
    total+=e.cal;
  }
  if(Math.abs(total-h.cal)>h.cal*1e-8)return null;
  return finishTime(route);
}
// Shared browser storage has one active Earth. Mark that Earth separately
// from a player's best so even a slower finish can't follow an account swap.
const rankedKey='earth-cake.ranked.v1';
function stamp(route,{mode,time}){
  if(route.guest)return;
  const {events}=route.here;
  return [mode,time,events.length,events[0].seed,events.at(-1).seed].join('/');
}

export function withDeadline(task,ms=8500){
  let timer;
  return Promise.race([task,new Promise((_,fail)=>{
    timer=setTimeout(()=>fail(Error('Leaderboard timed out')),ms);
  })]).finally(()=>clearTimeout(timer));
}

// One receipt per mode and account, outside the replaceable world save.
// Patch keeps the minimum, so a retry after a lost response is harmless.
export function finishTimes(api=globalThis.patch,disk=store){
  const memory=new Map(),sending=new Map();
  let restoring,homeWorld;
  const available=!!(api?.leaderboard&&api?.score&&api?.getPlayer);
  const prefix='earth-cake.time.v1.',players=prefix+'player.';
  const key=(id,mode)=>(id?players+id:prefix+'device')+'.'+mode;
  function read(k){
    try{return JSON.parse(disk.getItem(k))}catch{return null}
  }
  function write(k,entry){
    memory.set(k,entry);
    try{disk.setItem(k,JSON.stringify(entry))}catch{}
    return entry;
  }
  function get(id,mode){
    const k=key(id,mode),stored=read(k),v=memory.get(k);
    if(!id){
      const device=isTime(stored?.time)?stored:v;
      return device?.claimed?undefined:device;
    }
    return isTime(stored?.time)&&(!v||stored.time<v.time||stored.time===v.time&&!stored.pending)?stored:v;
  }
  function save(id,mode,time,pending){
    const old=get(id,mode);
    if(old&&(old.time<time||old.time===time&&!old.pending))return old;
    return write(key(id,mode),{time,pending});
  }
  function receipts(){
    // 1.2.37 stored individual account receipts but no world marker.
    // Only compare times. Never submit on behalf of a different account.
    try{return (disk.keys?.(players)??[]).map(k=>({key:k,entry:read(k)}))}catch{return []}
  }
  const known=(rows,mode,time)=>rows.some(r=>r.key.endsWith('.'+mode)&&r.entry?.time===time);
  function assigned(mode,time,world){
    const device=get(null,mode);
    if(device?.time===time)write(key(null,mode),{...device,claimed:true});
    // Claiming a different, older device time must leave the current
    // world's marker in place, even if the older time beats its record.
    if(world&&world===homeWorld)write(rankedKey,world);
  }
  function keep(id,{mode,time},world){
    if(id){
      save(id,mode,time,true);
      assigned(mode,time,world);
    }else{
      const old=get(null,mode);
      if(!old||old.time>time||old.time===time&&world&&!old.world)
        write(key(null,mode),{time,pending:false,world});
    }
  }
  async function account(){
    return available?withDeadline(api.getPlayer()):null;
  }
  async function flush(id,mode){
    const k=key(id,mode);
    if(sending.has(k))return sending.get(k);
    if(!available||!id||!get(id,mode)?.pending)return;
    const task=(async()=>{
      let entry=get(id,mode);
      while(entry?.pending){
        if(api.player!==undefined&&api.player?.id!==id)return;
        const kept=await withDeadline(api.score(statKeys[mode],entry.time));
        if(!isTime(kept)||kept>entry.time+.005)throw Error('Time was not accepted');
        entry=save(id,mode,Math.min(kept,entry.time),false);
      }
    })().finally(()=>sending.delete(k));
    sending.set(k,task);
    return task;
  }
  async function record(route){
    const result=finishTime(route);
    if(!result)return;
    const world=stamp(route,result);
    if(world)homeWorld=world;
    const player=await account().catch(()=>null);
    keep(player?.id,result,world);
    // Connection failures leave a retryable receipt for that account.
    if(player?.id)await flush(player.id,result.mode).catch(()=>{});
  }
  async function restore(route){
    if(route.lab||route.preview||route.guest)return;
    const result=savedFinish(route),world=result&&stamp(route,result);
    homeWorld=world;
    const rows=receipts();
    let eligible=world&&world!==read(rankedKey);
    if(eligible&&known(rows,result.mode,result.time)){
      assigned(result.mode,result.time,world);
      eligible=false;
    }
    if(!eligible&&!rows.some(r=>r.entry?.pending))return;
    const id=(await account().catch(()=>null))?.id;
    if(eligible&&world!==read(rankedKey))keep(id,result,world);
    // A failed post can outlive the world or belong to a former guest.
    if(id)await Promise.all(Object.keys(statKeys).map(mode=>flush(id,mode).catch(()=>{})));
  }
  function recover(route){
    return restoring??=restore(route).catch(()=>{});
  }
  async function signIn(mode,offer){
    const player=await api.getPlayer({signIn:true,reason:'leaderboard'});
    const device=get(null,mode);
    if(player?.id&&device&&(offer===undefined||offer===device.time)){
      if(known(receipts(),mode,device.time))assigned(mode,device.time,device.world);
      else keep(player.id,{mode,time:device.time},device.world);
      await flush(player.id,mode).catch(()=>{});
    }
  }
  async function load(mode){
    await restoring;
    if(!available)return {offline:true,local:get(null,mode)};
    const stat=statKeys[mode];
    const [page,player]=await Promise.all([
      withDeadline(api.leaderboard(stat,{limit:50})).catch(()=>null),account()
    ]);
    const id=player?.id;
    if(id)await flush(id,mode).catch(()=>{});
    if(!Array.isArray(page?.entries))return {failed:true,id,local:get(id,mode)};
    const entries=page.entries.filter(e=>e?.player?.id&&isTime(e.value)&&Number.isInteger(e.rank)&&e.rank>0);
    let me=id&&entries.find(e=>e.player.id===id);
    if(id){
      if(!me&&page.total>entries.length){
        const around=await withDeadline(api.leaderboard(stat,{around:'me',limit:1})).catch(()=>null);
        me=around?.me;
      }
      if(isTime(me?.value))save(id,mode,me.value,false);
    }
    const local=get(id,mode);
    const updating=!!id&&!!local&&!local.pending&&(!me||local.time<me.value);
    // Standalone times and guest finishes may be all that survived a
    // restart. Offer those explicitly when there's no completed world.
    const device=id&&get(null,mode);
    const offer=device&&(!local||device.time<local.time)&&!known(receipts(),mode,device.time)?device.time:null;
    return {entries,id,local,updating,rank:me?.rank,total:page.total,offer};
  }
  return {record,recover,signIn,load,get};
}
