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

export function withDeadline(task,ms=8500){
  let timer;
  return Promise.race([task,new Promise((_,fail)=>{
    timer=setTimeout(()=>fail(Error('Leaderboard timed out')),ms);
  })]).finally(()=>clearTimeout(timer));
}

// One receipt per mode and account, outside the replaceable world save.
// Patch keeps the minimum, so a retry after a lost response is harmless.
export function finishTimes(api=globalThis.patch,disk=store){
  const memory=new Map(),sending=new Map(),unclaimed=new Map();
  const available=!!(api?.leaderboard&&api?.score&&api?.getPlayer);
  const key=(id,mode)=>'earth-cake.time.v1.'+(id?'player.'+id:'device')+'.'+mode;
  function get(id,mode){
    const k=key(id,mode);
    let v=memory.get(k);
    try{
      const stored=JSON.parse(disk.getItem(k));
      if(isTime(stored?.time)&&(!v||stored.time<v.time||stored.time===v.time&&!stored.pending))v=stored;
    }catch{}
    return v;
  }
  function save(id,mode,time,pending){
    const old=get(id,mode);
    if(old&&(old.time<time||old.time===time&&!old.pending))return old;
    const k=key(id,mode),entry={time,pending};
    memory.set(k,entry);
    try{disk.setItem(k,JSON.stringify(entry))}catch{}
    return entry;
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
    const {mode,time}=result;
    const player=await account().catch(()=>null);
    save(player?.id,mode,time,!!player?.id);
    if(!player?.id){
      unclaimed.set(mode,Math.min(time,unclaimed.get(mode)??Infinity));
      return;
    }
    // Connection failures leave a retryable receipt for that account.
    await flush(player.id,mode).catch(()=>{});
  }
  async function signIn(mode){
    const player=await api.getPlayer({signIn:true,reason:'leaderboard'});
    if(player?.id&&unclaimed.has(mode)){
      save(player.id,mode,unclaimed.get(mode),true);
      unclaimed.delete(mode);
      await flush(player.id,mode).catch(()=>{});
    }
  }
  async function load(mode){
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
    return {entries,id,local,updating,rank:me?.rank,total:page.total};
  }
  return {record,signIn,load,get};
}
