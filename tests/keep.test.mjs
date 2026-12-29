import test from 'node:test';
import assert from 'node:assert/strict';
import {gather,mirrored,worldKey,stampKey} from '../src/keep.js';
import {biteLog,pageSize,tail} from '../src/bite-log.js';

// Stand-ins for the frame's own storage and for the page around it,
// with the same limits and version checks as patch.localSaves.
function own(limit=Infinity){
  const m=new Map();
  return {map:m,getItem:k=>m.get(k)??null,removeItem:k=>{m.delete(k)},
    setItem(k,v){
      let size=v.length;for(const [a,b] of m)if(a!==k)size+=b.length;
      if(size>limit)throw Error('QuotaExceededError');
      m.set(k,String(v));
    }};
}
function around(){
  const rows=new Map();let n=0;
  const fail=code=>Object.assign(Error(code),{code});
  const page=()=>{
    const seen=new Map();
    const check=async key=>{
      await new Promise(r=>setImmediate(r));
      if(!/^[a-zA-Z0-9_.:-]{1,64}$/.test(key))throw fail('bad_save');
      if(site.down)throw fail('storage_unavailable');
      if(site.flaky&&n++%3===0)throw fail('timeout');
    };
    const same=key=>{if((rows.get(key)?.revision??null)!==(seen.get(key)??null))throw fail('save_conflict')};
    return {
      async get(key){await check(key);const r=rows.get(key);if(r)seen.set(key,r.revision);else seen.delete(key);return r?JSON.parse(r.json):null},
      async set(key,value){
        await check(key);const json=JSON.stringify(value);
        if(value===null||Buffer.byteLength(json)>262144)throw fail('bad_save');
        same(key);const revision=++n+'r';rows.set(key,{json,revision});seen.set(key,revision);site.writes++;
      },
      async delete(key){await check(key);same(key);rows.delete(key);seen.delete(key)}
    };
  };
  const site={rows,page,writes:0};
  return site;
}
const bite=i=>({key:'velvet',cal:12+i,vol:.001*Math.PI*(i+1),seed:i*7919>>>0,cell:{x:Math.sin(i)*9,y:-.02,z:Math.cos(i)*7,key:'velvet'},
  up:[0,1,0],stroke:{press:.2+i/1e5,biteScale:1.1,links:[[.1,.2,.3,i]]}});
const world=n=>({events:Array.from({length:n},(_,i)=>bite(i)),size:1.5,ratio:0,cal:1,volume:2,view:[0,0,0,1]});
const open=async(site,local)=>mirrored(await gather(site.page(),local));

test('pending score receipts can be found after the browser clears frame storage',async()=>{
  const site=around(),first=await open(site,own());
  const prefix='earth-cake.time.v1.player.',k=prefix+'alpha.coop';
  first.setItem(k,JSON.stringify({time:6800,pending:true}));
  first.setItem('earth-cake.character.v1','hal');
  await first.settled();
  const next=await open(site,own());
  assert.deepEqual(next.keys(prefix),[k]);
  assert.equal(JSON.parse(next.getItem(k)).time,6800);
});

