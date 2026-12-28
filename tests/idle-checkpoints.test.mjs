import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {box,mat} from '../src/lib.js';
import {batch,food} from '../src/static.js';
import {plan} from '../src/portions.js';
import {carve} from '../src/carve.js';
import {encoded} from '../src/transfer.js';
import {idleCheckpoints} from '../src/idle-checkpoints.js';
import {replayKey} from '../src/replay-cache.js';

function home(busy){
  const group=new T.Group(),tag=food(group,'house',{style:0});
  box(group,mat(0x887760),0,1.5,0,4,3,4);
  batch(group);group.updateMatrixWorld(true);plan(tag);carve(tag,busy);
  return tag;
}
test('idle prep waits until free, uses untouched bases and honors undo and reset',async t=>{
  let timeout,idle,sent,disposed=false;
  const mock={
    navigator:{hardwareConcurrency:12},indexedDB:{},
    setTimeout(fn){timeout=fn;return 5},clearTimeout(){timeout=null},
    requestIdleCallback(fn){idle=fn;return 2},cancelIdleCallback(){idle=null},
    __CHECKPOINT_WORKER__:new Blob(['']),__CUTTER_REVISION__:'test',
    Worker:class {
      postMessage(data){sent=structuredClone(data)}
      terminate(){disposed=true}
    }
  };
  for(const [name,value] of Object.entries(mock)){
    const prev=Object.getOwnPropertyDescriptor(globalThis,name);
    t.after(()=>prev?Object.defineProperty(globalThis,name,prev):delete globalThis[name]);
    Object.defineProperty(globalThis,name,{configurable:true,value});
  }
  const stroke=i=>({recipe:{tag:0,slot:0,stroke:{edge:[1,2,3,4]}},seed:i,vol:i*2});
  const events=[...Array.from({length:59},()=>({cell:{}})),stroke(1),stroke(2)];
  const tag=home(false),visit={ratio:.001,events};
  let moving=true;
  const q=idleCheckpoints(visit,[tag],()=>!moving);
  q.changed(events[59]);
  q.changed(events[60]);
  const run=()=>{timeout();const tick=idle;idle=null;tick({timeRemaining:()=>10})};
  run();assert.equal(sent,undefined);
  moving=false;run();assert.equal(sent.steps.length,2);
  assert.deepEqual(sent.steps,events.slice(-2));
  const bases=home(true).parts.map(p=>encoded(p));
  assert.equal(await replayKey('test',sent.bases,sent.steps),await replayKey('test',bases,sent.steps));
  q.clear();assert(disposed);
  const change=events.pop();sent=null;
  q.changed(change);run();
  assert.equal(sent,null);
  q.clear();assert.equal(timeout,null);assert.equal(idle,null);
});
