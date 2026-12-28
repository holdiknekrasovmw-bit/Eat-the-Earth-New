import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as pause} from 'node:timers/promises';
import {openRoom,roomMode,roomSupported} from '../src/coop-link.js';

async function until(f,reason){
  const stop=Date.now()+8000;
  while(!f()){
    assert(Date.now()<stop,reason);
    await pause(5);
  }
}
function track(t){
  return async code=>{
    const state={messages:[],rosters:[],reasons:[]};
    const link=await openRoom({code,
      onMessage:(from,data)=>state.messages.push([from,data]),
      onPeers:({host,ids})=>{
        assert.equal(host,link.host);
        assert.deepEqual(ids,link.ids);
        state.rosters.push(ids);
      },
      onClose:why=>state.reasons.push(why)
    });
    t.after(()=>link.close());
    return {link,...state};
  };
}
test('a room admits three guests, relays through the host and reuses a vacated seat',async t=>{
  assert.equal(roomMode(),'local');
  assert(roomSupported());
  const connect=track(t);
  const a=await connect();
  const code=a.link.code;
  assert.equal(a.link.invite,null);
  assert.match(code,/^[A-Z2-9]{6}$/);
  const b=await connect(code.toLowerCase().slice(0,3)+'-'+code.slice(3));
  const [c,d]=await Promise.all([connect(code),connect(code)]);
  await until(()=>[a,b,c,d].every(p=>p.link.ids.length===4),'room did not fill');
  const group=a.link.ids;
  assert.equal(group[0],a.link.id);
  assert.equal(new Set(group).size,4);
  for(const p of [a,b,c,d])assert.deepEqual(p.link.ids,group);
  await assert.rejects(openRoom({code}),/four players/);
  assert.equal(b.link.send('between guests',c.link.id),false);
  assert.equal(a.link.send('echo',a.link.id),false);
  assert.equal(a.link.send('unknown player','missing'),false);
  assert(b.link.send('a'));
  assert(a.link.send('b',b.link.id));
  assert(a.link.send('all'));
  await until(()=>a.messages.length&&b.messages.length===2&&c.messages.length&&d.messages.length,'missing messages');
  assert.deepEqual(b.messages,[[a.link.id,'b'],[a.link.id,'all']]);
  assert.deepEqual(c.messages,[[a.link.id,'all']]);
  assert.deepEqual(d.messages,c.messages);
  assert.deepEqual(a.messages,[[b.link.id,'a']]);
  c.link.close();c.link.close();
  assert.equal(c.link.send('late'),false);
  await until(()=>[a,b,d].every(p=>p.link.ids.length===3),'leave not observed');
  const e=await connect(code);
  assert(!group.includes(e.link.id));
  await until(()=>[a,b,d,e].every(p=>p.link.ids.length===4),'replacement could not join');
  a.link.close();
  await until(()=>[b,d,e].every(p=>p.reasons.length),'host exit not delivered');
  assert.match(e.reasons[0],/host/i);
  assert.deepEqual(c.reasons,[]);
  assert.deepEqual(a.reasons,[]);
});

test('room snapshots preserve precision and wire order, and stay in their own room',async t=>{
  const connect=track(t);
  const [a,b]=await Promise.all([connect(),connect()]);
  assert.notEqual(a.link.code,b.link.code);
  const [x,y]=await Promise.all([connect(a.link.code),connect(b.link.code)]);
  const bad={};bad.self=bad;
  assert.equal(a.link.send(bad),false);
  assert.equal(a.link.send('x'.repeat(16*1024*1024+1)),false);
  const bite={key:'strawberry',ratio:Math.PI/1e21,tags:['🍰','cream']};
  const sample={bite,cuts:'cake!'.repeat(1400000)};
  assert(a.link.send(sample,x.link.id));
  sample.bite.ratio=999;
  for(let i=0;i<250;i++)assert(a.link.send(i));
  assert(b.link.send('only y'));
  await until(()=>x.messages.length===251&&y.messages.length,'ordered packets');
  assert.equal(x.messages[0][1].bite.ratio,Math.PI/1e21);
  assert.equal(x.messages[0][1].cuts,sample.cuts);
  assert.deepEqual(x.messages.slice(1).map(m=>m[1]),Array.from({length:250},(_,i)=>i));
  assert.deepEqual(y.messages,[[b.link.id,'only y']]);
});

test('an invalid or cancelled join cannot occupy a seat',async t=>{
  const controller=new AbortController();
  await assert.rejects(openRoom({code:'000'}),/six-character/);
  const pending=openRoom({code:'000000',signal:controller.signal});
  controller.abort();
  await assert.rejects(pending,/closed/);
  await assert.rejects(openRoom({signal:controller.signal}),/closed/);
  const host=await track(t)();
  const guest=new AbortController();
  const room=await openRoom({signal:guest.signal,code:host.link.code});
  assert.equal(room.ids.length,2);
  guest.abort();
  await until(()=>host.link.ids.length===1,'cancel not seen');
  assert.equal(room.send('after abort'),false);
});
