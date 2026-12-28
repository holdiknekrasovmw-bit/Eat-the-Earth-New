import test from 'node:test';
import assert from 'node:assert/strict';
import {restoreOrder} from '../src/restore.js';
import {prepareRims} from '../src/replay-rims.js';
import {V} from '../src/lib.js';

const slice=i=>({n:i,seed:i,cell:{x:i,y:0,z:0,entry:[0,1,0]},stroke:{links:[]},vol:20+i,up:[1,0,0]});

function setting(){
  const tools=[],jobs=[],disposed=[],unused=[];
  const events=Array.from({length:104},(_,i)=>slice(i));
  function worker(){
    return {enabled:true,
      async reline(plan){
        const id=plan.tool.id;
        jobs.push(id);
        if(id===6)return null;
        if(id%5===0)await new Promise(resolve=>setTimeout(resolve,2));
        return {volume:events[id].vol,cavity:{dispose(){unused.push(id)}}};
      },
      dispose(){disposed.push(this)}};
  }
  const ground={plan(cell,seed,up,stroke,defer,reuse){
    const tool=reuse||{o:V(cell.x,0,0),max:1.6,r:1,id:seed};
    const older=tools.filter(t=>Math.abs(t.id-seed)<=3);
    if(reuse&&seed===3)older.pop();
    const triangles=new Float32Array([reuse&&seed===8?0:1]);
    const profile={data:new Float32Array([reuse&&seed===10?0:1]),
      low:new Float32Array([reuse&&seed===11?0:1]),ground:{data:new Float32Array([reuse&&seed===12?0:1])}};
    return {tool,older,triangles,profile};
  }};
  return {tools,jobs,disposed,unused,events,ground,worker};
}

test('reload keeps edits in strict order and checks predictions against committed terrain',async()=>{
  const {tools,jobs,disposed,unused,events,ground,worker}=setting();
  const main=worker();
  const missing=[];
  for await(const {event,cell,stroke,up,plan} of restoreOrder(events,ground,main,worker,3)){
    assert.equal(event.n,tools.length);
    assert.deepEqual(cell.entry.toArray(),[0,1,0]);assert.deepEqual(up.toArray(),event.up);
    assert.equal(stroke.restoring,event.vol);
    if(!plan.prepared)missing.push(event.n);
    else assert.equal(plan.prepared.volume,event.vol);
    tools.push(plan.tool);
  }
  assert.deepEqual(jobs,events.map(e=>e.n));
  assert.deepEqual(missing,[3,6,8,10,11,12]);
  assert.deepEqual(unused,[3,8,10,11,12]);
  assert.equal(disposed.length,2);
  assert(!disposed.includes(main));
});

test('a local object, an old stroke and unavailable workers use the original restore path',async()=>{
  const {events,tools,ground,worker,jobs}=setting();
  events[10]={n:10,recipe:{slot:1}};
  events[30].stroke={biteScale:3};
  delete events[33].stroke;
  const raw=[];
  for await(const item of restoreOrder(events,ground,worker(),worker,2)){
    if(!item.plan){
      raw.push(item.event.n);
      assert(jobs.every(i=>i<item.event.n));
      if(item.event.n===30)assert.equal(item.stroke,events[30].stroke);
    }else tools.push(item.plan.tool);
  }
  assert.deepEqual(raw,[10,30,33]);
  let n=0;
  for await(const item of restoreOrder(events,ground,{enabled:false},()=>assert.fail(),2)){
    assert.equal(item.event.n,n++);
    assert(!item.plan);
  }
  assert.equal(n,events.length);
});

test('small saves do not start a worker pool and an aborted reload releases spare workers',async()=>{
  const {events,ground,worker,disposed}=setting();
  for await(const item of restoreOrder(events.slice(0,15),ground,worker(),()=>assert.fail(),3))assert(!item.plan);
  for await(const item of restoreOrder(events,ground,worker(),worker,3)){
    assert.equal(item.event.n,0);break;
  }
  assert.equal(disposed.length,2);
});

test('restore routes around a busy or failed worker and resumes using it once idle',async()=>{
  const {events,ground,tools,worker,jobs}=setting();
  const main=worker(),off=worker(),spare=worker(),used=[];
  const run=main.reline;
  main.pending=4;
  main.reline=plan=>{used.push(plan.tool.id);return run(plan)};
  off.enabled=false;
  off.reline=()=>assert.fail('job sent to a failed worker');
  const pool=[off,spare];
  for await(const {event,plan} of restoreOrder(events,ground,main,()=>pool.shift(),3)){
    if(event.n===10)main.pending=0;
    tools.push(plan.tool);
  }
  assert(used[0]>10);
  assert(used.length>30);
  assert.deepEqual(jobs,events.map(e=>e.n));
});

