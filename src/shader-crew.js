// Safari compiles the shaders of one device strictly one after another,
// even the asynchronous ones. A first visit spent forty seconds on that.
// Every worker with a device of its own gets its own queue, though, and
// the system keeps what any of them compiled. Let a crew of workers build
// each pipeline first. The page then asks for the same one, and has it in
// a few milliseconds. The crew never supplies a pipeline itself: if a
// worker fails, the page compiles that shader as it always did.
import {isWebKit} from './webkit.js';

// Runs inside a worker, from its own source text.
function crewMember(){
  let device;
  const built=new Map();
  const once=(kind,value,make)=>{
    const key=kind+JSON.stringify(value);
    if(!built.has(key))built.set(key,make());
    return built.get(key);
  };
  const ready=async({limits,features})=>{
    const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
    device=await adapter.requestDevice({requiredLimits:limits,requiredFeatures:features});
    device.lost.then(()=>postMessage({unavailable:true}));
  };
  let start;
  onmessage=async({data})=>{
    if(data.limits){
      start=ready(data);
      start.catch(()=>postMessage({unavailable:true}));
      return;
    }
    let ok=false;
    try{
      await start;
      const {layout,vertex,fragment,...rest}=data.recipe;
      const stage=s=>s&&{...s,module:device.createShaderModule({code:s.module})};
      await device.createRenderPipelineAsync({...rest,
        layout:layout==='auto'?layout:once('layout',layout,()=>device.createPipelineLayout({
          bindGroupLayouts:layout.map(g=>once('group',g,()=>device.createBindGroupLayout(g)))})),
        vertex:stage(vertex),...(fragment?{fragment:stage(fragment)}:{})});
      ok=true;
    }catch{}
    postMessage({id:data.id,ok});
  };
}

// Remembers how layouts and shaders were made, to describe a pipeline in
// plain data. WebGPU objects themselves can't be sent to a worker.
// A later New game can share layouts with a restored street. Remember
// their descriptions across worker sessions without retaining GPU objects.
const devices=new WeakMap();
export function describer(device){
  let made=devices.get(device);
  if(!made)devices.set(device,made=new WeakMap());
  const names=['createBindGroupLayout','createPipelineLayout','createShaderModule'];
  const plain=value=>JSON.parse(JSON.stringify(value));
  const describe=[
    d=>plain(d),
    d=>{const list=Array.from(d.bindGroupLayouts,g=>made.get(g));return list.every(Boolean)?list:null},
    d=>d.code
  ];
  const hooks=names.map((name,i)=>{
    const original=device[name];
    return function(descriptor){
      const note=describe[i](descriptor),result=original.call(device,descriptor);
      if(note)made.set(result,note);
      return result;
    };
  });
  names.forEach((name,i)=>{device[name]=hooks[i]});
  return {
    recipe({layout,vertex,fragment,...rest}){
      const known=layout==='auto'?layout:made.get(layout);
      const stage=s=>{
        const code=made.get(s.module);
        return code&&{...plain({...s,module:null}),module:code};
      };
      const v=stage(vertex),f=fragment&&stage(fragment);
      return known&&v&&(!fragment||f)?{...plain(rest),layout:known,vertex:v,...(f?{fragment:f}:{})}:null;
    },
    stop(){names.forEach((name,i)=>{if(device[name]===hooks[i])delete device[name]})}
  };
}

function hire(){
  const url=URL.createObjectURL(new Blob(['('+crewMember+')()'],{type:'text/javascript'}));
  try{return new Worker(url)}finally{setTimeout(()=>URL.revokeObjectURL(url),10000)}
}

export function shaderCrew(device,{cores=globalThis.navigator?.hardwareConcurrency||4,
  wanted=isWebKit(),worker=hire,patience=15000}={}){
  const make=device?.createRenderPipelineAsync;
  if(!wanted||typeof make!=='function'||typeof Worker==='undefined'&&worker===hire||!Object.isExtensible(device))return null;
  const width=Math.max(2,Math.min(8,cores)),idle=[],crew=[],jobs=new Map();
  const notes=describer(device);
  let count=0,closed=false,blocked=false;
  const limits={};
  for(const k in device.limits){const v=device.limits[k];if(typeof v==='number')limits[k]=v}
  const start={limits,features:Array.from(device.features||[])};
  function settle(id){
    const job=jobs.get(id);
    if(!job)return;
    jobs.delete(id);clearTimeout(job.timer);
    if(!closed&&!job.member.gone)idle.push(job.member);
    job.done();
  }
  // Whatever happens to a worker, nobody may wait for it in vain.
  function dismiss(member){
    if(member.gone)return;
    member.gone=true;member.worker.terminate();
    const at=idle.indexOf(member);
    if(at>=0)idle.splice(at,1);
    for(const [id,job] of jobs)if(job.member===member)settle(id);
  }
  function member(){
    if(idle.length)return idle.pop();
    if(blocked||crew.length>=width)return null;
    let one;
    try{
      one={worker:worker(),gone:false};
      crew.push(one);
      one.worker.onmessage=({data})=>data.unavailable?dismiss(one):settle(data.id);
      one.worker.onerror=one.worker.onmessageerror=()=>dismiss(one);
      one.worker.postMessage(start);
      return one;
    }catch{
      // An embedded page can disallow workers even if the constructor
      // exists. Do not try to open another device for every shader.
      blocked=true;
      if(one)dismiss(one);
      return null;
    }
  }
  // The same call as the device's own, only sooner done.
  function compile(descriptor){
    const recipe=!closed&&notes.recipe(descriptor),one=recipe&&member();
    if(!one)return make.call(device,descriptor);
    return new Promise(done=>{
      const id=++count;
      jobs.set(id,{member:one,done,timer:setTimeout(()=>dismiss(one),patience)});
      try{one.worker.postMessage({id,recipe})}catch{dismiss(one)}
    }).then(()=>make.call(device,descriptor));
  }
  // A reload during warmup can leave several GPU devices overlapping
  // the replacement page. Cached pages can still resume their launches.
  function leave(event){if(!event.persisted)close()}
  globalThis.window?.addEventListener('pagehide',leave);
  function close(){
    if(closed)return;
    globalThis.window?.removeEventListener('pagehide',leave);
    closed=true;notes.stop();
    for(const one of crew)dismiss(one);
  }
  return {compile,close,width};
}
