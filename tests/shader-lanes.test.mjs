import {test} from 'node:test';
import assert from 'node:assert/strict';
import {learnPatience,patient,shaderLanes} from '../src/shader-lanes.js';
const turn=()=>new Promise(resolve=>setTimeout(resolve,0));
// A device that finishes a shader only when the test says so. As in the
// browser, its methods belong to the prototype.
class Device{
  started=[];
  createRenderPipelineAsync(descriptor){
    const entry={descriptor};
    entry.promise=new Promise((resolve,reject)=>{entry.finish=()=>resolve({name:descriptor.name});entry.fail=reject});
    this.started.push(entry);
    return entry.promise;
  }
}
const device=()=>new Device();
const pipe=(name,shader=name)=>({name,vertex:{module:'v'+name},fragment:{module:'f'+shader},multisample:{count:4}});
const names=d=>d.started.map(e=>e.descriptor.name);
test('lanes leave threads for painting and keep one for the next view',async()=>{
  const d=device(),lanes=shaderLanes(d,8);
  assert.equal(lanes.width,4);
  for(let i=0;i<9;i++)lanes.ahead(pipe('early'+i));
  assert.equal(d.started.length,4);
  d.createRenderPipelineAsync(pipe('needed'));
  d.createRenderPipelineAsync(pipe('needed too'));
  assert.equal(d.started.length,5);
  assert.equal(names(d).at(-1),'needed');
  // The view that is being prepared overtakes everything sent in advance.
  d.started[0].finish();await turn();
  assert.equal(names(d).at(-1),'needed too');
  assert.equal(d.started.length,6);
  assert.equal(shaderLanes(device(),2).width,2);
});
test('a shader that is still compiling is never compiled twice at once',async()=>{
  const d=device(),lanes=shaderLanes(d,8);
  const first=lanes.ahead(pipe('a','shared')),twin=d.createRenderPipelineAsync(pipe('b','shared'));
  lanes.ahead(pipe('c'));
  assert.deepEqual(names(d),['a','c']);
  d.started[0].finish();
  assert.equal((await first).name,'a');await turn();
  assert.deepEqual(names(d),['a','c','b']);
  d.started[2].finish();
  assert.equal((await twin).name,'b');
});
test('stalled WebGPU jobs use the same descriptors once and late results cannot finish a twin',{timeout:2500},async()=>{
  class Jammed extends Device{
    fallback=[];
    createRenderPipeline(d){
      this.fallback.push(d.name);
      if(d.name==='a')this.started[0].finish();
      if(d.name==='bad')throw Error('unsupported');
      return {name:d.name,rebuilt:true};
    }
  }
  const d=new Jammed(),progress=[];
  let stalls=0;
  const lanes=shaderLanes(d,3,null,{stallMs:12,onStall:()=>stalls++});
  lanes.onProgress(v=>progress.push(v.done));
  const request=name=>d.createRenderPipelineAsync(pipe(name,'shared'));
  const first=request('a'),twin=request('b'),failed=assert.rejects(request('bad'),/unsupported/);
  await lanes.within(0);
  assert.deepEqual(await first,{name:'a',rebuilt:true});
  assert.deepEqual(await twin,{name:'b',rebuilt:true});
  await failed;
  assert.deepEqual(d.fallback,['a','b','bad']);
  assert.deepEqual(progress,[1,2,3]);
  assert.equal(stalls,1);
  assert.equal(lanes.left,0);
  lanes.close();
  assert.equal(d.createRenderPipelineAsync,Device.prototype.createRenderPipelineAsync);
});
test('a failed shader frees its lane, wakes its twin and reports to its caller only',async()=>{
  const d=device(),lanes=shaderLanes(d,8);
  const bad=lanes.ahead(pipe('bad','shared')),twin=lanes.ahead(pipe('twin','shared'));
  d.started[0].fail(Error('unsupported'));
  await assert.rejects(bad,/unsupported/);await turn();
  assert.deepEqual(names(d),['bad','twin']);
  d.started[1].finish();await twin;
  assert.equal(lanes.left,0);
  class Lost{createRenderPipelineAsync(){throw Error('lost')}}
  const left=shaderLanes(new Lost(),8);
  await assert.rejects(left.ahead(pipe('x')),/lost/);
  assert.equal(left.left,0);
});
test('Three may clear its descriptor as soon as the request returns',async()=>{
  const d=device();shaderLanes(d,2);
  for(const n of ['a','b','c'])d.createRenderPipelineAsync(pipe(n));
  const reused=pipe('d');
  d.createRenderPipelineAsync(reused);
  reused.name=null;reused.vertex=null;reused.fragment=null;reused.multisample.count=1;
  d.started.forEach(e=>e.finish());await turn();
  const late=d.started.at(-1).descriptor;
  assert.equal(late.name,'d');assert.equal(late.fragment.module,'fd');assert.equal(late.multisample.count,4);
});
test('waiting for the rest ends with the last shader, and closing restores the device',async()=>{
  const d=device(),lanes=shaderLanes(d,8);
  await lanes.within(0);
  let over=false;
  lanes.ahead(pipe('a'));lanes.ahead(pipe('b'));
  const rest=lanes.within(0).then(()=>{over=true});
  d.started[0].finish();await turn();
  assert.equal(over,false);
  d.started[1].finish();await rest;
  assert.equal(over,true);
  assert.equal(shaderLanes(d,8),null);
  lanes.close();
  assert.equal(d.createRenderPipelineAsync,Device.prototype.createRenderPipelineAsync);
  assert.equal(shaderLanes({},8),null);assert.equal(shaderLanes(null,8),null);
});
test('only patient work compiles in the background',async()=>{
  const calls=[];
  let ready;
  const backend={isWebGPUBackend:true,device:{createRenderPipelineAsync(){}}};
  Object.setPrototypeOf(backend,{createRenderPipeline(object,promises){
    calls.push([object.pipeline,!!promises]);
    promises?.push(new Promise(resolve=>{ready=resolve}));
  }});
  const renderer={backend};
  assert.equal(patient(renderer,()=>7),7);
  const state=learnPatience(renderer);
  backend.createRenderPipeline({pipeline:'seen'},null);
  assert.equal(patient(renderer,()=>{backend.createRenderPipeline({pipeline:'hidden'},null);return 8}),8);
  assert.throws(()=>patient(renderer,()=>{throw Error('stop')}),/stop/);
  backend.createRenderPipeline({pipeline:'seen again'},null);
  assert.deepEqual(calls,[['seen',false],['hidden',true],['seen again',false]]);
  assert(state.compiling.has('hidden'));
  ready();await turn();
  assert.equal(state.compiling.size,0);
  assert.equal(learnPatience(renderer),null);
  assert.equal(learnPatience({backend:{isWebGLBackend:true}}),null);
});

