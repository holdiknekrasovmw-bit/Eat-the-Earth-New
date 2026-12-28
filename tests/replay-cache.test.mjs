import test from 'node:test';
import assert from 'node:assert/strict';
import {replayKey,replayCache,replayPages,restoreCheckpoint,finishReplayWrites} from '../src/replay-cache.js';

const model=()=>[null,{id:42,slot:1,tag:{kind:'tree'},
  meshes:[{name:'leaves',position:new Float32Array([1,2,3]),index:new Uint16Array([0,1,2])}]}];
const stroke=seed=>({recipe:{tag:110,slot:1,p:[1,1,2],stroke:{body:4,press:.85}},seed,vol:1.125});
const info=()=>({version:'fixture',slot:0,steps:[stroke(7),stroke(8)]});

test('the replay key covers cutter code, exact geometry bytes and ordered strokes, ignoring transient IDs',async()=>{
  const {version,steps}=info(),base=model(),key=await replayKey(version,base,steps);
  base[1].id++;
  assert.equal(key,await replayKey(version,base,steps));
  assert.notEqual(key,await replayKey('next',base,steps));
  assert.notEqual(key,await replayKey(version,base,[...steps].reverse()));
  base[1].meshes[0].name='bark';
  assert.notEqual(key,await replayKey(version,base,steps));
  base[1].meshes[0].name='leaves';
  new Uint8Array(base[1].meshes[0].position.buffer)[0]^=1;
  assert.notEqual(key,await replayKey(version,base,steps));
});

test('a disabled database or oversized slot never prevents normal replay',async()=>{
  assert.equal(await replayCache(info(),model()),undefined);
  assert.equal(await replayCache({...info(),slot:4096},model()),undefined);
});

test('only complete validated series survive transfers and restore, even when cut volumes match',async t=>{
  const db=new Map();
  const old=Object.getOwnPropertyDescriptor(globalThis,'indexedDB');
  t.after(()=>{if(old)Object.defineProperty(globalThis,'indexedDB',old);else delete globalThis.indexedDB});
  globalThis.indexedDB={open(){
    const req={result:{transaction(){
      const requests=[];
      const tx={objectStore(){return {
        get(k){
          const read={result:structuredClone(db.get(k))};
          requests.push(read);
          return read;
        },
        delete(k){db.delete(k)},
        put(value,k){db.set(k,structuredClone(value));return {result:k}}
      }}};
      queueMicrotask(()=>{for(const entry of requests)entry.onsuccess?.();tx.oncomplete()});
      return tx;
    }}};
    queueMicrotask(()=>req.onsuccess());
    return req;
  }};
  const result=i=>({bit:{volume:1.125},parts:[{ids:new Uint16Array([1,3,i])}]});
  const record=await replayCache(info(),model()),first=result(7);
  record.record(0,first);
  structuredClone(first,{transfer:[first.parts[0].ids.buffer]});
  assert.equal(db.size,0);
  record.record(1,{needsShell:true});
  assert.equal(db.size,0);
  record.record(1,result(8));
  await finishReplayWrites();
  assert.equal(db.size,2);
  assert(db.get('usage')['p0.0']>0);
  assert.deepEqual((await replayCache(info(),model())).hit,[result(7),result(8)]);
  const alternate=info();
  alternate.steps[1].seed=9;
  const miss=await replayCache(alternate,model());
  assert.equal(miss.hit,undefined);
  miss.record(0,result(7));miss.record(1,{bit:{volume:.23}});
  await finishReplayWrites();
  assert.deepEqual((await replayCache(info(),model())).hit,[result(7),result(8)]);
  db.get('p0.0').results.pop();
  assert.equal((await replayCache(info(),model())).hit,undefined);

  // Interleave two long objects on a worker. Only a growing partial
  // tail may miss. Changing a stroke invalidates all dependent pages.
  const a={...info(),slot:42,steps:Array.from({length:17},(_,i)=>stroke(i+1))};
  const b={...a,slot:37,steps:a.steps.map(({seed})=>stroke(100+seed))};
  const pages=replayPages();
  for(let i=0;i<17;i++)for(const job of [a,b]){
    const page=await pages(i?{slot:job.slot,i}:{...job,i},i?null:model());
    assert(!page.cached);
    const payload=result(job.steps[i].seed);
    page.finish(payload);
    structuredClone(payload,{transfer:[payload.parts[0].ids.buffer]});
  }
  await finishReplayWrites();
  async function reuse(series){
    const reader=replayPages(),hits=[];
    for(let i=0;i<series.steps.length;i++){
      const page=await reader(i?{slot:series.slot,i}:{...series,i},i?null:model());
      if(!page.cached)continue;
      hits.push(i);
      assert.deepEqual(page.cached,result(series.steps[i].seed));
      page.finish(page.cached);
    }
    return hits;
  }
  const indices=Array.from({length:17},(_,i)=>i);
  assert.deepEqual(await reuse(a),indices);
  assert.deepEqual(await reuse(b),indices);
  assert.deepEqual(await reuse({...a,steps:a.steps.concat(stroke(89))}),indices.slice(0,16));
  assert.deepEqual(await reuse({...a,steps:[stroke(71),...a.steps.slice(1)]}),[]);
  assert.deepEqual(await reuse({...a,version:'different cutter'}),[]);

  const obj={...info(),bases:model()};
  const actual=new Float32Array(47000);
  actual[8]=-0;actual[40]=.234;actual[720]=Infinity;
  const create=(_,steps,prefix)=>({
    history:steps.map(s=>({bit:{volume:s.vol}})),
    reused:prefix?.history.length||0,
    base:actual.slice(),meta:[-Infinity,undefined]
  });
  const initial=await restoreCheckpoint(obj,create);
  const moved=structuredClone(initial,{transfer:[initial.base.buffer]});
  await finishReplayWrites();
  const cached=await restoreCheckpoint(obj,()=>assert.fail('Recomputed a complete object'));
  assert.equal(cached.reused,2);
  assert.deepEqual(cached.base,moved.base);
  assert.deepEqual(cached.meta,moved.meta);
  const grown={...obj,steps:[...obj.steps,stroke(9)]};
  const changed=await restoreCheckpoint(grown,create);
  assert.equal(changed.reused,2);
  await finishReplayWrites();
  assert.equal((await restoreCheckpoint(grown,create)).reused,3);
  assert.equal((await restoreCheckpoint({...grown,steps:[stroke(4),...grown.steps.slice(1)]},create)).reused,0);
  await finishReplayWrites();

  // A compact mobile actor can start at its very first cut, survive
  // a renderer transfer, and append only the new work. Do not borrow
  // the desktop row or rebuild a long, evicted history on an idle tick.
  const one={...obj,compact:true,steps:[stroke(7)]};
  const firstMobile=await restoreCheckpoint(one,create);
  assert.equal(firstMobile.reused,0);
  structuredClone(firstMobile,{transfer:[firstMobile.base.buffer]});
  await finishReplayWrites();
  assert.equal((await restoreCheckpoint({...obj,compact:true},create)).reused,1);
  await finishReplayWrites();
  assert.equal((await restoreCheckpoint({...obj,compact:true},()=>assert.fail('recomputed mobile actor'))).reused,2);
  assert.equal(await restoreCheckpoint({...one,idle:true,steps:Array.from({length:400},(_,i)=>stroke(i))},
    ()=>assert.fail('replayed a long evicted actor while idle')),undefined);
  assert(db.has('actor.110')&&db.has('actor.small.110'));
});

