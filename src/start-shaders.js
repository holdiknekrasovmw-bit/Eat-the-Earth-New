import {REVISION,WebGPUBackend} from 'three/webgpu';
import {decodeBytes} from './decode-bytes.js';
import encoded from './pipeline-recipes.js';

// In r187 createProgram creates one module with no hints and entry point
// "main". Reuse only that exact work, on the same device, until launch ends.
// Three still computes every binding, render state and real pipeline itself.
function borrowModules(backend,device,compiled){
  const original=backend.createProgram;
  if(REVISION!=='187'||!(backend instanceof WebGPUBackend)||
    original!==WebGPUBackend.prototype.createProgram||Object.hasOwn(backend,'createProgram')||
    !Object.isExtensible(backend))return;
  function createProgram(program){
    const module=this===backend&&this.device===device&&
      (program.stage==='vertex'||program.stage==='fragment')&&compiled.get(program.code);
    if(!module)return original.call(this,program);
    this.get(program).module={module,entryPoint:'main'};
  }
  backend.createProgram=createProgram;
  return ()=>{if(backend.createProgram===createProgram)delete backend.createProgram};
}

// Submit the immutable street pipelines while the CPU is building the
// actual scene. Never substitute a pipeline into Three. WebGPU can reuse
// compiled code for identical descriptors, and handles every other variant
// normally. The game does not depend on a cache hit or wait on this work.
const turns=new WeakMap();
export function startShaders(renderer,options,intro,lanes){
  const backend=renderer.backend,d=backend?.device;
  if(!backend?.isWebGPUBackend||backend.compatibilityMode||options.lite||
    !options.temporal||!options.ambient||!options.glow||!options.bounce||
    !d?.createRenderPipelineAsync||!d.pushErrorScope||!d.popErrorScope||
    d.adapterInfo?.isFallbackAdapter||typeof DecompressionStream==='undefined'||
    globalThis.navigator?.hardwareConcurrency<=4||globalThis.navigator?.deviceMemory<4)return;
  const limits=d.limits;
  if(!limits||limits.maxSamplersPerShaderStage<16||limits.maxSampledTexturesPerShaderStage<16||
    limits.maxBindingsPerBindGroup<33||limits.maxVertexBuffers<6)return;

  let open=true;
  const first=[],later=[],compiled=new Map();
  const restore=borrowModules(backend,d,compiled);
  const submit=lanes?lanes.ahead:descriptor=>d.createRenderPipelineAsync(descriptor);
  const lend=(...list)=>{for(const m of list)compiled.set(m.code,m.module)};
  async function prepare(){
    const stream=new Blob([decodeBytes(encoded)]).stream().pipeThrough(new DecompressionStream('deflate'));
    const recipe=await new Response(stream).json();
    if(!open)return;
    const groups=[],layouts=[],modules=[];
    const bind=i=>groups[i]??=d.createBindGroupLayout(recipe.groups[i]);
    const layout=i=>layouts[i]??=d.createPipelineLayout({
      bindGroupLayouts:recipe.layouts[i].bindGroupLayouts.map(bind)
    });
    function module(i){
      if(modules[i])return modules[i];
      const code=recipe.code[i].map(line=>recipe.lines[line]).join('\n');
      return modules[i]={code,module:d.createShaderModule({code})};
    }
    const name=intro?'fresh':'restored',list=recipe[name];
    const queue=list.concat(recipe[name+'Later']);
    // Async pipelines still parse WGSL and validate descriptors on the
    // calling thread. Submit in short bursts so scene construction and
    // painting can proceed while the GPU process compiles earlier batches.
    // Never hold a validation scope across a yield into the real renderer.
    for(let j=0;open&&j<queue.length;){
      const deadline=performance.now()+6,end=Math.min(j+24,queue.length);
      d.pushErrorScope('validation');
      try{
        do{
          const turn=j>=list.length,p=recipe.pipes[queue[j++]];
          const v=module(p.vertex.module),f=module(p.fragment.module);
          p.layout=layout(p.layout);
          p.vertex.module=v.module;p.fragment.module=f.module;
          // The lanes know what is still compiling. Three can ask for the
          // same shaders meanwhile and gets them as soon as they are done.
          if(lanes&&restore)lend(v,f);
          submit(p).then(pipeline=>{
            if(turn)later.push(pipeline);
            else if(open)first.push(pipeline);
            // A rejected or still pending pipeline cannot supply modules.
            if(open&&restore)lend(v,f);
          },()=>{
            for(const m of [v,f])if(compiled.get(m.code)===m.module)compiled.delete(m.code);
          });
        }while(j<end&&performance.now()<deadline);
      }finally{d.popErrorScope().catch(()=>{})}
      if(j<queue.length)await (globalThis.scheduler?.yield?.()??new Promise(r=>setTimeout(r,0)));
    }
  }
  const release=()=>{
    open=false;first.length=0;compiled.clear();restore?.();
    // Retain only a few shaders for first turns toward trees and roofs.
    turns.set(renderer,later);
  };
  // Observable for diagnostics only. Nothing on the launch path awaits it.
  release.submitted=prepare().catch(()=>{});
  return release;
}
