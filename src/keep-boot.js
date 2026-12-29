import {gather,worldKey,readCopy,openLocal} from './keep.js';
import {browserCopy} from './graphics-retry.js';

// A standalone page opens synchronously. On Patch, wait for the slot
// before offering Play: failure to read it is not an empty save.
const saves=globalThis.parent!==globalThis&&globalThis.patch?.has?.('local_saves')?globalThis.patch.localSaves:null;
const local=browserCopy();
try{globalThis.__cakeTabSave=!!local&&local===globalThis.sessionStorage}catch{}
const mine=local?.getItem(worldKey);
function open(){globalThis.__cakeOpen()}
if(!saves&&(!mine||readCopy(local)))open();
else globalThis.__cakeDoor=new Promise((resolve,reject)=>{
  let timer,active=true,notice;
  function start(kept){
    if(!active)return;
    active=false;
    clearTimeout(timer);
    notice?.remove();
    if(kept)kept.tab=openLocal(globalThis,'sessionStorage');
    globalThis.__cakeKept=kept||null;
    globalThis.__cakeLocalFallback=!kept&&!!mine;
    try{open();resolve()}catch(error){reject(error)}
  }
  function fallback(){
    if(!active)return;
    if(readCopy(local))return start(null);
    if(notice)return;
    // A slow read can still finish. Let the player retry, or explicitly
    // run without saving. Neither path can overwrite an unseen world.
    notice=document.createElement('dialog');
    notice.id='saveRetry';
    notice.style.cssText='background:#271924;color:#fff4d8;border:0;border-radius:24px;text-align:center;padding:2rem;max-width:min(25rem,85vw);font:600 20px Outfit,sans-serif';
    notice.textContent='Couldn’t load your save. Try again to keep your progress.';
    notice.oncancel=e=>e.preventDefault();
    function button(text,action){
      const b=document.createElement('button');
      b.style.cssText='display:block;margin:1rem auto 0;padding:.65rem 1.2rem;color:#30202b;background:#ffeab8;border:0;border-radius:2rem;font:inherit;cursor:pointer';
      b.textContent=text;b.onclick=action;notice.appendChild(b);
    }
    button('Retry loading save',()=>location.reload());
    button('Play without saving',()=>{globalThis.__cakeWithoutSave=true;start(null)});
    document.body.appendChild(notice);notice.showModal();
  }
  if(!saves)return fallback();
  timer=setTimeout(fallback,mine?1500:8000);
  gather(saves,local,()=>active).then(start,fallback);
});
