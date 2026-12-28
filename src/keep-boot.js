import {gather,worldKey} from './keep.js';

// The title needs to know if there is a world to continue. Everywhere
// but on Patch it knows at once, and opens in this same turn.
// Opened by its own address there is no page around it to ask.
const saves=globalThis.parent!==globalThis&&globalThis.patch?.has?.('local_saves')?globalThis.patch.localSaves:null;
function open(){globalThis.__cakeOpen()}
if(!saves)open();
else{
  let mine=null;
  try{mine=localStorage.getItem(worldKey)}catch{}
  let timer,active=true;
  const slow=new Promise(resolve=>{timer=setTimeout(()=>{active=false;resolve()},mine?1500:8000)});
  globalThis.__cakeDoor=Promise.race([gather(saves,undefined,()=>active).catch(()=>null),slow]).then(kept=>{
    clearTimeout(timer);
    // Without an answer, play on from this browser's own copy.
    globalThis.__cakeKept=kept||null;
    // Only stamp a world we know was already in this browser. A new
    // offline game must not silently displace an unseen saved world.
    globalThis.__cakeLocalFallback=!kept&&mine!==null;
    open();
  });
}