test('a slow patch only delays its own later edits and a closed cut waits for both',async()=>{
  const {worker,events,ground}=setting();
  events[18].stroke.closed=true;
  const box={min:V(-1,-1,-1),max:V(1,1,1)};
  function patch(name){
    const geometry={name,boundingBox:box,dispose(){}};
    return {tool:{r:.2},patch:{children:[{geometry}]}};
  }
  const a=patch('A'),b=patch('B'),calls=[];
  const plan=ground.plan;
  ground.plan=(...args)=>{
    const result=plan(...args);
    Object.assign(result.tool,{r:.2,box});
    return result;
  };
  let release;
  const gate=new Promise(resolve=>{release=resolve});
  let blocked=false;
  async function trim([{geometry}]){
    calls.push(geometry.name);
    if(geometry.name==='A'){
      blocked=true;
      // Release even on a regression that makes every patch wait.
      setImmediate(release);
      await gate;
      blocked=false;
    }else if(geometry.name==='B'){
      assert(blocked);
      release();
    }
    return [{...geometry,name:geometry.name+'+'}];
  }
  const spawn=()=>({...worker(),trim,reline:()=>null});
  for await(const {event,plan} of restoreOrder(events,ground,spawn(),spawn,3)){
    if(event.n===0||event.n===8)plan.deferTrim(a,plan.tool,plan.triangles);
    if(event.n===9)plan.deferTrim(b,plan.tool,plan.triangles);
    if(event.n===18){
      assert(!plan.deferTrim);
      assert.deepEqual(calls,['A','B','A+']);
      assert.equal(a.patch.children[0].geometry.name,'A++');
      assert.equal(b.patch.children[0].geometry.name,'B+');
    }
  }
});

test('only identical replay brushes and projected pavement reuse a predicted rim',async()=>{
  const {events,worker}=setting();
  const box={min:V(-1,-1,-1),max:V(1,1,1)};
  const tool=()=>({o:V(),max:1,r:.2,box});
  const mesh=name=>({name,boundingBox:box,index:{array:new Uint16Array(3)},attributes:{},dispose(){}});
  const a=mesh('lining'),b=mesh('paint'),c=mesh('changed brush');
  const brushes=[tool(),tool(),tool()],rims=new WeakMap();
  const list=brushes.map((t,i)=>({estimate:{tool:t,triangles:[i]}}));
  list[0].pending=Promise.resolve({cavity:a});
  list[0].coating=Promise.resolve(new Map([[{}, {rest:b}]]));
  list[1].pending=Promise.resolve({cavity:c});
  const close=prepareRims(list,[{trim:async()=>[mesh('predicted')]}],rims,new WeakSet());
  await new Promise(resolve=>setImmediate(resolve));
  close();
  assert(rims.has(a)&&rims.has(b)&&rims.has(c));
  const patch=(geometry,sheet=false)=>({tool:brushes[0],patch:{children:[{geometry,sheet}]}});
  const lining=patch(a),paint=patch(b,true),changed=patch(c);
  const actual=[];
  const spawn=()=>({...worker(),reline:()=>null,trim:async meshes=>{
    actual.push(...meshes.map(m=>m.geometry.name));
    return meshes.map(()=>mesh('recomputed'));
  }});
  const ground={plan:()=>({tool:tool(),older:[]})};
  const early={rims,finish:()=>[],jobs:new Map()};
  for await(const {event,plan} of restoreOrder(events,ground,spawn(),spawn,3,null,early)){
    if(event.n!==0)continue;
    for(const tile of [lining,paint]){
      plan.deferTrim(tile,brushes[1],[1]);
      plan.deferTrim(tile,brushes[2],[42]);
    }
    plan.deferTrim(changed,tool(),[2]);
  }
  assert.deepEqual(actual,['paint','changed brush']);
  assert.equal(lining.patch.children[0].geometry.name,'predicted');
  assert.equal(paint.patch.children[0].geometry.name,'recomputed');
  assert.equal(changed.patch.children[0].geometry.name,'recomputed');
});

test('replay starting during a speculative trim discards a late reply',async()=>{
  const box={min:V(-1,-1,-1),max:V(1,1,1)};
  const cavity={boundingBox:box},rims=new WeakMap();
  const estimate={tool:{box,r:.2}};
  let release;
  const worker={trim:()=>new Promise(resolve=>{release=resolve})};
  const close=prepareRims([{estimate,pending:{cavity}},{estimate}],[worker],rims,new WeakSet());
  await new Promise(resolve=>setImmediate(resolve));
  close();
  release([null]);
  await new Promise(resolve=>setImmediate(resolve));
  assert(!rims.has(cavity));
});
