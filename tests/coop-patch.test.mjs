import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {setTimeout as pause} from 'node:timers/promises';
import {openRoom,roomMode} from '../src/coop-link.js';

// A stand-in for Patch's rooms with its published limits: 16 KB a message,
// 30 a second from each player with bursts of 60, and whatever is sent
// over that or during a reconnect disappears.
function service({lane=true,delay=4}={}){
  const rooms=new Map(),stats={dropped:0,sent:0,largest:0,streams:0};
  let n=0;
  function client(player){
    let current=null;
    function enter(room){
      const listeners=new Map(),seat={player,listeners,status:'connected',tokens:60,at:Date.now()};
      const emit=seat.emit=(type,...a)=>{for(const f of listeners.get(type)||[])f(...a)};
      const old=room.seats.get(player);
      if(old){old.status='closed';room.seats.delete(player);queueMicrotask(()=>old.emit('close',{code:'joined_again'}))}
      else if(room.seats.size>=room.max)throw Object.assign(Error(),{code:'room_full'});
      room.seats.set(player,seat);
      const info=p=>({id:p,connected:room.seats.get(p)?.status==='connected'});
      const others=f=>{for(const s of room.seats.values())if(s!==seat)f(s)};
      others(s=>setTimeout(()=>s.emit(old?'player':'join',info(player)),delay));
      const live=()=>room.seats.get(player)===seat;
      seat.offline=()=>{seat.status='reconnecting';emit('status','reconnecting');others(s=>s.emit('player',info(player)))};
      seat.online=()=>{seat.dead=false;seat.status='connected';emit('status','connected');others(s=>s.emit('player',info(player)))};
      seat.vanish=()=>{room.seats.delete(player);others(s=>s.emit('leave',{id:player}))};
      const api={code:room.code,get me(){return {id:player}},get players(){return [...room.seats.keys()].map(info)},
        get data(){return room.data},get status(){return seat.status},
        setData(d){room.data=d},
        on(type,f){if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(f)},
        send(message,{to=null}={}){
          const text=JSON.stringify({t:'send',d:message,to});
          stats.largest=Math.max(stats.largest,Buffer.byteLength(text));
          if(Buffer.byteLength(text)>16384)throw Object.assign(Error(),{code:'too_big'});
          const now=Date.now();
          seat.tokens=Math.min(60,seat.tokens+(now-seat.at)*.03);seat.at=now;
          if(seat.status!=='connected'||seat.dead||!live()){stats.dropped++;return}
          if(seat.tokens<1){stats.dropped++;emit('error',{code:'too_fast'});return}
          seat.tokens--;stats.sent++;
          others(s=>{
            if(to&&s.player!==to)return;
            if(s.status!=='connected'||s.dead){stats.dropped++;return}
            const copy=JSON.parse(text).d;
            setTimeout(()=>{if(room.seats.get(s.player)===s&&s.status==='connected')s.emit('message',copy,player,now)},delay);
          });
        },
        ...(lane?{stream(bytes){
          assert(bytes.length<=1024);
          if(seat.status!=='connected')return false;
          stats.streams++;const copy=bytes.slice();
          others(s=>setTimeout(()=>s.emit('stream',copy,player),1));return true;
        }}:{}),
        async invite(){return {link:'https://patch.gg/play/x/y?room='+room.code,copied:true}},
        leave(){if(!live())return;seat.status='closed';seat.vanish();emit('close',{code:'left'})}
      };
      current={api,seat,room};
      return api;
    }
    return {
      get seat(){return current.seat},
      has:f=>f==='rooms'||f==='fast_lane'&&lane,
      rooms:{
        async create(o){
          await pause(2);
          const room={code:'ROOM'+String(++n).padStart(2,'0'),max:o.max,seats:new Map(),data:null};
          rooms.set(room.code,room);return enter(room);
        },
        async join(code){
          await pause(2);
          const room=rooms.get(code);
          if(!room)throw Object.assign(Error(),{code:'room_not_found'});
          return enter(room);
        }
      }
    };
  }
  return {client,rooms,stats};
}
async function until(f,reason,ms=20000){
  const stop=Date.now()+ms;
  while(!f()){assert(Date.now()<stop,reason);await pause(5)}
}
// Each player has a browser of their own. Only one test uses shared tabs.
const Channel=globalThis.BroadcastChannel;
function setup(t,options,{tabs=false}={}){
  const s=service(options);
  if(!tabs)globalThis.BroadcastChannel=undefined;
  t.after(()=>{delete globalThis.patch;globalThis.BroadcastChannel=Channel});
  async function connect(player,code=null){
    const client=s.client(player);
    globalThis.patch=client;
    assert.equal(roomMode(),'patch');
    const state={client,messages:[],rosters:[],reasons:[]};
    state.link=await openRoom({code,onMessage:(from,m)=>state.messages.push([from,m]),
      onPeers:({ids})=>state.rosters.push(ids),onClose:r=>state.reasons.push(r)});
    t.after(()=>state.link.close());
    return state;
  }
  return {...s,connect};
}
const bodies=p=>p.messages.filter(([,m])=>m?.type!=='pose').map(m=>m[1]);

