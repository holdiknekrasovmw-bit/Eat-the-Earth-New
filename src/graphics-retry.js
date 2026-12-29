import {worldKey,stampKey,openLocal,readCopy,installCopy,copyValues} from './keep.js';
import {biteLog} from './bite-log.js';

// A graphics reload replaces the iframe. Keep a separate, tab-scoped
// copy for this handoff, including every page of a long game. Only pay
// for this on an explicit retry, never on the frame or scoop paths.
export function browserCopy(host=globalThis){
  const local=openLocal(host),tab=openLocal(host,'sessionStorage');
  if(!tab?.getItem(worldKey))return local;
  const saved=readCopy(tab);
  if(!saved)return local;
  if(!local)return tab;
  const at=Number(local.getItem(stampKey))||0,head=local.getItem(worldKey);
  // A newer committed run or an intentional reset in another tab wins.
  const newerReset=!head&&at>saved.at;
  const current=head&&at>=saved.at&&readCopy(local);
  if(!newerReset&&!current){
    if(!installCopy(local,copyValues(tab,saved.text),saved.at))return tab;
  }
  // Only discard the temporary pages after another complete copy exists.
  try{const log=biteLog(tab);log.read();log.clear();tab.removeItem(stampKey)}catch{}
  return local;
}

export async function protectReload(route,store,host=globalThis){
  if(route.lab||route.guest||!route.score.bites)return true;
  const tab=openLocal(host,'sessionStorage');
  const matches=copy=>copy&&copy.count===route.score.bites&&copy.cal===route.score.cal;
  let copy;
  try{
    // Never copy a stale tab on top of a newer run or a confirmed reset.
    if(store.failure==='conflict'||route.stale)return false;
    copy=readCopy(store);
    if(tab){
      if(matches(copy)){
        const values=copyValues(store,copy.text);
        if(installCopy(tab,values,store.stamp??copy.at)&&matches(readCopy(tab)))return true;
      }else{
        // Quota failure can leave the last earned scoop in memory only.
        const log=biteLog(tab);
        log.read();log.write(route.version,route.here);
        tab.setItem(stampKey,String(Math.max(Date.now(),(store.stamp??copy?.at??0)+1)));
        if(matches(readCopy(tab)))return true;
      }
    }
  }catch{} // A private browser may disable either store independently.
  try{
    if(matches(readCopy(openLocal(host))))return true;
    if(!store.settled||!matches(copy)||store.failure)return false;
    // Patch may be the only writable copy. Do not navigate away while
    // it is still writing the tail or the pages named by that tail.
    let timer;
    try{
      return await Promise.race([store.settled().then(()=>!store.failure),
        new Promise(resolve=>{timer=setTimeout(()=>resolve(false),3000)})]);
    }finally{clearTimeout(timer)}
  }catch{return false}
}
