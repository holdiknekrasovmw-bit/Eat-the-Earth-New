// The HUD, preview controls and first-person bindings are mounted before
// the saved world is ready. Capture at the window so none sees an early
// event, even when the target is a button behind the loading artwork.
// An early title passes its own check, so its buttons work during loading.
export function lockLoadingInput(target=window,allow=null){
  const listeners=new AbortController();
  const keys=new Set(),pointers=new Set();
  let loading=true,clickPending=false;
  function clear(){
    if(!loading&&!keys.size&&!pointers.size&&!clickPending)listeners.abort();
  }
  function guard(e){
    if(allow?.(e))return;
    const {type,code,pointerId}=e;
    if(type==='keydown'||type==='keyup'){
      const key=code||e.key;
      if(!loading){
        if(!keys.has(key))return;
        // Focus may have changed before keyup. A fresh press is safe.
        if(type==='keydown'&&!e.repeat){keys.delete(key);clear();return}
      }
      if(type==='keydown')keys.add(key);else keys.delete(key);
      // Stop game shortcuts without cancelling browser shortcuts.
      if(!e.metaKey&&!e.ctrlKey&&!e.altKey&&
        (code==='Space'||code==='Enter'||code==='NumpadEnter'||code==='Tab'))e.preventDefault();
    }else if(type==='pointerdown'){
      if(!loading){pointers.delete(pointerId);clickPending=false;clear();return}
      pointers.add(pointerId);
      if(e.button===0)e.preventDefault();
    }else if(type==='pointerup'||type==='pointercancel'){
      const held=pointers.delete(pointerId);
      if(!loading&&!held)return;
      // A click can follow pointerup even if pointerdown was cancelled.
      if(held&&type==='pointerup'){
        clickPending=true;
        setTimeout(()=>{clickPending=false;clear()},0);
      }
    }else{
      if(!loading&&!(type==='click'&&clickPending&&e.detail)&&
        !(type==='pointermove'&&pointers.has(pointerId)))return;
      if(type==='click'||type==='submit'||type==='beforeinput')e.preventDefault();
    }
    e.stopImmediatePropagation();
    clear();
  }
  const opts={capture:true,signal:listeners.signal};
  for(const name of ['keydown','keyup','pointerdown','pointermove','pointerup','pointercancel',
    'mousemove','click','wheel','submit','beforeinput','paste','change'])target.addEventListener(name,guard,opts);
  target.addEventListener('blur',()=>{
    keys.clear();pointers.clear();clickPending=false;clear();
  },{signal:listeners.signal});
  return ()=>{loading=false;clear()};
}

export async function dismissOpening(opening,instant){
  if(!instant){
    opening.classList.add('out');
    // Track the actual CSS fade. Reduced motion and non-animated views
    // can release the controls immediately without a fixed timer.
    const fade=opening.getAnimations?.().find(a=>a.transitionProperty==='opacity');
    if(fade)await fade.finished.catch(()=>{});
  }
  opening.remove();
}

// A loaded pipeline is required for a complete picture. A readback of
// the queue's completion time is not. Submissions on that queue already
// execute in order, even when a mobile browser delays the notification.
export async function finishUploads(queue,limited,ms=220){
  if(!queue)return;
  const fence=queue.onSubmittedWorkDone();
  if(!limited)return fence;
  let timer;
  try{
    await Promise.race([fence,new Promise(resolve=>{timer=setTimeout(resolve,ms)})]);
  }finally{clearTimeout(timer)}
}

// Let a player retry a genuinely stalled start. Never force a reload,
// count background time, or interrupt a long but progressing load.
export function watchStartup(show,doc=document,ms=12000){
  let timer,closed=false,offered=false;
  function pulse(){
    if(closed)return;
    clearTimeout(timer);
    if(offered){offered=false;show(false)}
    if(!doc.hidden)timer=setTimeout(()=>{
      if(closed||doc.hidden)return;
      offered=true;show(true);
    },ms);
  }
  function stop(){
    closed=true;clearTimeout(timer);
    doc.removeEventListener('visibilitychange',pulse);
    if(offered){offered=false;show(false)}
  }
  doc.addEventListener('visibilitychange',pulse);
  pulse();
  return {pulse,stop};
}
