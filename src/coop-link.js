import {patchRoom,patchService} from './coop-patch.js';

// The downloaded game can play across tabs without opening a network
// connection. When served, the same protocol links devices in one room.
// On Patch it runs over Patch's own rooms, see coop-patch.js.
// IDs last one visit. Only a host receives guest input or relays state.
const capacity=4,limit=16*1024*1024;
const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const random=n=>crypto.getRandomValues(new Uint8Array(n));
const identity=()=>Array.from(random(12),v=>v.toString(16).padStart(2,'0')).join('');
const newCode=()=>Array.from(random(6),v=>alphabet[v&31]).join('');
const encoder=new TextEncoder();
const hostLeft='The host left the room.';
const lost='The connection to the room was lost.';
const serverNeeded='Open the game from its co-op server to play together.';
const codePattern=/^[A-Z0-9]{6}$/;
const validId=s=>typeof s==='string'&&/^[a-f0-9]{24}$/.test(s);
const validIds=ids=>Array.isArray(ids)&&ids.length>0&&ids.length<=capacity&&
  ids.every(validId)&&new Set(ids).size===ids.length;

export function roomMode(){
  if(patchService())return 'patch';
  return /^https?:$/.test(globalThis.location?.protocol)?'network':'local';
}
export function roomSupported(){
  if(roomMode()==='patch')return !!globalThis.crypto?.getRandomValues;
  return roomMode()==='local'?typeof BroadcastChannel==='function'&&!!globalThis.crypto?.getRandomValues:
    typeof fetch==='function'&&typeof ReadableStream==='function'&&typeof AbortController==='function';
}

// An initial roster is returned and also delivered after the caller's
// await. Further rosters and game packets are delivered in wire order.
// close() is voluntary. onClose signals a host exit or a lost connection.
export function openRoom({code=null,onMessage,onPeers,onClose,onProgress,signal}={}){
  return new Promise((resolve,reject)=>{
    if(!roomSupported())return reject(Error('This browser cannot open co-op rooms.'));
    if(code!==null){
      code=String(code).replace(/[\s-]/g,'').toUpperCase();
      if(!codePattern.test(code))return reject(Error('Enter the six-character room code.'));
    }
    let id,host,ids=[],wire,closed=false,invite=null;
    const mode=roomMode();
    const link={
      get id(){return id},get code(){return code},get host(){return host},
      get ids(){return ids.slice()},get invite(){return invite},
      send(data,to=null){
        if(!id||closed||to===id||to!==null&&!ids.includes(to))return false;
        if(id!==host){
          if(to!==null&&to!==host)return false;
          to=host;
        }
        let json;
        try{json=JSON.stringify(data)}catch{return false}
        if(!json||json.length>limit||json.length>limit/3&&encoder.encode(json).length>limit)return false;
        return wire.send(json,to,data);
      },
      // Only Patch can copy its own invite. Elsewhere there is a plain link.
      get share(){return wire?.share},
      close(){finish(null)}
    };
    const leave=event=>finish(null,event?.type==='pagehide'&&(event.persisted?'asleep':'gone'));
    const expires=setTimeout(()=>finish(mode==='local'?
      'No host answered. Check the room code and open both tabs in the same browser.':
      'Could not reach the co-op server.'),mode==='local'?6000:mode==='patch'?25000:15000);
    function finish(reason,instant){
      if(closed)return;
      closed=true;
      clearTimeout(expires);
      signal?.removeEventListener('abort',leave);
      globalThis.removeEventListener?.('pagehide',leave);
      wire?.close(!reason,instant);
      if(!id)reject(Error(reason||'Room closed.'));
      else if(reason)onClose?.(reason);
    }
    function peers(){onPeers?.({host,ids:ids.slice()})}
    const events={
      ready(welcome){
        if(closed||id)return;
        if(!validIds(welcome.ids)||!welcome.ids.includes(welcome.id)||!codePattern.test(welcome.code)||
           (code===null?welcome.ids[0]!==welcome.id:welcome.code!==code))return finish(lost);
        id=welcome.id;ids=welcome.ids;host=ids[0];code=welcome.code;
        if(mode==='network'){
          // Share the room alone, never test flags or a local file path.
          const url=new URL(location.href);
          if((url.hostname==='127.0.0.1'||url.hostname==='localhost')&&/^\d{1,3}(\.\d{1,3}){3}$/.test(welcome.lan))
            url.hostname=welcome.lan;
          url.username=url.password=url.hash='';
          url.search='?room='+code;
          invite=url.href;
        }
        clearTimeout(expires);
        resolve(link);
        queueMicrotask(()=>{if(!closed)peers()});
      },
      roster(next){queueMicrotask(()=>{
        if(closed||!id)return;
        if(!validIds(next)||next[0]!==host||!next.includes(id))return finish(hostLeft);
        if(next.length===ids.length&&next.every((p,i)=>ids[i]===p))return;
        ids=next;peers();
      })},
      message(from,data){queueMicrotask(()=>{
        if(closed||from===id||!ids.includes(from)||from!==host&&id!==host)return;
        onMessage?.(from,data);
      })},
      progress(){if(!closed)onProgress?.()},
      end(reason){queueMicrotask(()=>finish(reason||lost))}
    };
    if(signal?.aborted)return leave();
    signal?.addEventListener('abort',leave,{once:true});
    globalThis.addEventListener?.('pagehide',leave,{once:true});
    queueMicrotask(()=>{
      if(closed)return;
      try{wire=mode==='patch'?patchRoom(code,events,{identity,validId,nearby:typeof BroadcastChannel==='function'?nearby:null}):
        mode==='local'?localRoom(code,events):networkRoom(code,events)}
      catch{finish('This browser cannot open co-op rooms.')}
    });
  });
}

