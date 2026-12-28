// Co-op on Patch, where the page can't reach a server of its own. Patch's
// room passes on small messages: at most 16 KB each and 30 a second from
// one player. Anything beyond that, or sent while a connection is being
// restored, is dropped without a word. So every packet here travels in
// numbered pieces that are kept until the other side has confirmed them.
// Poses go by the fast lane instead, where a newer one replaces the last.
const encoder=new TextEncoder(),decoder=new TextDecoder();
const version=1,capacity=4;
const frameBytes=15000,laneBytes=1024;
const rate=24,burst=24,spare=5;        // messages a second, below Patch's 30
const gap=34,ackDelay=110,windowSize=36;
const patience=2600,longest=9000;      // before an unconfirmed piece goes again
const maxWaiting=64*1024*1024;
const hostLeft='The host left the room.';
const lost='The connection to the room was lost.';
const closedRoom='That room isn’t open. Check the code and try again.';
const noAnswer='The host didn’t answer. Try the room again.';
export const sameAccount='That’s your own room. Each player needs their own Patch account or browser.';
const reasons={room_not_found:closedRoom,bad_code:closedRoom,room_full:'That room already has four players.',
  room_needs_update:'Update the game to join this room.'};
const why=error=>reasons[error?.code]||'Could not reach the co-op server.';
const bytesOf=v=>encoder.encode(JSON.stringify(v)).length;

export function patchService(){
  const p=globalThis.patch;
  return p?.rooms&&typeof p.rooms.create==='function'&&(!p.has||p.has('rooms'))?p:null;
}

