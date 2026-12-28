import {test} from 'node:test';
import assert from 'node:assert/strict';
import {WebGPUBackend} from 'three/webgpu';
import {startShaders} from '../src/start-shaders.js';
const opts={temporal:true,ambient:true,glow:true,bounce:3};
function fixture(fail=false){
  const records=[],shaderIds=new Set(),bindings=new Set(),layouts=new Set();
  let depth=0,batches=0;
  const device={
    limits:{maxSamplersPerShaderStage:16,maxSampledTexturesPerShaderStage:16,maxBindingsPerBindGroup:1000,maxVertexBuffers:8},
    pushErrorScope(kind){assert.equal(kind,'validation');depth++},
    popErrorScope(){depth--;batches++;return Promise.resolve(null)},
    createBindGroupLayout(d){assert(Array.isArray(d.entries));bindings.add(d);return d},
    createPipelineLayout(d){assert(d.bindGroupLayouts.every(b=>bindings.has(b)));layouts.add(d);return d},
    createShaderModule(d){
      assert(d.code.includes('@vertex')||d.code.includes('@fragment'));
      const module={code:d.code};shaderIds.add(module);return module;
    },
    createRenderPipelineAsync(d){
      assert.equal(depth,1);assert(layouts.has(d.layout));
      assert(shaderIds.has(d.vertex.module));assert(shaderIds.has(d.fragment.module));
      assert(d.vertex.module.code.includes('@vertex'));assert(d.fragment.module.code.includes('@fragment'));
      records.push(d);
      return fail?Promise.reject(Error('unsupported')):Promise.resolve(d);
    }
  };
  const backend=new WebGPUBackend({canvas:{}});
  backend.device=device;
  return {renderer:{backend},records,get active(){return depth},get batches(){return batches},
    get modules(){return shaderIds.size}};
}
function browser(t,hardwareConcurrency=8){
  const old=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{hardwareConcurrency}});
  t.after(()=>old?Object.defineProperty(globalThis,'navigator',old):delete globalThis.navigator);
}
test('the early shader work skips unsupported or constrained devices',t=>{
 browser(t);
 const {renderer}=fixture();
 for(const opts2 of [{lite:true},{temporal:false},{ambient:false},{glow:false},{bounce:0}]){
   assert.equal(startShaders(renderer,{...opts,...opts2},false),undefined);
 }
 const {backend}=renderer;
 for(const replacement of [{isWebGPUBackend:false},{compatibilityMode:true},{device:null},
   {device:{...backend.device,limits:{maxSamplersPerShaderStage:8}}},
   {device:{...backend.device,limits:{...backend.device.limits,maxVertexBuffers:5}}},
   {device:{...backend.device,adapterInfo:{isFallbackAdapter:true}}}]){
   assert.equal(startShaders({backend:{...backend,...replacement}},opts,true),undefined);
 }
 navigator.hardwareConcurrency=4;
 assert.equal(startShaders(renderer,opts,true),undefined);
});
test('only launch-specific shader descriptors are queued and rejection cannot block play',async t=>{
 browser(t);
 async function record(intro,fail=false){
   const f=fixture(fail);
   const release=startShaders(f.renderer,opts,intro);
   assert.equal(typeof release,'function');await release.submitted;release();
   assert.equal(f.active,0);
   assert(f.batches>1);
   return f.records;
 }
 const saved=await record(false),fresh=await record(true),unsupported=await record(false,true);
 assert(saved.length>20);
 assert(fresh.length>saved.length);
 for(const list of [fresh,saved]){
   assert(list.some(p=>p.vertex.buffers.length===6&&p.vertex.module.code.includes('glaze')),
     'the outer skin of a compound piece needs its own shader before the first wide cut');
 }
 assert.equal(unsupported.length,saved.length);
});
test('a failed module leaves no open validation scope',async t=>{
  browser(t);
  const f=fixture();
  f.renderer.backend.device.createShaderModule=()=>{throw Error('device lost')};
  const release=startShaders(f.renderer,opts,true);
  await release.submitted;
  assert.equal(f.active,0);
  assert.equal(f.records.length,0);
  release();
});

function program(backend,stage,code){
  const p={code,stage,name:'test'};
  backend.createProgram(p);
  const data=backend.get(p).module;
  assert.equal(data.entryPoint,'main');
  return data.module;
}
test('r187 reuses only matching compiled modules on their original device during launch',async t=>{
  browser(t);
  const f=fixture(),{backend}=f.renderer;
  const release=startShaders(f.renderer,opts,false);
  await release.submitted;
  const count=f.modules;
  for(const desc of f.records)for(const stage of ['vertex','fragment']){
    const m=desc[stage].module;
    assert.equal(program(backend,stage,m.code),m);
  }
  assert(count>100);
  assert.equal(f.modules,count);
  const m=f.records[0].vertex.module;
  assert.notEqual(program(backend,'vertex',m.code+'\n'),m);
  const d=backend.device;
  backend.device=fixture().renderer.backend.device;
  assert.notEqual(program(backend,'vertex',m.code),m);
  backend.device=d;
  release();
  assert.equal(Object.hasOwn(backend,'createProgram'),false);
  assert.notEqual(program(backend,'vertex',m.code),m);
});
test('rejected and pending pipelines leave normal program creation intact',async t=>{
  browser(t);
  for(const pending of [false,true]){
    const f=fixture(true),{backend}=f.renderer;
    let resolve;
    if(pending){
      const flight=new Promise(r=>{resolve=r});
      backend.device.createRenderPipelineAsync=d=>{f.records.push(d);return flight};
    }
    const release=startShaders(f.renderer,opts,false);
    await release.submitted;
    const m=f.records[0].fragment.module;
    assert.notEqual(program(backend,'fragment',m.code),m);
    release();
    resolve?.({});
    await Promise.resolve();
    assert.notEqual(program(backend,'fragment',m.code),m);
  }
});
test('yielding closes scopes, and release stops outstanding submission batches',async t=>{
  browser(t);
  const f=fixture(),saved=Object.getOwnPropertyDescriptor(globalThis,'scheduler');
  t.after(()=>saved?Object.defineProperty(globalThis,'scheduler',saved):delete globalThis.scheduler);
  let active;
  Object.defineProperty(globalThis,'scheduler',{configurable:true,value:{
    yield(){active=f.active;release();return Promise.resolve()}
  }});
  const release=startShaders(f.renderer,opts,true);
  await release.submitted;
  assert.equal(active,0);
  assert.equal(f.batches,1);
  assert(f.records.length>0&&f.records.length<=24);
  assert.equal(Object.hasOwn(f.renderer.backend,'createProgram'),false);
});
test('a single slow device call gives the next task a turn before another descriptor',async t=>{
  browser(t);
  const f=fixture(),{backend}=f.renderer;
  let now=0;
  t.mock.method(performance,'now',()=>now);
  const submit=backend.device.createRenderPipelineAsync;
  backend.device.createRenderPipelineAsync=descriptor=>{
    now+=12;
    return submit(descriptor);
  };
  const saved=Object.getOwnPropertyDescriptor(globalThis,'scheduler');
  t.after(()=>saved?Object.defineProperty(globalThis,'scheduler',saved):delete globalThis.scheduler);
  Object.defineProperty(globalThis,'scheduler',{configurable:true,value:{yield:()=>Promise.resolve()}});
  const release=startShaders(f.renderer,opts,false);
  await release.submitted;
  release();
  assert(f.records.length>20);
  assert.equal(f.batches,f.records.length);
});