test('a world survives when the browser empties the frame between visits',async()=>{
  const site=around(),here=world(pageSize*2+tail+5);
  const first=await open(site,own()),log=biteLog(first);
  assert.equal(log.read(),null);
  log.write(4,here);
  for(let i=0;i<30;i++){here.events.push(bite(5000+i));log.write(4,here)}
  first.setItem('earth-cake.character.v1','nia');
  await first.settled();
  const later=await open(site,own()),back=biteLog(later).read();
  assert.deepEqual(back.here.events,here.events);
  assert.equal(later.getItem('earth-cake.character.v1'),'nia');
  // It goes on from there, and a third visit has everything too.
  const log2=biteLog(later);log2.read();back.here.events.push(bite(9999));log2.write(4,back.here);await later.settled();
  assert.equal(biteLog(await open(site,own())).read().here.events.length,here.events.length+1);
});
test('the newest copy wins, on either side',async()=>{
  const site=around(),local=own(),a=await open(site,local),log=biteLog(a),here=world(50);
  log.read();log.write(4,here);await a.settled();
  const before=site.writes;await (await open(site,local)).settled();
  assert.equal(site.writes,before,'nothing is sent again when both agree');
  // The tab closed before the last bite reached the other copy.
  here.events.push(bite(77));
  const text=JSON.parse(local.getItem(worldKey));
  local.setItem(worldKey,JSON.stringify({...text,count:51,here}));
  local.setItem(stampKey,String(Number(local.getItem(stampKey))+5));
  const b=await open(site,local);
  assert.equal(biteLog(b).read().count,51);
  await b.settled();
  assert.equal(biteLog(await open(site,own())).read().count,51);
});
test('a save from before there were two copies is carried over',async()=>{
  const site=around(),local=own(),log=biteLog(local);
  log.read();log.write(4,world(pageSize+tail+3));
  assert.equal(local.getItem(stampKey),null);
  await (await open(site,local)).settled();
  assert.equal(biteLog(await open(site,own())).read().count,pageSize+tail+3);
});
test('starting over clears both copies for good',async()=>{
  const site=around(),local=own(),a=await open(site,local),log=biteLog(a);
  log.read();log.write(4,world(pageSize+tail));await a.settled();
  const stale=own();for(const [k,v] of local.map)stale.setItem(k,v);
  assert(log.clear());await a.settled();
  assert.equal(biteLog(await open(site,own())).read(),null);
  assert.equal(biteLog(await open(site,stale)).read(),null);
  assert(![...site.rows.keys()].some(k=>k.includes('.cuts.')));
});
test('a record too large for one entry travels in pieces',async()=>{
  const site=around(),a=await open(site,own()),log=biteLog(a),here=world(60);
  here.note='"é'.repeat(90000);
  log.read();log.write(4,here);here.cal=2;log.write(4,here);await a.settled();here.cal=3;log.write(4,here);await a.settled();
  const back=biteLog(await open(site,own())).read();
  assert.equal(back.here.note,here.note);assert.equal(back.here.cal,3);
  const pieces=[...site.rows.keys()].filter(k=>k.startsWith(worldKey+':'));
  assert.equal(new Set(pieces.map(k=>k.slice(worldKey.length+1,worldKey.length+2))).size,1,'old pieces are deleted');
});
test('a full or blocked frame still saves around it, and a hiccup is retried',async()=>{
  const site=around(),a=await open(site,own(2000)),log=biteLog(a),here=world(pageSize+tail+9);
  site.flaky=true;log.read();log.write(4,here);here.events.push(bite(1));log.write(4,here);await a.settled();site.flaky=false;
  assert.equal(biteLog(await open(site,null)).read().count,here.events.length);
});
test('with nowhere to keep it, the game is told',async()=>{
  const site=around(),a=await open(site,null);site.down=true;
  a.setItem(worldKey,'{"count":0}');await a.settled();
  assert.throws(()=>a.setItem(worldKey,'{"count":1}'));
});
test('two tabs cannot overwrite each other',async()=>{
  const site=around(),a=await open(site,null),b=await open(site,null),x=biteLog(a),y=biteLog(b);
  x.read();y.read();x.write(4,world(3));await a.settled();
  y.write(4,world(1));await b.settled();
  assert.throws(()=>y.write(4,world(2)),/Another tab/);
  assert.equal(biteLog(await open(site,null)).read().count,3);
});

test('an expired host request cannot erase a game already continued on a phone',async()=>{
  const site=around(),local=own(),host=site.page();
  await host.set(worldKey,{text:null,at:12});
  local.setItem(worldKey,JSON.stringify(world(4)));local.setItem(stampKey,10);
  let current=true;
  const pending=gather(site.page(),local,()=>current);
  current=false;
  const saved=JSON.stringify(world(5));
  local.setItem(worldKey,saved);local.setItem(stampKey,11);
  assert.equal(await pending,null);
  assert.equal(local.getItem(worldKey),saved);
  assert.equal(local.getItem(stampKey),'11');
});