async function base64(bytes){
  let s='';
  for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));
  return btoa(s);
}
async function through(bytes,stream){
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
const canPack=()=>typeof CompressionStream==='function'&&typeof DecompressionStream==='function';
async function pack(json){
  return 'z'+await base64(await through(encoder.encode(json),new CompressionStream('deflate')));
}
async function unpack(text){
  const raw=atob(text),bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  return decoder.decode(await through(bytes,new DecompressionStream('deflate')));
}

// One ordered conversation with one player. `cut` hands out the next piece
// to put in a frame, `take` returns the complete lines a frame finished.
function conversation(){
  const lines=[],unsure=new Map(),early=new Map();
  let size=0,rest='',seq=0,expected=1,partial='',tries=0,again=[];
  return {
    lines,unsure,ackDue:0,
    get ack(){return expected-1},
    get waiting(){return size},
    get idle(){return !lines.length&&!rest&&!unsure.size},
    add(line){lines.push(line);size+=line.text?.length??line.size},
    // Unconfirmed pieces may have been lost with the connection.
    repeat(){again=[...unsure.keys()]},
    overdue(now){
      const first=unsure.values().next().value;
      if(!first||again.length||now-first.at<Math.min(longest,patience*2**tries))return false;
      tries++;this.repeat();return true;
    },
    get ready(){return again.length>0||unsure.size<windowSize&&(!!rest||lines[0]?.text!=null)},
    get bulky(){return again.length>0?unsure.get(again[0])?.text.length>4000:rest.length+(lines[0]?.text?.length||0)>4000},
    cut(room,now){
      while(again.length){
        const key=again[0],old=unsure.get(key);
        if(!old){again.shift();continue}
        if(bytesOf(old.text)>room)return null;
        again.shift();old.at=now;return [key,old.text];
      }
      if(unsure.size>=windowSize)return null;
      while(rest.length<room&&lines[0]?.text!=null)rest+=lines.shift().text+'\n';
      if(!rest)return null;
      let n=Math.min(rest.length,room);
      for(let k=0;k<6;k++){
        const bytes=bytesOf(rest.slice(0,n));
        if(bytes<=room)break;
        n=Math.floor(n*room/bytes*.96);
      }
      if(n<1)return null;
      const text=rest.slice(0,n);
      rest=rest.slice(n);size-=n;
      unsure.set(++seq,{text,at:now});
      return [seq,text];
    },
    confirm(n){
      for(const key of unsure.keys()){if(key>n)break;unsure.delete(key);tries=0}
    },
    take(n,text){
      const out=[];
      if(n>=expected&&n<expected+windowSize*2)early.set(n,text);
      while(early.has(expected)){
        partial+=early.get(expected);
        early.delete(expected++);
      }
      if(partial.includes('\n')){
        const list=partial.split('\n');
        partial=list.pop();
        out.push(...list);
      }
      return out;
    }
  };
}

// `nearby` is the same room for tabs of this browser. Patch counts those as
// one player and would let the second one take the first one's place.
export function patchRoom(code,events,{identity,validId,nearby}){
  const service=patchService(),hosting=code===null,id=identity();
  const members=new Map();   // wire id -> {player,talk,line}
  let room=null,host=hosting?id:null,hostPlayer=null,tabs=null,direct=null;
  let closed=false,draining=null,timer=0,asking=0,tokens=burst,filled=Date.now(),sentAt=0;
  let laneFailed=0,pose=null,poseAt=0,leaving=0,returning=false;
  const poses=new Map();
  const tabIds=()=>tabs?.members()||[];
  const roster=()=>[id,...members.keys(),...tabIds()];
  const playerOf=wire=>members.get(wire)?.player;
  const byPlayer=player=>[...members].find(([,m])=>m.player===player)?.[0];
  function refill(){
    const now=Date.now();
    tokens=Math.min(burst,tokens+Math.max(0,now-filled)*rate/1000);
    filled=now;return now;
  }
  function transmit(frame,to){
    if(!room||room.status&&room.status!=='connected')return false;
    try{room.send({earth:version,f:id,...frame},to?{to}:undefined)}catch{return false}
    tokens--;sentAt=Date.now();
    return true;
  }
  function plan(ms){
    if(closed)return;
    const at=Date.now()+ms;
    if(timer&&timer.at<=at)return;
    if(timer)clearTimeout(timer.id);
    timer={at,id:setTimeout(()=>{timer=0;flush()},ms)};
  }
  const connected=player=>{
    const p=room?.players.find(p=>p.id===player);
    return !!p&&p.connected!==false;
  };
  function flush(){
    if(closed||!room)return;
    if(room.status&&room.status!=='connected')return plan(700);
    const now=refill();
    if(now-sentAt<gap&&!draining?.now)return plan(gap-(now-sentAt));
    let wants=false,soon=Infinity;
    const list=[],texts=[],recipients=[];
    let space=frameBytes;
    // Short messages first, so a friend who is still loading the world
    // never holds up a bite for everyone else.
    const queue=[...members].filter(([,m])=>connected(m.player)).sort(([,a],[,b])=>a.talk.bulky-b.talk.bulky);
    for(const [wire,m] of queue){
      const {talk}=m;
      talk.overdue(now);
      if(talk.unsure.size)soon=Math.min(soon,1000);
      if(!talk.ready){
        if(talk.ackDue)soon=Math.min(soon,Math.max(0,talk.ackDue-now));
        continue;
      }
      wants=true;
      if(tokens<1||talk.bulky&&tokens<spare)continue;
      if(talk.bulky&&list.length)continue; // a frame of its own, to one player
      const piece=talk.cut(space-90,now);
      if(!piece)continue;
      let at=texts.indexOf(piece[1]);
      if(at<0){at=texts.push(piece[1])-1;space-=bytesOf(piece[1])+90}
      list.push([wire,talk.ack,piece[0],at]);talk.ackDue=0;
      recipients.push(m.player);
      if(space<400||piece[1].length>4000)break;
    }
    // Confirmations travel with other frames, or alone when it's quiet.
    if(tokens>=1)for(const [wire,m] of queue)if(m.talk.ackDue&&(list.length||m.talk.ackDue<=now)&&!list.some(l=>l[0]===wire)){
      list.push([wire,m.talk.ack]);m.talk.ackDue=0;recipients.push(m.player);
    }
    const slow=[];
    if((pose||poses.size)&&tokens>=spare&&now-poseAt>150){
      if(pose)slow.push([id,pose]);
      for(const p of poses)slow.push(p);
      pose=null;poses.clear();poseAt=now;
    }
    if(list.length||slow.length){
      const one=!slow.length&&new Set(recipients).size===1?recipients[0]:null;
      const frame={m:list,t:texts};
      if(slow.length&&bytesOf(slow)<frameBytes/2)frame.w=slow;
      if(!transmit(frame,one))for(const [wire] of list)members.get(wire)?.talk.repeat();
    }
    if(draining&&[...members.values()].every(m=>m.talk.idle||!connected(m.player)))return disconnect();
    if(wants||pose||poses.size)plan(tokens<1?1000/rate:gap);
    else if(soon<Infinity)plan(soon);
  }
  const hurry=()=>queueMicrotask(flush);
  function queue(m,entry){
    m.talk.add(entry);
    if(m.talk.waiting>maxWaiting){events.end('The connection is too slow to stay in this room.');return false}
    return true;
  }
  function entryFor(json){
    if(json.length<6000||!canPack())return {text:'p'+json};
    const entry={text:null,size:json.length};
    pack(json).catch(()=>'p'+json).then(text=>{entry.text=text;hurry()});
    return entry;
  }
  function announce(){
    if(!hosting)return;
    const line={text:'r'+JSON.stringify([roster(),Object.fromEntries([...members].map(([w,m])=>[w,m.player]))])};
    for(const m of members.values())queue(m,line);
    tabs?.announce();
    events.roster(roster());
    hurry();
  }
  function drop(wire,quiet){
    if(!members.delete(wire))return;
    poses.delete(wire);
    if(!quiet)announce();
  }
  function admit(from,m){
    const known=members.get(m.f);
    if(known)return known.player===from;
    if(!validId(m.f)||m.f===id)return false;
    // The same player again, after a reload.
    const before=byPlayer(from);
    if(before)drop(before,true);
    if(m.v!==version){transmit({k:'no',x:m.f,r:'Update the game to join this room.'},from);return false}
    if(roster().length>=capacity){transmit({k:'no',x:m.f,r:reasons.room_full},from);return false}
    const talk=conversation();
    members.set(m.f,{player:from,talk});
    talk.add({text:'w'+JSON.stringify({ids:roster()})});
    announce();
    return true;
  }
  // Unpacking takes a moment. Everything behind it waits its turn.
  let inbox=Promise.resolve(),busy=0;
  function deliver(wire,line){
    const act=text=>{
      if(closed)return;
      const kind=text[0],body=text.slice(1);
      if(kind==='p')return events.message(wire,JSON.parse(body));
      if(hosting){if(kind==='l')drop(wire);return}
      if(kind==='w'){
        clearInterval(asking);asking=0;
        host=wire;
        events.ready({id,code,ids:JSON.parse(body).ids});
      }else if(kind==='r'){
        const [ids,players]=JSON.parse(body);
        known=players;
        events.roster(ids);
      }else if(kind==='b')events.end(body||hostLeft);
    };
    if(line[0]!=='z'&&!busy)return act(line);
    busy++;
    inbox=inbox.then(async()=>{act(line[0]==='z'?'p'+await unpack(line.slice(1)):line)})
      .catch(()=>{if(!closed)events.end(lost)}).finally(()=>{busy--});
  }
  let known={};
  function receive(frame,from){
    if(closed||frame?.earth!==version||typeof frame.f!=='string')return;
    const wire=frame.f;
    if(frame.k==='join'){if(hosting)admit(from,frame);return}
    if(frame.k==='no'){
      if(!hosting&&frame.x===id&&(!host||host===wire))events.end(String(frame.r||lost));
      return;
    }
    if(!Array.isArray(frame.m)||!Array.isArray(frame.t))return;
    const mine=frame.m.find(l=>l[0]===id);
    if(!hosting&&mine&&!host&&!members.size&&mine[2]===1){
      members.set(wire,{player:from,talk:conversation()});
      hostPlayer=from;
    }
    const peer=members.get(wire);
    if(!peer||peer.player!==from){
      // This visitor lost their seat while they were away.
      if(hosting&&mine)transmit({k:'no',x:wire,r:lost},from);
      if(!peer&&!hosting)heardPoses(frame.w,wire,from);
      return;
    }
    if(mine){
      peer.talk.confirm(mine[1]);
      if(mine.length>2&&typeof frame.t[mine[3]]==='string'){
        if(!peer.talk.ackDue)peer.talk.ackDue=Date.now()+ackDelay;
        events.progress?.();
        for(const line of peer.talk.take(mine[2],frame.t[mine[3]])){
          if(closed)return;
          deliver(wire,line);
        }
      }
    }
    heardPoses(frame.w,wire,from);
    if(closed)return;
    // Timers in a hidden page may wait a second or more. Answer at once.
    if(globalThis.document?.hidden){if(peer.talk.ackDue)peer.talk.ackDue=1;flush()}
    else plan(peer.talk.ready||draining?0:ackDelay);
  }
  function heard(wire,json){
    if(closed||wire===id)return;
    let packet;
    try{packet=JSON.parse(json)}catch{return}
    if(hosting)events.message(wire,{type:'pose',id:wire,packet});
    else if(host)events.message(host,{type:'pose',id:wire,packet});
  }
  function heardPoses(list,wire,from){
    if(!Array.isArray(list))return;
    for(const row of list){
      const [who,json]=row||[];
      // Only the host speaks for someone else (a tab in its own browser).
      if(typeof json==='string'&&(who===wire?speaker(who,from):!hosting&&wire===host))heard(who,json);
    }
  }
  const speaker=(wire,player)=>hosting?playerOf(wire)===player:wire===host?player===hostPlayer:known[wire]===player;
  function streamed(bytes,from){
    if(closed||!from||bytes.length<14)return;
    let wire='';
    for(let i=0;i<12;i++)wire+=bytes[i].toString(16).padStart(2,'0');
    if(speaker(wire,from))heard(wire,decoder.decode(bytes.subarray(12)));
  }
  const prefix=Uint8Array.from(id.match(/../g),h=>parseInt(h,16));
  function sendPose(packet){
    const json=JSON.stringify(packet),body=encoder.encode(json);
    if(body.length+12<=laneBytes&&room&&typeof room.stream==='function'){
      const bytes=new Uint8Array(12+body.length);
      bytes.set(prefix);bytes.set(body,12);
      try{if(room.stream(bytes)!==false){laneFailed=0;return}}catch{}
      laneFailed||=Date.now();
      if(Date.now()-laneFailed<900)return;
    }
    // Without the fast lane, send a few a second between other messages.
    pose=json;plan(gap);
  }
  function resume(){
    for(const m of members.values())m.talk.repeat();
    hurry();
  }
  function listen(next){
    room=next;
    const on=(type,f)=>room.on(type,(...args)=>{if(!closed&&room===next)f(...args)});
    on('message',receive);
    on('stream',(bytes,from)=>streamed(bytes instanceof Uint8Array?bytes:new Uint8Array(bytes),from));
    on('status',s=>{if(s==='connected')resume()});
    on('error',()=>{});
    on('player',p=>{
      const wire=byPlayer(p.id);
      if(wire&&p.connected!==false){members.get(wire).talk.repeat();hurry()}
    });
    on('join',p=>{if(p.id===hostPlayer){clearTimeout(leaving);leaving=0;resume()}});
    on('leave',p=>{
      if(hosting){const wire=byPlayer(p.id);if(wire)drop(wire)}
      // The host may be taking the seat back from a second screen.
      else if(p.id===hostPlayer&&!leaving)leaving=setTimeout(()=>events.end(hostLeft),4500);
    });
    on('close',({code:reason}={})=>{
      if(hosting&&reason==='joined_again'&&!returning)return takeBack();
      events.end(lost);
    });
  }
  // The host's own account opened the invite somewhere else. That screen
  // leaves again by itself. Return to the friends who are still here.
  async function takeBack(){
    returning=true;
    for(const wait of [900,1500,2500]){
      await new Promise(r=>setTimeout(r,wait));
      if(closed)return;
      try{
        const next=await service.rooms.join(code);
        if(closed)return next.leave();
        listen(next);returning=false;
        const here=new Set(next.players.map(p=>p.id));
        for(const [wire,m] of [...members])if(!here.has(m.player))drop(wire,true);
        announce();resume();
        return;
      }catch{}
    }
    events.end(lost);
  }
  async function create(){
    const made=await service.rooms.create({max:capacity,keep:2});
    if(closed)return made.leave();
    code=String(made.code).toUpperCase();
    listen(made);
    try{made.setData({earth:version,owner:made.me.id})}catch{}
    remember(code);
    tabs=nearby?.host(code,id,{message:events.message,end(){},ready(){},
      roster(){events.roster(roster());announcePatch()}},()=>[...members.keys()]);
    events.ready({id,code,ids:[id]});
  }
  function announcePatch(){
    const line={text:'r'+JSON.stringify([roster(),Object.fromEntries([...members].map(([w,m])=>[w,m.player]))])};
    for(const m of members.values())queue(m,line);
    hurry();
  }
  async function join(){
    // A tab in the host's own browser goes straight to the host's tab.
    if(nearby){
      direct=await nearby.join(code,events);
      if(closed)return direct?.close();
      if(direct)return;
    }
    const joined=await service.rooms.join(code);
    if(closed)return joined.leave();
    const owner=joined.data?.owner;
    const mine=owner&&owner===joined.me.id;
    if(mine||!joined.players.some(p=>p.id!==joined.me.id)||owner&&!joined.players.some(p=>p.id===owner)){
      joined.leave();
      return events.end(mine?sameAccount:closedRoom);
    }
    listen(joined);
    let asked=0;
    const ask=()=>{
      if(host||closed)return;
      if(++asked>9)return events.end(noAnswer);
      refill();transmit({k:'join',v:version},owner);
    };
    ask();asking=setInterval(ask,1500);
  }
  (hosting?create():join()).catch(error=>{if(!closed)events.end(why(error))});
  function disconnect(){
    if(closed)return;
    closed=true;
    globalThis.removeEventListener?.('pagehide',disconnect);
    clearTimeout(timer.id);clearInterval(asking);clearTimeout(leaving);clearTimeout(draining?.limit);
    try{room?.leave()}catch{}
  }
  return {
    get known(){return known},
    // Patch copies the link itself: a game's frame has no clipboard.
    async share(){
      const answer=await (room||service.rooms).invite?.();
      return answer||null;
    },
    send(json,to,data){
      if(closed||draining)return false;
      if(direct)return direct.send(json,to);
      const moving=data?.type==='pose'&&(to===null||!hosting);
      if(hosting){
        if(to!==null&&tabIds().includes(to))return tabs.send(json,to);
        if(to===null&&tabIds().length)tabs.send(json,null);
        if(moving&&data.id!==id){
          // Friends on Patch already hear each other directly.
          if(!members.has(data.id)&&members.size){poses.set(data.id,JSON.stringify(data.packet));plan(gap)}
          return true;
        }
      }
      if(moving){if(members.size)sendPose(data.packet);return true}
      const list=to===null?[...members.values()]:[members.get(to)].filter(Boolean);
      if(to!==null&&!list.length)return false;
      const entry=entryFor(json);
      for(const m of list)if(!queue(m,entry))return false;
      if(entry.text)hurry();
      return true;
    },
    close(graceful,instant){
      if(closed||draining&&!instant)return;
      tabs?.close();tabs=null;
      if(direct){closed=true;return direct.close(graceful)}
      if(!graceful||!room||!members.size)return disconnect();
      // A final swallow followed by Leave still belongs to this room.
      for(const m of members.values())queue(m,{text:hosting?'b'+hostLeft:'l'});
      draining={now:!!instant,limit:setTimeout(disconnect,2500)};
      // Leaving the page now must not leave a player behind in the room.
      globalThis.addEventListener?.('pagehide',disconnect);
      tokens=Math.max(tokens,2);
      flush();
      // A guest who reloads is offered this room again. Patch frees the old
      // seat by itself once the page has gone.
      if(instant==='gone'&&!hosting){closed=true;clearTimeout(timer.id);clearTimeout(draining.limit)}
      else if(instant)disconnect();
    }
  };
}

// Patch hands a reloaded page the room it was in. A host's old room ends
// with the page, so only offer a room that belongs to someone else.
const hostKey='earth-cake.hosting';
function remember(code){try{sessionStorage.setItem(hostKey,code)}catch{}}
export async function launchRoom(){
  try{
    const code=(await patchService()?.getLaunch?.())?.room;
    if(!code)return '';
    let own;
    try{own=sessionStorage.getItem(hostKey)}catch{}
    return own===code?'':String(code).toUpperCase();
  }catch{return ''}
}