test('Patch rooms seat four players and keep the host in charge',async t=>{
  const {connect,stats}=setup(t);
  const a=await connect('A'),code=a.link.code;
  assert.equal(a.link.invite,null);
  assert.deepEqual(await a.link.share(),{link:'https://patch.gg/play/x/y?room='+code,copied:true});
  const b=await connect('B',code.toLowerCase()),c=await connect('C',code),d=await connect('D',code);
  await until(()=>[a,b,c,d].every(p=>p.link.ids.length===4),'room did not fill');
  for(const p of [b,c,d]){assert.deepEqual(p.link.ids,a.link.ids);assert.equal(p.link.host,a.link.id)}
  await assert.rejects(connect('E',code),/four players/);
  await assert.rejects(connect('E','NOSUCH'),/isn’t open/);
  assert.equal(b.link.send('between guests',c.link.id),false);
  assert(b.link.send('up'));assert(a.link.send('one',b.link.id));assert(a.link.send('all'));
  await until(()=>bodies(b).length===2&&bodies(c).length&&bodies(d).length&&bodies(a).length,'missing messages');
  assert.deepEqual(bodies(b),['one','all']);
  assert.deepEqual(bodies(c),['all']);
  assert.deepEqual(a.messages,[[b.link.id,'up']]);
  c.link.send('last bite');c.link.close();
  await until(()=>a.link.ids.length===3,'leave not seen');
  assert.deepEqual(a.messages.at(-1)[1],'last bite');
  const e=await connect('C',code);
  await until(()=>[a,b,d,e].every(p=>p.link.ids.length===4),'seat not reused');
  a.link.send('final state');a.link.close();
  await until(()=>[b,d,e].every(p=>p.reasons.length),'host exit not delivered');
  for(const p of [b,d,e]){assert.equal(bodies(p).at(-1),'final state');assert.match(p.reasons[0],/host left/)}
  assert.deepEqual(a.reasons,[]);
  assert.equal(stats.dropped,0);
});

test('a large world and the messages behind it arrive whole and in order within the limits',async t=>{
  const {connect,stats}=setup(t);
  const a=await connect('A'),b=await connect('B',a.link.code),c=await connect('C',a.link.code);
  // Incompressible, so nothing is saved by packing it.
  const world={type:'world',ratio:Math.PI/1e21,text:'🍰"\\'+randomBytes(700000).toString('base64')};
  assert(a.link.send(world,b.link.id));
  for(let i=0;i<300;i++)assert(a.link.send(i));
  await until(()=>bodies(c).length===300,'a friend waited for someone else’s world',4000);
  assert(bodies(b).length<301,'the world was not split');
  await until(()=>bodies(b).length===301,'world missing');
  assert.deepEqual(bodies(b)[0],world);
  assert.deepEqual(bodies(b).slice(1),Array.from({length:300},(_,i)=>i));
  assert.deepEqual(bodies(c),Array.from({length:300},(_,i)=>i));
  assert.equal(stats.dropped,0);assert(stats.largest<=16384);
});

test('nothing is lost or repeated when either side drops out for a moment',async t=>{
  const {connect,stats}=setup(t);
  const a=await connect('A'),b=await connect('B',a.link.code);
  await until(()=>a.link.ids.length===2,'join');
  const up=[],down=[];
  for(let i=0;i<120;i++){
    // A dead line goes unnoticed at first. Both sides keep sending.
    if(i===8)b.client.seat.dead=true;
    if(i===20)b.client.seat.offline();
    if(i===45)b.client.seat.online();
    if(i===52)a.client.seat.dead=true;
    if(i===60)a.client.seat.offline();
    if(i===85)a.client.seat.online();
    a.link.send({down:i});b.link.send({up:i});down.push({down:i});up.push({up:i});
    await pause(12);
  }
  await until(()=>bodies(a).length>=120&&bodies(b).length>=120,'messages lost');
  await pause(300);
  assert.deepEqual(bodies(a),up);assert.deepEqual(bodies(b),down);
  assert(stats.dropped>0,'the test never dropped anything');
  assert.deepEqual([...a.reasons,...b.reasons],[]);
});

