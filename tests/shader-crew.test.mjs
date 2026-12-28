import test from 'node:test';
import assert from 'node:assert/strict';
import {shaderCrew,describer} from '../src/shader-crew.js';
import {shaderLanes} from '../src/shader-lanes.js';
const turn=()=>new Promise(r=>setTimeout(r,0));
class Device{
  log=[];limits={maxBufferSize:7};features=new Set(['x']);
  createBindGroupLayout(d){return {group:d}}
  createPipelineLayout(d){return {layout:d}}
  createShaderModule(d){return {code:d.code}}
  createRenderPipelineAsync(d){this.log.push(d);return Promise.resolve({pipe:d.label})}
}
function team(){
  const hired=[];
  return {hired,worker(){const w={sent:[],postMessage(m){this.sent.push(m)},terminate(){this.over=true}};hired.push(w);return w}};
}
const pipe=(d,label,code=label)=>({label,layout:d.createPipelineLayout({bindGroupLayouts:[d.createBindGroupLayout({entries:[{binding:0,visibility:2,buffer:{}}]})]}),
  vertex:{module:d.createShaderModule({code:'v'}),entryPoint:'main',buffers:[{arrayStride:12}]},
  fragment:{module:d.createShaderModule({code}),entryPoint:'main',targets:[{format:'rgba16float'}]},multisample:{count:4}});
test('a worker builds the same pipeline before the page asks for it',async()=>{
  const d=new Device(),t=team(),crew=shaderCrew(d,{cores:4,wanted:true,worker:t.worker});
  const p=pipe(d,'a'),result=crew.compile(p);
  assert.equal(d.log.length,0);
  const [start,job]=t.hired[0].sent;
  assert.deepEqual(start,{limits:{maxBufferSize:7},features:['x']});
  assert.deepEqual(structuredClone(job.recipe),{label:'a',multisample:{count:4},layout:[{entries:[{binding:0,visibility:2,buffer:{}}]}],
    vertex:{module:'v',entryPoint:'main',buffers:[{arrayStride:12}]},fragment:{module:'a',entryPoint:'main',targets:[{format:'rgba16float'}]}});
  t.hired[0].onmessage({data:{id:job.id,ok:true}});
  assert.deepEqual(await result,{pipe:'a'});assert.equal(d.log[0],p);
});
test('a broken, silent or missing worker never holds a shader back',async()=>{
  const d=new Device(),t=team(),crew=shaderCrew(d,{cores:2,wanted:true,worker:t.worker,patience:20});
  const a=crew.compile(pipe(d,'a')),b=crew.compile(pipe(d,'b')),c=crew.compile(pipe(d,'c'));
  assert.deepEqual(await c,{pipe:'c'});
  t.hired[0].onerror();assert.deepEqual(await a,{pipe:'a'});
  assert.deepEqual(await b,{pipe:'b'});
  assert.ok(t.hired.every(w=>w.over));
  const e=shaderCrew(new Device(),{wanted:true,worker(){throw Error('blocked')}});
  assert.deepEqual(await e.compile({label:'e',layout:'auto',vertex:{module:{}}}),{pipe:'e'});
});
test('closing sends everyone home and restores the device',async()=>{
  const d=new Device(),t=team(),crew=shaderCrew(d,{cores:4,wanted:true,worker:t.worker});
  const a=crew.compile(pipe(d,'a'));crew.close();
  assert.deepEqual(await a,{pipe:'a'});
  assert.ok(t.hired[0].over);assert.ok(!Object.hasOwn(d,'createShaderModule'));
  assert.deepEqual(await crew.compile(pipe(d,'z')),{pipe:'z'});assert.equal(t.hired.length,1);
});
test('only Safari needs a crew, and the lanes are as wide as it is',async()=>{
  assert.equal(shaderCrew(new Device(),{wanted:false}),null);
  const d=new Device(),t=team(),lanes=shaderLanes(d,8,shaderCrew(d,{cores:6,wanted:true,worker:t.worker}));
  assert.equal(lanes.width,5);
  for(let i=0;i<9;i++)lanes.ahead(pipe(d,'p'+i));
  assert.equal(t.hired.length,5);
  lanes.close();await turn();assert.ok(t.hired.every(w=>w.over));
});
test('objects made before the crew arrived are left to the page',()=>{
  const d=new Device(),p=pipe(d,'old'),notes=describer(d);
  assert.equal(notes.recipe(p),null);assert.ok(notes.recipe(pipe(d,'new')));
});

test('a blocked frame does not repeatedly create workers after setup fails',async()=>{
  const d=new Device(),t=team();
  const crew=shaderCrew(d,{cores:4,wanted:true,worker(){
    const w=t.worker();w.postMessage=()=>{throw Error('blocked')};return w;
  }});
  for(const name of ['a','b','c'])assert.deepEqual(await crew.compile(pipe(d,name)),{pipe:name});
  assert.equal(t.hired.length,1);assert.ok(t.hired[0].over);
  crew.close();
});

test('failed transfer, missing worker GPU and malformed messages fall back on the main device',async()=>{
  const d=new Device(),t=team(),crew=shaderCrew(d,{cores:3,wanted:true,worker:t.worker});
  const a=crew.compile(pipe(d,'a'));
  t.hired[0].onmessage({data:{unavailable:true}});
  assert.deepEqual(await a,{pipe:'a'});
  const b=crew.compile(pipe(d,'b'));
  t.hired[1].onmessageerror();assert.deepEqual(await b,{pipe:'b'});
  const c=crew.compile(pipe(d,'c')),third=t.hired[2];
  third.onmessage({data:{id:third.sent[1].id,ok:true}});await c;
  third.postMessage=()=>{throw new Error('cannot transfer')};
  assert.deepEqual(await crew.compile(pipe(d,'d')),{pipe:'d'});
  assert.ok(t.hired.every(w=>w.over));assert.equal(t.hired.length,3);
  crew.close();
});

test('a reload closes each GPU worker while a cached page keeps its crew',async t=>{
  const host=new EventTarget(),previous=globalThis.window;
  globalThis.window=host;
  t.after(()=>{if(previous===undefined)delete globalThis.window;else globalThis.window=previous});
  const d=new Device(),team1=team(),crew=shaderCrew(d,{cores:2,wanted:true,worker:team1.worker});
  const tasks=['a','b'].map(name=>crew.compile(pipe(d,name)));
  host.dispatchEvent(Object.assign(new Event('pagehide'),{persisted:true}));
  assert.ok(team1.hired.every(w=>!w.over));
  host.dispatchEvent(Object.assign(new Event('pagehide'),{persisted:false}));
  assert.ok(team1.hired.every(w=>w.over));assert.equal(Object.hasOwn(d,'createShaderModule'),false);
  assert.deepEqual(await Promise.all(tasks),[{pipe:'a'},{pipe:'b'}]);
});

test('a device already managing its own queue keeps its original methods',()=>{
  const d=new Device(),t=team(),original=d.createShaderModule;
  d.createRenderPipelineAsync=d.createRenderPipelineAsync.bind(d);
  const crew=shaderCrew(d,{cores:4,wanted:true,worker:t.worker});
  assert.equal(shaderLanes(d,4,crew),null);assert.equal(d.createShaderModule,original);
  assert.equal(t.hired.length,0);
});

test('a new session can prepare the opening with a previous street layout on the same GPU',()=>{
  const d=new Device(),initial=describer(d);
  const old=pipe(d,'a');initial.stop();
  const next=describer(d),foreign=describer(new Device());
  assert.equal(next.recipe(old).fragment.module,'a');
  assert.equal(foreign.recipe(old),null);
  next.stop();foreign.stop();
});