// Tabs of one browser count as a single player on Patch. The host's page
// also answers them here, in the same room and under the same code.
const nearby={
  host:(code,id,events,others)=>localRoom(code,events,{id,others}),
  join(code,events){
    return new Promise(resolve=>{
      let found=false;
      const wire=localRoom(code,{...events,
        ready(m){found=true;clearTimeout(wait);resolve(wire);events.ready(m)},
        end(reason){if(found)events.end(reason);else if(reason!==lost){found=true;clearTimeout(wait);resolve(wire);events.end(reason)}}
      });
      const wait=setTimeout(()=>{if(!found){found=true;wire.close();resolve(null)}},450);
    });
  }
};

function localRoom(code,events,owner=null){
  const creating=code===null||!!owner,id=owner?.id||identity(),members=new Map();
  const hidden=()=>!!globalThis.document?.hidden;
  const channelName=key=>'earth-cake.room.v1.'+key;
  let host=creating?id:null,channel,timer,unlock,closed=false,lastPulse=Date.now();
  const others=()=>owner?.others()||[];
  const roster=()=>[id,...others(),...members.keys()];
  function post(kind,to,body){
    channel.postMessage({kind,from:id,to,host,body,hidden:hidden()});
  }
  function announce(quiet){
    const list=roster();
    post('roster',null,list);
    if(quiet!==true)events.roster(list);
  }
  function pulse(){
    // Background tabs may only get a timer once a minute. The visible
    // peer can still wake them with a ping between those timer ticks.
    if(closed||!channel||!host)return;
    const now=Date.now();
    // On waking from sleep, first check whether the others are awake.
    if(now-lastPulse>(hidden()?125000:20000))for(const peer of members.values())peer.last=now;
    lastPulse=now;
    let changed=false;
    for(const [key,peer] of members){
      if(now-peer.last>(peer.hidden?180000:24000)){
        if(!creating)return events.end(lost);
        post('bye',key,lost);
        members.delete(key);changed=true;
      }
    }
    if(changed)announce();
    post('pulse',creating?null:host);
  }
  function receive({data:m}){
    if(closed||!m||!validId(m.from)||m.from===id||m.to&&m.to!==id)return;
    const {kind,from,body}=m;
    const live={last:Date.now(),hidden:m.hidden};
    if(creating){
      if(kind==='join'){
        if(!members.has(from)&&members.size+others().length>=capacity-1)return post('bye',from,'That room already has four players.');
        members.set(from,live);
        post('ready',from,roster());
        announce();
        return;
      }
      if(!members.has(from)||m.host&&m.host!==host)return;
      if(kind==='leave'){
        members.delete(from);announce();
        return;
      }
    }else{
      if(!host){
        if(m.to!==id)return;
        if(kind==='bye')return events.end(body);
        if(kind!=='ready'||from!==m.host)return;
        host=from;
        members.set(host,live);
        events.ready({id,code,ids:body});
        return;
      }
      if(from!==host)return;
      if(kind==='bye')return events.end(body);
      if(kind==='roster')events.roster(body);
    }
    members.set(from,live);
    if(kind==='pulse')post('pong',from);
    if(kind==='packet')events.message(from,body);
  }
  function start(){
    if(closed)return;
    channel=new BroadcastChannel(channelName(code));
    channel.onmessage=receive;
    channel.onmessageerror=()=>events.end(lost);
    timer=setInterval(pulse,4500);
    globalThis.document?.addEventListener('visibilitychange',pulse);
    if(creating)events.ready({id,code,ids:[id]});
    else post('join');
  }
  function claim(){
    code=newCode();
    // File origins with Web Locks can reserve a code for its full life.
    // No lock request is needed for joining a room.
    const locks=globalThis.navigator?.locks;
    if(!locks)return start();
    locks.request(channelName(code),{ifAvailable:true},lock=>{
      if(closed)return;
      if(!lock)return claim();
      const held=new Promise(release=>{unlock=release});
      start();
      return held;
    }).catch(()=>{if(!channel&&!closed)start()});
  }
  if(owner||!creating)start();else claim();
  return {
    members:()=>[...members.keys()],
    announce:()=>announce(true),
    send(json,to){
      if(closed)return false;
      post('packet',to,JSON.parse(json));
      return true;
    },
    close(){
      closed=true;
      clearInterval(timer);
      globalThis.document?.removeEventListener('visibilitychange',pulse);
      if(channel){
        if(creating)post('bye',null,hostLeft);
        else post('leave',host);
        channel.close();
      }
      unlock?.();
    }
  };
}

