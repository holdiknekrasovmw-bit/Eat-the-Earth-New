// This is an optional accelerator. A missing memory hint, a phone with
// many cores, and a desktop with few cores all need a bounded path.
export function compactCache(limited){
  return !!limited||!(globalThis.navigator?.hardwareConcurrency>=6);
}

export function streetBudget(compact){
  if(!compact)return {draw:512*1048576,storage:280*1048576,tiles:1536};
  const memory=globalThis.navigator?.deviceMemory;
  // Decoded arrays become the actual renderer buffers. Only one page
  // of temporary data is live while inflating into them. Limit stored
  // bytes separately to leave room for props and the last valid prefix.
  return memory>0&&memory<=2?
    {draw:96*1048576,storage:56*1048576,tiles:768}:
    {draw:240*1048576,storage:128*1048576,tiles:1920};
}

// Older WebKit has workers and IndexedDB but no requestIdleCallback.
// Keep the same readiness checks there and yield between small copies.
// On busy phones a frame may never have spare time, so bound starvation
// with occasional small slices instead of an unbounded synchronous copy.
export function background(task,compact){
  function slice(){
    const end=performance.now()+3;
    task({timeRemaining:()=>Math.max(0,end-performance.now())});
  }
  if(typeof requestIdleCallback==='undefined')return setTimeout(slice,48);
  if(!compact)return requestIdleCallback(task);
  return requestIdleCallback(deadline=>{
    if(deadline.didTimeout)slice();else task(deadline);
  },{timeout:64});
}
export function cancelBackground(handle){
  if(typeof cancelIdleCallback==='function')cancelIdleCallback(handle);
  else clearTimeout(handle);
}
