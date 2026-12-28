// A renderer kill can discard the entire page before Three reports device
// loss. A marker left over from a recent launch allows the next load in
// this tab to back off. Normal reloads/navigation run pagehide and clear it.
// Neither the world save nor the user's chosen graphics are changed.
const key='earth-cake.render-session.v1';
export function renderSession(host=window,now=Date.now()){
  let previous=0,retry=false;
  try{
    previous=Number(host.sessionStorage.getItem(key));
    host.sessionStorage.setItem(key,String(now));
  }catch{} // Embedded games may have storage disabled.
  function clear(){
    if(retry)return;
    try{
      if(host.sessionStorage.getItem(key)===String(now))host.sessionStorage.removeItem(key);
    }catch{}
  }
  function mark(){
    // An interrupted game can also be refreshed from the browser UI.
    // In that case pagehide must not erase the request for a safe start.
    try{
      host.sessionStorage.setItem(key,String(Date.now()));
      retry=true;
      return true;
    }catch{return false}
  }
  host.addEventListener('pagehide',clear,{once:true});
  return {
    recovering:previous>0&&now>=previous&&now-previous<120000,
    clear,mark,
    reload(){
      if(!mark()){
        const url=new URL(host.location.href);
        url.searchParams.set('safeGraphics','1');
        host.location.replace(url.href);
        return;
      }
      host.location.reload();
    }
  };
}

export function constrainedDevice(coarse,{deviceMemory,userAgent,maxTouchPoints}){
  // Phones and iPads can report a fine pointer when a mouse is attached.
  return coarse||(deviceMemory>0&&deviceMemory<=4)||/Android|iPhone|iPad|iPod/.test(userAgent)||
    (maxTouchPoints>1&&/Macintosh/.test(userAgent));
}

// A manual reload can retain the discarded scene until the replacement
// scene is nearly complete. At 3,000 cuts that overlaps hundreds of MiB.
// Only release owned mesh storage after the last save on a real departure.
// A hidden tab or a back-forward cache entry must remain playable.
export function discardScene(event,level){
  if(!event.isTrusted||event.persisted!==false||typeof ArrayBuffer.prototype.transfer!=='function'||
    !level.options.limited||!level.ready||level.party||level.intro?.playing||
    level.game.active||level.game.prep.pending)return false;
  function release(attribute){
    const data=attribute?.isInterleavedBufferAttribute?attribute.data:attribute;
    const buffer=data?.array?.buffer;
    // Several meshes may share the same buffer. Its length becomes zero
    // after the first transfer. Leave tiny and non-transferable views to GC.
    if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<4096)return;
    try{buffer.transfer(0)}catch{}
  }
  function discard(o){
    const g=o.geometry;
    if(!g)return;
    release(g.index);
    for(const key in g.attributes)release(g.attributes[key]);
  }
  level.scene.traverse(discard);
  level.options.hand.scene.traverse(discard);
  return true;
}
