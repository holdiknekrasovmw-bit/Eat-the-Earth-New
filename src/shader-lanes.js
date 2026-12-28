// Three creates a shader on the first draw that needs it and waits. Work
// done inside patient() lets it compile in the background instead. Use
// this only for something that nobody can see yet.
const quiet=new WeakMap();
export function patient(renderer,work){
  const state=quiet.get(renderer);
  if(!state)return work();
  state.depth++;
  try{return work()}finally{state.depth--}
}
export function learnPatience(renderer){
  const {backend}=renderer,build=backend?.createRenderPipeline;
  // The WebGL2 fallback exposes the same promise-list contract, but
  // only when KHR_parallel_shader_compile is available. Without it
  // querying LINK_STATUS would block the UI for every single program.
  const parallel=backend?.isWebGLBackend&&backend.parallel?.COMPLETION_STATUS_KHR;
  if(!(parallel||backend?.isWebGPUBackend&&backend.device?.createRenderPipelineAsync)||
    typeof build!=='function'||Object.hasOwn(backend,'createRenderPipeline'))return null;
  const compiling=new Map(),state={depth:0,compiling};
  backend.createRenderPipeline=function(object,promises){
    if(promises||!state.depth)return build.call(this,object,promises);
    const {pipeline}=object,list=[];
    build.call(this,object,list);
    compiling.set(pipeline,Promise.all(list).then(()=>{compiling.delete(pipeline)}));
  };
  quiet.set(renderer,state);
  return state;
}
// A browser that has never seen the game compiles about 170 shaders, up
// to half a second each. Created the ordinary way they compile one after
// another, and hold the page and its GPU process for all of that time.
// The browser can compile them side by side instead. It paints the page
// with the same background threads, though, so a long queue would freeze
// the title. Keep fewer in flight than there are threads. What the next
// view needs overtakes everything that was only submitted in advance.
//
// Nearly all of the time goes into the fragment shader. A second pipeline
// that shares one is ready almost at once, but only after the first has
// finished. Compiled together, both would do the same work.
export function shaderLanes(device,cores=globalThis.navigator?.hardwareConcurrency||8,crew=null,
  {stallMs=8000,onStall}={}){
  const make=crew?.compile||device?.createRenderPipelineAsync;
  if(typeof make!=='function'||!Object.isExtensible(device)||
    Object.hasOwn(device,'createRenderPipelineAsync')){
    crew?.close();
    return null;
  }
  const width=crew?crew.width-1:Math.max(2,cores-4),urgent=[],early=[],compiling=new Map(),watching=new Set();
  let done=0,left=0,began=0,notify,timer,direct=false;
  // A native async request can stay pending even after the worker has
  // handed back its recipe. A full queue then blocks every subsequent
  // view. Measure silence across the whole queue, never total load time.
  function watch(){
    clearTimeout(timer);
    if(!compiling.size||direct||typeof device.createRenderPipeline!=='function')return;
    timer=setTimeout(()=>{
      direct=true;
      // Rebuild the same descriptors on the same WebGPU device. Keep
      // Three's existing promises and let a late original result lose
      // the race harmlessly. Subsequent submissions yield between jobs.
      for(const job of compiling.values())job.retry();
      onStall?.();
    },stallMs);
  }
  function onProgress(fn){
    notify=fn;
    return ()=>{if(notify===fn)notify=null};
  }
  function run(task){
    compiling.set(task.shader,task);
    const finish=settle=>value=>{
      if(compiling.get(task.shader)!==task)return;
      compiling.delete(task.shader);
      done++;left--;
      settle(value);
      for(const [list,twin] of task.twins.reverse())list.unshift(twin);
      pump();
      watch();
      for(const look of [...watching])look();
      // More pipelines can be discovered by later views. Report the
      // number seen so far, once per settled pipeline, without polling.
      if(notify)try{notify({done,total:done+left})}catch{notify=null}
    };
    const resolve=finish(task.resolve),reject=finish(task.reject);
    task.retry=()=>setTimeout(()=>{
      if(compiling.get(task.shader)!==task)return;
      try{resolve(device.createRenderPipeline(task.descriptor))}catch(error){reject(error)}
    },0);
    if(direct){task.retry();return}
    if(compiling.size===1)watch();
    let result;
    try{result=make.call(device,task.descriptor)}catch(error){result=Promise.reject(error)}
    result.then(resolve,reject);
  }
  function drain(list,limit){
    while(compiling.size<limit&&list.length){
      const task=list.shift(),same=compiling.get(task.shader);
      if(same)same.twins.push([list,task]);
      else run(task);
    }
  }
  // One lane is kept for the view that is being prepared now.
  function pump(){drain(urgent,width+1);drain(early,width)}
  function add(list,descriptor){
    const {vertex,fragment}=descriptor;
    const task={descriptor,shader:fragment?.module??vertex.module,twins:[]};
    const result=new Promise((resolve,reject)=>{task.resolve=resolve;task.reject=reject});
    // Every caller sees a failure through its own promise.
    result.catch(()=>{});
    began||=performance.now();
    left++;list.push(task);pump();
    return result;
  }
  // Reorder only jobs that have not started. A pipeline that shares a
  // fragment module with the first view benefits from the same priority.
  function prefer(modules){
    urgent.sort((a,b)=>Number(modules.has(b.shader))-Number(modules.has(a.shader)));
  }
  const ahead=descriptor=>add(early,descriptor);
  // Three clears its descriptor as soon as this returns.
  const request=descriptor=>add(urgent,{...descriptor,multisample:{...descriptor.multisample}});
  // Settles once the remaining shaders will be ready within this time.
  function within(ms){
    return new Promise(resolve=>{
      const look=()=>{
        if(left&&(!done||left/done*(performance.now()-began)>ms))return;
        watching.delete(look);resolve();
      };
      watching.add(look);look();
    });
  }
  // Work in the queue still finishes. New requests go straight to the browser.
  function close(){
    notify=null;
    if(device.createRenderPipelineAsync===request)delete device.createRenderPipelineAsync;
    crew?.close();
  }
  device.createRenderPipelineAsync=request;
  return {ahead,prefer,within,onProgress,close,width,get left(){return left}};
}
