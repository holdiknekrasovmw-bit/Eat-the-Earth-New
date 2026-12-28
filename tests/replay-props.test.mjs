import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {box,mat} from '../src/lib.js';
import {batch,food} from '../src/static.js';
import {plan} from '../src/portions.js';

function house(){
  const root=new T.Group(),tag=food(root,'house',{style:0});
  box(root,mat(0x887760),0,1.5,0,4,3,4);
  batch(root);root.updateMatrixWorld(true);plan(tag);
  return tag;
}
const stroke={body:3.755,biteScale:4.405,press:.86,plunge:1.15,edge:[.007,.001,.021,.006]};
function event(tag,i){
  return {recipe:{tag,slot:0,p:[-.9,3,.17],n:[0,1,0],u:[0,0,1],stroke},seed:i+500,vol:i+122.375,other:123};
}

test('long object restores bound speculation, preserve slot affinity and release the worker pool',async t=>{
  const globals=['Worker','__SCOOP_WORKER__','__CUTTER_REVISION__'];
  const originals=globals.map(k=>Object.getOwnPropertyDescriptor(globalThis,k));
  t.after(()=>globals.forEach((k,i)=>{
    if(originals[i])Object.defineProperty(globalThis,k,originals[i]);else delete globalThis[k];
  }));
  globalThis.__SCOOP_WORKER__='';
  globalThis.__CUTTER_REVISION__='test';
  const {startPropReplay,previewProps}=await import('../src/replay-props.js');
  // Mirror a cut onto an unchanged shell. Real cutter output is separately
  // verified in roof-cuts. Here the first object is slow so the pool fills
  // with later work while the consumer is blocked.
  const workers=[],requests=[];
  let consumed=0,ahead=0,forgotten=0,badSeed;
  globalThis.Worker=class {
    constructor(){workers.push(this)}
    postMessage({job,data,forget}){
      if(forget)forgotten++;
      if(!data)return;
      // Exercise the individual-stroke fallback when an object cache is unavailable.
      if(data.checkpoint){this.onmessage({data:{job,result:null}});return}
      if(data.flushReplays){
        this.flushed=true;this.onmessage({data:{job,result:true}});return;
      }
      requests.push({worker:this,memo:data.memo,seed:data.seed});
      ahead=Math.max(ahead,requests.length-consumed);
      const raw=data.source||data.bases[data.original];
      const part={lo:raw.lo,hi:raw.hi,meshes:[{source:0}]};
      const result={tool:[data.p,data.n,data.u,.4,data.seed],parts:[part],loose:[],
        bit:{...part,key:'vanilla',volume:data.seed===badSeed?0:data.savedVolume}};
      const reply=()=>this.onmessage({data:{job,result}});
      if(data.memo.slot===0)setImmediate(reply);else queueMicrotask(reply);
    }
    terminate(){this.stopped=true}
  };
  for(const cores of [3,4,8,10,12,16]){
    workers.length=requests.length=consumed=ahead=forgotten=0;
    const tags=Array.from({length:cores===16?1118:38},house);
    const ids=cores===16?tags.map((_,i)=>i):
      [...Array(32).fill(0),...tags.slice(1).map((_,i)=>i+1),...Array.from({length:60},(_,i)=>i%18)];
    const events=ids.map(event);
    const early=startPropReplay(events,tags,cores);
    assert(early);
    const replay=previewProps(events,tags,{enabled:false},cores,early);
    const last=tags.map(tag=>tag.parts[0]);
    for(const e of events){
      const item=await replay.get(e),tag=e.recipe.tag;
      assert.equal(item.source,last[tag]);
      assert.equal(item.result.bit.volume,e.vol);
      last[tag]=item.result.parts[0];
      consumed++;replay.applied(e);
      assert.equal(await replay.get(e),undefined);
    }
    assert.equal(workers.length,cores<6?1:cores/2-2);
    assert.equal(requests.length,events.length);
    assert(ahead<=(cores<6?3:workers.length*5+1));
    assert(forgotten>=tags.length);
    assert(workers.every(w=>w.flushed&&w.stopped));
    for(const [slot] of tags.entries()){
      const items=requests.filter(r=>r.memo.slot===slot);
      const expected=events.filter(e=>e.recipe.tag===slot).map(({recipe,seed,vol})=>({recipe,seed,vol}));
      assert.deepEqual(items.map(r=>r.seed),expected.map(e=>e.seed));
      for(const [i,{memo,worker}] of items.entries()){
        assert.deepEqual(memo,i?{i,slot}:{i,slot,version:'test',steps:expected});
        assert.equal(worker,items[0].worker);
      }
    }
  }

  // A dual-core phone borrows the live cutter. Do not allocate a second
  // one, and keep it available when all prop checkpoints are consumed.
  workers.length=requests.length=consumed=ahead=forgotten=0;
  const {baker}=await import('../src/baker.js');
  const live=baker(true),few=[house()],run=Array.from({length:5},(_,i)=>event(0,i));
  assert.equal(startPropReplay(run,few,2),undefined);
  const replay=previewProps(run,few,live,2);
  for(const e of run){
    assert.equal((await replay.get(e)).result.bit.volume,e.vol);
    consumed++;replay.applied(e);
  }
  assert.equal(workers.length,1);
  assert(live.enabled);live.dispose();
  workers.length=0;

  // A failed volume check must send only that object's remaining events
  // to the authoritative local cutter. A swallowed object is stale even
  // if the worker already assembled a valid shell for it.
  const tags=Array.from({length:8},house);
  const events=Array.from({length:96},(_,i)=>event(i%8,i));
  badSeed=events[8].seed;
  const props=startPropReplay(events,tags,8);
  for(const [i,e] of events.entries()){
    if(i===9)tags[1].largeCut=true;
    const result=await props.get(e);
    assert.equal(!!result,i<8||e.recipe.tag>1);
    props.applied(e);
  }
  assert(workers.every(w=>w.flushed&&w.stopped));
});