test('shader progress reports one completion each and observes new views',async()=>{
  const d=device(),lanes=shaderLanes(d,4),log=[];
  const off=lanes.onProgress(p=>log.push(p));
  const a=lanes.ahead(pipe('a')),b=lanes.ahead(pipe('b'));
  assert.deepEqual(log,[]);
  d.started[0].finish();await a;
  const c=d.createRenderPipelineAsync(pipe('c'));
  d.started[1].fail(Error('failed'));await assert.rejects(b,/failed/);
  d.started[2].finish();await c;
  off();
  const e=lanes.ahead(pipe('e'));
  d.started[3].finish();await e;
  assert.deepEqual(log,[{done:1,total:2},{done:2,total:3},{done:3,total:3}]);
  assert.equal(lanes.left,0);
  lanes.close();
});

test('a progress display cannot block the queue or outlive it',async()=>{
  const d=device(),lanes=shaderLanes(d,2);
  let n=0;
  lanes.onProgress(()=>{n++;throw Error('menu removed')});
  const all=Promise.all(['a','b','c'].map(name=>lanes.ahead(pipe(name))));
  d.started[0].finish();await turn();
  d.started[1].finish();await turn();
  lanes.onProgress(()=>n++);
  lanes.close();d.started[2].finish();
  await all;assert.equal(n,1);
});

test('critical shaders overtake samples without disturbing work already on the GPU',async()=>{
  const d=device(),lanes=shaderLanes(d,2);
  const tasks=['a','b','c','roll','fork','roof','party'].map(name=>d.createRenderPipelineAsync(pipe(name)));
  assert.deepEqual(names(d),['a','b','c']);
  lanes.prefer(new Set(['ffork','fparty']));
  for(let i=0;i<tasks.length;i++){
    d.started[i].finish();await turn();
  }
  await Promise.all(tasks);
  assert.deepEqual(names(d),['a','b','c','fork','party','roll','roof']);
  lanes.close();
});
