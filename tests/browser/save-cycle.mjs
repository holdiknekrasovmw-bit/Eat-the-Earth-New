// Standalone integrity and timing check. No user storage, network or game account.
// node tests/browser/save-cycle.mjs
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {biteLog,pageSize,tail} from '../../src/bite-log.js';
import {worldKey,gather,mirrored} from '../../src/keep.js';
const {version,here:fixture}=JSON.parse(gunzipSync(readFileSync(new URL('./mobile/simulated-4052.json.gz',import.meta.url))));
function storage(){
  const map=new Map();
  return {map,getItem:key=>map.get(key)??null,setItem:(key,text)=>map.set(key,text),removeItem:key=>map.delete(key)};
}
const percentile=(a,p)=>+a.slice().sort((x,y)=>x-y)[Math.floor((a.length-1)*p)].toFixed(3);
for(const mode of ['solo','mixed']){
  let local=storage(),checkpoints=0,failures=0;
  const rows=new Map(),durations=[],loads=[],seals=[];
  const host={
    async get(key){return rows.get(key)},
    async set(key,value){assert(Buffer.byteLength(JSON.stringify(value))<=262144);rows.set(key,value)},
    async delete(key){rows.delete(key)}
  };
  let api=mirrored(await gather(host,local)),log=biteLog(api);
  const expected={...fixture,events:[],cal:0,volume:0};
  let state=structuredClone(expected);
  for(const [i,raw] of fixture.events.entries()){
    const n=i+1,event=mode==='solo'?raw:{...raw,players:2+i%3};
    expected.events.push(event);expected.cal+=event.cal;expected.volume+=event.vol;
    if(n===fixture.events.length){expected.cal=fixture.cal;expected.volume=fixture.volume}
    state.events.push(structuredClone(event));state.cal=expected.cal;state.volume=expected.volume;
    const seal=n>=pageSize+tail&&(n-tail)%pageSize===0;
    if(seal){
      // Interrupt each of the two writes at every seal in an independent
      // copy. Neither the old head nor any of its pages may be invalidated.
      for(const fail of [1,2]){
        const disk=storage();for(const [k,v] of local.map)disk.setItem(k,v);
        const journal=biteLog(disk),before=journal.read().here;
        const write=disk.setItem;let calls=0;
        disk.setItem=(...args)=>{if(++calls===fail)throw Error('Disk full');write(...args)};
        // Keep the page references used by the incremental encoder.
        const old=structuredClone(before);
        before.events.push(event);before.cal=expected.cal;before.volume=expected.volume;
        assert.throws(()=>journal.write(version,before),/Disk full/);
        assert.deepEqual(biteLog(disk).read().here,old);
        assert.deepEqual(disk.map,local.map);
        failures++;
      }
    }
    const t=performance.now();
    log.write(version,state);
    const ms=performance.now()-t;
    durations.push(ms);if(seal)seals.push(ms);
    if(n%97===0||seal||n===1||n===fixture.events.length){
      await api.settled();assert.equal(api.failure,null);
      const raw=JSON.parse(local.getItem(worldKey));
      assert.equal(raw.count,n);assert(raw.here.events.length<pageSize+tail);
      assert.deepEqual(biteLog(local).read().here,expected);
      local=storage();
      const start=performance.now();
      api=mirrored(await gather(host,local));log=biteLog(api);state=log.read().here;
      loads.push(performance.now()-start);
      assert.deepEqual(state,expected);checkpoints++;
    }
  }
  console.log(JSON.stringify({mode,writes:durations.length,checkpoints,failures,seals:seals.length,
    localUnits:[...local.map].reduce((n,[k,v])=>n+k.length+v.length,0),
    p50ms:percentile(durations,.5),p95ms:percentile(durations,.95),peakMs:percentile(durations,1),
    first500P95ms:percentile(durations.slice(0,500),.95),last500P95ms:percentile(durations.slice(-500),.95),
    restoreP95ms:percentile(loads,.95)}));
}