test('timing out while reading a remote page leaves the local save and pages alone',async()=>{
  const site=around(),local=own(),host=site.page(),reader=site.page();
  const key=worldKey+'.cuts.17',prior=JSON.stringify(world(3));
  await host.set(worldKey,{text:JSON.stringify({...world(9),pages:[17]}),at:70});
  await host.set(key,{text:'remote'});
  local.setItem(worldKey,prior);local.setItem(stampKey,1);
  let current=true;
  const expiry={get(k){if(k===key)current=false;return reader.get(k)}};
  assert.equal(await gather(expiry,local,()=>current),null);
  assert.equal(local.getItem(key),null);
  assert.equal(local.getItem(worldKey),prior);
  assert.equal(local.getItem(stampKey),'1');
});

test('a clear received from the host advances the local timestamp even across visits',async()=>{
  const site=around(),local=own(),host=site.page();
  await host.set(worldKey,{text:null,at:23});
  local.setItem(worldKey,JSON.stringify(world(6)));local.setItem(stampKey,4);
  await gather(site.page(),local);
  assert.equal(local.getItem(worldKey),null);
  assert.equal(local.getItem(stampKey),'23');
});

test('a full disk and a failed Patch write leave the last local save playable',async()=>{
  const site=around(),local=own(),a=await open(site,local),log=biteLog(a);
  const here=world(pageSize*2+tail);
  log.write(4,here);await a.settled();
  local.setItem=()=>{throw Error('QuotaExceededError')};
  site.down=true;
  a.setItem('earth-cake.graphics.v1','{"scale":70}');
  await a.settled();
  assert.equal(a.failure,'gone');
  assert.deepEqual(biteLog(local).read().here,here);
  assert.deepEqual(biteLog(a).read().here,here);
});

test('a matching timestamp does not hide a missing cut page',async()=>{
  const site=around(),local=own(),a=await open(site,local),here=world(pageSize+tail);
  biteLog(a).write(4,here);await a.settled();
  local.removeItem([...local.map.keys()].find(k=>k.includes('.cuts.')));
  const b=await open(site,local);
  assert.deepEqual(biteLog(b).read().here,here);
  assert.deepEqual(biteLog(local).read().here,here);
});

test('a missing remote page cannot destroy a good local save or open a blank game',async()=>{
  const site=around(),local=own(),a=await open(site,local),here=world(pageSize+tail);
  biteLog(a).write(4,here);await a.settled();
  site.rows.delete([...site.rows.keys()].find(k=>k.includes('.cuts.')));
  await assert.rejects(open(site,own()),/Incomplete/);
  const older=own();biteLog(older).write(4,world(7));
  assert.equal(biteLog(await open(site,older)).read().count,7);
  assert.equal(biteLog(older).read().count,7);
});

test('a graphics reload has an independent tab copy without copying a guest world',async()=>{
  const {browserCopy,protectReload}=await import('../src/graphics-retry.js');
  const local=own(),tab=own(),here=world(pageSize*3+tail);
  const host={localStorage:local,sessionStorage:tab};
  const route={here,version:4,score:{bites:here.events.length,cal:here.cal}};
  biteLog(local).write(4,here);
  assert(await protectReload({...route,guest:true},local,host));
  assert.equal(tab.getItem(worldKey),null);
  assert(await protectReload(route,local,host));
  local.map.clear();
  assert.deepEqual(biteLog(browserCopy(host)).read().here,here);
  assert.equal(tab.getItem(worldKey),null);
});
test('an intentional reset beats an old graphics checkpoint',async()=>{
  const {browserCopy,protectReload}=await import('../src/graphics-retry.js');
  const local=own(),host={localStorage:local,sessionStorage:own()},here=world(40);
  biteLog(local).write(4,here);local.setItem(stampKey,123);
  assert(await protectReload({here,version:4,score:{bites:40,cal:here.cal}},local,host));
  local.removeItem(worldKey);local.setItem(stampKey,124);
  assert.equal(biteLog(browserCopy(host)).read(),null);
});