for(const lane of [true,false])test('poses skip the queue '+(lane?'on the fast lane':'without a fast lane'),async t=>{
  const {connect,stats}=setup(t,{lane});
  const a=await connect('A'),b=await connect('B',a.link.code),c=await connect('C',a.link.code);
  await until(()=>[a,b,c].every(p=>p.link.ids.length===3),'join');
  for(let i=0;i<60;i++){
    for(const p of [a,b,c])p.link.send({type:'pose',id:p.link.id,packet:{seq:i}});
    // The host also repeats what it heard, as it does on a local network.
    a.link.send({type:'pose',id:b.link.id,packet:{seq:i}});
    await pause(16);
  }
  const seen=(p,q)=>p.messages.filter(([,m])=>m.type==='pose'&&m.id===q.link.id).map(([,m])=>m.packet.seq);
  await until(()=>[a,b,c].every(p=>[a,b,c].every(q=>p===q||seen(p,q).at(-1)>=(lane?59:50))),'a friend stood still');
  for(const p of [a,b,c])for(const q of [a,b,c])if(p!==q){
    const list=seen(p,q);
    assert(list.length>=(lane?55:4));
    assert(list.every((v,i)=>!i||v>=list[i-1]));
  }
  for(const p of [b,c])for(const [from] of p.messages)assert.equal(from,a.link.id);
  assert.equal(stats.dropped,0);
});

test('a host opening their own invite elsewhere keeps the room and says why',async t=>{
  const {connect}=setup(t);
  const a=await connect('A'),b=await connect('B',a.link.code);
  await until(()=>a.link.ids.length===2,'join');
  await assert.rejects(connect('A',a.link.code),/your own room/);
  a.link.send('meanwhile');
  await until(()=>bodies(b).includes('meanwhile'),'room did not recover');
  b.link.send('still here');
  await until(()=>bodies(a).includes('still here'),'guest cut off');
  assert.deepEqual([...a.reasons,...b.reasons],[]);
});

test('a host who vanishes ends the room, and an abandoned room says so',async t=>{
  const {connect,rooms}=setup(t);
  const a=await connect('A'),b=await connect('B',a.link.code);
  await until(()=>a.link.ids.length===2,'join');
  a.client.seat.vanish();
  await assert.rejects(connect('C',a.link.code),/isn’t open/);
  await until(()=>b.reasons.length,'guest never told',8000);
  assert.match(b.reasons[0],/host left/);
  assert.equal(rooms.get(a.link.code).seats.size,0);
});

test('a reloaded guest takes a fresh seat',async t=>{
  const {connect}=setup(t);
  const a=await connect('A'),b=await connect('B',a.link.code);
  await until(()=>a.link.ids.length===2,'join');
  const again=await connect('B',a.link.code);
  await until(()=>a.link.ids.includes(again.link.id)&&!a.link.ids.includes(b.link.id),'old seat kept');
  assert.equal(a.link.ids.length,2);
  a.link.send('hello');
  await until(()=>bodies(again).includes('hello'),'new page not reached');
});

test('tabs of one browser and friends elsewhere share the same room',async t=>{
  const {connect}=setup(t,{},{tabs:true});
  const a=await connect('A'),tab=await connect('A',a.link.code);
  assert.deepEqual(a.reasons,[]);
  globalThis.BroadcastChannel=undefined;
  const c=await connect('C',a.link.code);
  await until(()=>[a,tab,c].every(p=>p.link.ids.length===3),'rosters differ');
  assert.deepEqual(new Set(tab.link.ids),new Set(c.link.ids));
  a.link.send('all');tab.link.send('tab');c.link.send('friend');
  await until(()=>bodies(tab).length&&bodies(c).length&&bodies(a).length===2,'message missing');
  a.link.send({type:'pose',id:tab.link.id,packet:{seq:1}});
  a.link.send({type:'pose',id:c.link.id,packet:{seq:2}});
  await until(()=>c.messages.some(([,m])=>m.id===tab.link.id)&&tab.messages.some(([,m])=>m.id===c.link.id),'pose not relayed');
  tab.link.close();
  await until(()=>a.link.ids.length===2&&c.link.ids.length===2,'tab leave');
  a.link.close();
  await until(()=>c.reasons.length,'close');
});
