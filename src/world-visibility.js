// Look only at the world depth texture. Sky has depth writes off and the
// utensil has its own target. One thread, nine samples, four bytes back;
// never copy the full buffer or wait for the GPU in the animation loop.
async function depthReader(device,multisampled,reversed){
  const module=device.createShaderModule({code:`
    @group(0) @binding(0) var world: texture_depth_${multisampled?'multisampled_':''}2d;
    @group(0) @binding(1) var<storage, read_write> result: u32;
    @compute @workgroup_size(1) fn checkWorld() {
      let size = vec2i(textureDimensions(world));
      result = 1u;
      for (var y = -1; y <= 1; y++) {
        for (var x = -1; x <= 1; x++) {
          let p = size / 2 + vec2i(x, y) * (size / 32);
          if (textureLoad(world, p, 0) ${reversed?'> 0.0':'< 1.0'}) { result = 2u; }
        }
      }
    }`});
  const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'checkWorld'}});
  return async texture=>{
    let output,read;
    try{
      output=device.createBuffer({size:4,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
      read=device.createBuffer({size:4,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST});
      const bindings=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
        {binding:0,resource:texture.createView({aspect:'depth-only'})},
        {binding:1,resource:{buffer:output}}
      ]});
      const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass();
      pass.setPipeline(pipeline);pass.setBindGroup(0,bindings);pass.dispatchWorkgroups(1);pass.end();
      encoder.copyBufferToBuffer(output,0,read,0,4);
      device.queue.submit([encoder.finish()]);
      await read.mapAsync(GPUMapMode.READ);
      // An unexecuted command leaves zero, never evidence of a missing map.
      return new Uint32Array(read.getMappedRange())[0];
    }finally{read?.destroy();output?.destroy()}
  };
}

// Three r187 resolves an asynchronous render-pipeline request even if the
// driver rejected it. The sky and hand have their own shaders, so a frame
// where they drew successfully can still have no playable scenery.
export function worldVisibility({renderer,scene,camera,lights,main,issue,expected,unavailable,
  reader=depthReader}){
  const {backend}=renderer;
  const rejected=new WeakSet();
  if(backend.isWebGLBackend&&renderer.debug){
    const prior=renderer.debug.onShaderError;
    renderer.debug.onShaderError=function(gl,program,...shaders){
      rejected.add(program);
      if(prior)return prior.call(this,gl,program,...shaders);
      console.error('WebGL shader link failed',gl.getProgramInfoLog(program));
    };
  }
  let reduced=false,frames=0;
  function reduce(reason){
    if(reduced)return false;
    reduced=true;
    // Replace the shared volume, moving foliage and contact shadow samples
    // with the normal hemisphere and a single directional shadow. Changing
    // the light set gives Three new shader keys, including for future cuts.
    lights.indirect?.light.removeFromParent();
    lights.hemi.intensity=.69;
    lights.moving=null;
    const shadow=lights.sun.shadow;
    // Three r187 only selects its built-in shadow if the custom node is
    // undefined. A null override emits a literal "null" in the shader.
    delete shadow.shadowNode;
    shadow.camera.layers.enable(0);
    shadow.needsUpdate=true;
    scene.environmentNode=null;
    main?.refreshShadows(renderer);
    issue(reason);
    return true;
  }
  function inspect(){
    if(reduced)return false;
    // Ignore the cinematic and utensil scenes, offscreen shadow cameras,
    // and isolated failures on a special material.
    const failures=new Set();
    let count=0,missing=0;
    for(const item of renderer._objects?._renderObjects||[]){
      if(item.scene!==scene||item.camera!==camera||!item.pipeline||
         !item.material?.isMeshStandardMaterial||item.material.transparent)continue;
      count++;
      const data=backend.get(item.pipeline);
      if(data.error||rejected.has(data.programGPU)){
        missing++;
        failures.add(item.pipeline);
      }
    }
    return failures.size>=3&&missing*2>=count&&reduce(backend.isWebGPUBackend?
      'WebGPU world shader fallback':'WebGL world shader fallback');
  }
  // A render exception can happen only after Continue, when the regular
  // draw path takes over from the loading passes. Use the original meshes
  // and a single sun. The simulation, stroke log and camera stay intact.
  function recover(){
    if(!main||main.directGeometry)return false;
    main.directGeometry=true;
    main.stream=main.arrival=null;
    reduce('Restored world lighting fallback');
    issue('Restored world direct draw');
    return true;
  }
  // Some drivers accept every shader and silently draw nothing. Only
  // sample on frames where the centre ray hits an actual opaque surface.
  // A resize, a stale frame or an unavailable diagnostic is inconclusive.
  let pending=false,read,empty=0,next=4,unlit=false;
  let done=!main||!backend.isWebGPUBackend||!backend.device?.createComputePipelineAsync;
  async function check(texture){
    pending=true;
    try{
      if(!read){
        read=await reader(backend.device,texture.sampleCount>1,renderer.reversedDepthBuffer);
        return; // use a fresh gameplay frame after asynchronous compilation
      }
      const prior=reduced;
      const result=await read(texture);
      if(prior!==reduced||texture!==backend.get(main.renderTarget.depthTexture).texture||!expected())return;
      if(result!==1){done=true;return}
      if(++empty<2)return;
      empty=0;
      if(reduce('World depth fallback'))return;
      if(!unlit){
        // Bypass the shared draw buffers and all comparison samplers.
        // The workbench spotlight casts shadows too. Exclude every
        // shadow light to give Three an unambiguous new shader key.
        unlit=main.directGeometry=true;
        scene.traverse(o=>{if(o.isLight&&o.castShadow)o.visible=false});
        lights.hemi.intensity=3.4;
        scene.environment=null;
        main.refreshShadows(renderer);
        issue('World geometry fallback');
        return;
      }
      done=true;
      unavailable();
    }catch{done=true} // Device loss has its own recovery handler.
    finally{pending=false;next=frames+5}
  }
  function frame(){
    // New game can start on the birthday close-up. Check again after
    // returning to the street, including delayed driver notifications.
    if((reduced||frames>=90)&&done)return;
    frames++;
    if(frames===1||frames===8||frames===30||frames===90)inspect();
    if(done||pending||frames<next)return;
    next=frames+15;
    if(main.coveredByCabin||!expected())return;
    const texture=backend.get(main.renderTarget.depthTexture).texture;
    if(texture&&texture.width>1&&texture.height>1)check(texture);
  }
  return {inspect,frame,recover};
}