// One streamed response carries all incoming traffic. Outgoing messages
// batch in a single ordered queue, so rapid position updates cannot
// overtake a snapshot, rollback or swallow on a second HTTP connection.
function networkRoom(code,events){
  const control=new AbortController();
  const waiting=[];
  let token,timer,sending=false,seq=0,total=0,closed=false,draining=false,drainTimeout,visibility=false;
  let lastWrite=Date.now(),lastRead=lastWrite;
  const post=(path,body,leaving=false)=>fetch('/_earth/'+path,{
    method:'POST',mode:'same-origin',credentials:'omit',cache:'no-store',redirect:'error',
    signal:leaving?undefined:control.signal,keepalive:leaving,
    headers:{'Content-Type':'application/json',...(token?{'X-Earth-Session':token}:{})},body
  });
  function flush(){
    if(sending||closed||!token)return;
    const batch=[];
    let bytes=0;
    while(waiting.length&&batch.length<128&&bytes+waiting[0].size<=limit+128){
      const {line,size}=waiting.shift();bytes+=size;
      batch.push(line);
    }
    total-=bytes;
    lastWrite=Date.now();sending=true;visibility=false;
    const body='['+(++seq)+','+!!document.hidden+',['+batch.join(',')+']]';
    post('send',body).then(res=>{
      if(!res.ok)throw Error();
      sending=false;
      if(waiting.length||visibility)flush();
      else if(draining)disconnect();
    }).catch(()=>{if(draining)disconnect();else events.end(lost)});
  }
  function pulse(){
    if(Date.now()-lastRead>(document.hidden?180000:60000))return events.end(lost);
    if(Date.now()-lastWrite>8000)flush();
  }
  function changed(){
    visibility=true;
    flush();
  }
  function disconnect(){
    if(closed)return;
    closed=true;
    clearTimeout(drainTimeout);
    if(token)post('leave','{}',true).catch(()=>{});
    control.abort();
    waiting.length=0;
  }
  async function connect(){
    const response=await post('room',JSON.stringify({code,version:1,hidden:!!document.hidden}));
    if(!response.ok||!response.headers.get('Content-Type')?.startsWith('application/x-ndjson'))
      return events.end(serverNeeded);
    const reader=response.body.getReader(),decoder=new TextDecoder();
    let pieces=[],count=0;
    while(!closed){
      const {done,value}=await reader.read();
      if(closed||done)break;
      lastRead=Date.now();
      let from=0;
      for(;;){
        const next=value.indexOf(10,from);
        const part=value.subarray(from,next<0?value.length:next);
        count+=part.length;
        if(count>limit+1024)return events.end(lost);
        pieces.push(decoder.decode(part,{stream:next<0}));
        if(next<0)break;
        const row=pieces.join('');
        pieces=[];count=0;from=next+1;
        if(!row)continue;
        const m=JSON.parse(row);
        if(m.kind==='bye')return events.end(m.reason);
        if(!token){
          if(m.kind!=='ready'||!m.token)return events.end(lost);
          token=m.token;
          events.ready(m);
          timer=setInterval(pulse,4500);
          document.addEventListener('visibilitychange',changed);
        }else if(m.kind==='roster')events.roster(m.ids);
        else if(m.kind==='packet')events.message(m.from,m.body);
      }
    }
    if(!closed)events.end(lost);
  }
  connect().catch(()=>{if(!closed)events.end(token?lost:serverNeeded)});
  return {
    send(json,to){
      if(closed)return false;
      const line='['+JSON.stringify(to)+','+json+']';
      const size=(line.length<4096?line.length*3:encoder.encode(line).length)+1;
      if(total+size>4*limit||waiting.length>=2048){
        events.end('The connection is too slow to stay in this room.');
        return false;
      }
      waiting.push({line,size});total+=size;
      if(!sending&&waiting.length===1)queueMicrotask(flush);
      return true;
    },
    close(graceful){
      clearInterval(timer);
      document.removeEventListener('visibilitychange',changed);
      if(!graceful||!token||!sending&&!waiting.length)return disconnect();
      // A final swallow immediately followed by Leave still belongs to
      // the old room. Finish those writes before ending our feed.
      draining=true;
      drainTimeout=setTimeout(disconnect,3000);
      if(!sending)flush();
    }
  };
}
