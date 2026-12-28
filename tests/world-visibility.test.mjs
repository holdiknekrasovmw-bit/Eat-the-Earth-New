import {test} from 'node:test';
import assert from 'node:assert/strict';
import {worldVisibility} from '../src/world-visibility.js';

function fixture({gpu=true,values=[]}={}){
  const scene={environment:{},environmentNode:{}},camera={},issues=[],items=new Set();
  const depth={texture:{width:512,height:512,sampleCount:4}};
  const main={renderTarget:{depthTexture:depth},refreshShadows(){state.renewed++}};
  const lights={hemi:{isLight:true,intensity:.10},indirect:{light:{removeFromParent(){state.detached++}}},
    moving:{},sun:{isLight:true,castShadow:true,shadow:{shadowNode:{},camera:{layers:{enable(){}}}}},
    workshop:{isLight:true,castShadow:true}};
  scene.traverse=visit=>[lights.hemi,lights.sun,lights.workshop].forEach(visit);
  const state={expected:true,detached:0,compiled:0,sampled:0,renewed:0,failed:0,logged:0};
  const backend={device:{createComputePipelineAsync(){}},isWebGPUBackend:gpu,isWebGLBackend:!gpu,get:p=>p};
  const renderer={backend,_objects:{_renderObjects:items},reversedDepthBuffer:true,
    debug:{onShaderError(){state.logged++}}};
  const watch=worldVisibility({renderer,scene,camera,lights,main,issue:s=>issues.push(s),
    expected:()=>state.expected,unavailable(){state.failed++},
    async reader(device,msaa,reversed){
      Object.assign(state,{msaa,reversed});state.compiled++;
      return async()=>{state.sampled++;return values.shift()};
    }});
  function mesh(error,overrides={}){
    const item={scene,camera,pipeline:{programGPU:{},error},material:{isMeshStandardMaterial:true},...overrides};
    items.add(item);
    return item.pipeline;
  }
  async function frames(n=45){
    while(n--){watch.frame();await Promise.resolve()}
  }
  return {watch,state,mesh,scene,frames,depth,renderer,main,lights,issues};
}

test('a restored scene can stop using shared geometry once and retain a valid shadow',()=>{
  const {watch,main,lights,state}=fixture();
  main.stream=main.arrival={};
  assert(watch.recover());
  assert(!watch.recover());
  assert(main.directGeometry);
  assert.equal(main.stream,null);assert.equal(main.arrival,null);
  assert.equal(lights.sun.shadow.shadowNode,undefined);
  assert.equal(lights.sun.castShadow,true);
  assert.equal(state.renewed,1);
});

test('stale shadow, hand and cinematic failures do not downgrade a working street',()=>{
  const {watch,state,mesh}=fixture();
  for(let i=0;i<8;i++){
    mesh(true,{scene:{}});mesh(true,{camera:{}});
    mesh(true,{material:{isMeshStandardMaterial:true,transparent:true}});
  }
  const repeated=mesh(true);
  for(let i=0;i<8;i++)mesh(true,{pipeline:repeated});
  assert.equal(watch.inspect(),false);
  assert.equal(state.detached,0);
});

test('widespread rejected pipelines renew the world once, keeping the sun and GPU',()=>{
  const {watch,state,mesh,lights,issues,renderer}=fixture();
  mesh(true);mesh(true);mesh(true);mesh(false);
  assert.equal(watch.inspect(),true);
  assert.equal(watch.inspect(),false);
  assert.equal(lights.sun.castShadow,true);
  assert.equal(lights.sun.shadow.shadowNode,undefined);
  assert.equal(lights.hemi.intensity,.69);
  assert.equal(state.detached,1);assert.equal(state.renewed,1);
  assert.deepEqual(issues,['WebGPU world shader fallback']);
  assert(renderer.backend.isWebGPUBackend);
});

test('existing WebGL fallback records failed links without disabling prior logging',()=>{
  const {watch,state,mesh,renderer,issues}=fixture({gpu:false});
  for(let i=0;i<4;i++)renderer.debug.onShaderError({},mesh(false).programGPU);
  assert.equal(state.logged,4);
  assert.equal(watch.inspect(),true);
  assert.deepEqual(issues,['WebGL world shader fallback']);
});

test('a healthy world performs just one depth read and keeps all effects',async()=>{
  const {frames,state,main}=fixture({values:[2]});
  main.coveredByCabin=true;
  await frames();main.coveredByCabin=false;
  state.expected=false;await frames();
  assert.equal(state.compiled,0);
  state.expected=true;await frames(500);
  assert(state.msaa&&state.reversed);
  assert.equal(state.compiled,1);assert.equal(state.sampled,1);
  assert.equal(state.detached,0);
});

test('one blank frame, an unexecuted command or a failed read is inconclusive',async()=>{
  for(const values of [[1,2],[0],[1,Promise.reject(new Error('lost device'))]]){
    const {state,frames}=fixture({values});
    await frames();
    assert.equal(state.detached,0);
    assert.equal(state.failed,0);
  }
});

test('ignore a blank result returned after a resize or while no longer aiming at a target',async()=>{
  for(const resize of [true,false]){
    let resolve;
    const {state,depth,frames}=fixture({values:[new Promise(done=>{resolve=done}),1,2]});
    await frames(20);assert.equal(state.sampled,1);
    if(resize)depth.texture={...depth.texture};else state.expected=false;
    resolve(1);await frames(4);state.expected=true;await frames();
    assert.equal(state.sampled,3);assert.equal(state.detached,0);
  }
});

test('persistent silent misses retry lighting, then direct geometry, with bounded recovery',async()=>{
  for(const failures of [2,4,6]){
    const {frames,state,main,lights,issues}=fixture({values:[...Array(failures).fill(1),2]});
    await frames(200);
    assert.deepEqual(issues,failures===2?['World depth fallback']:['World depth fallback','World geometry fallback']);
    assert.equal(!!main.directGeometry,failures>=4);
    assert.equal(lights.workshop.visible===false,failures>=4);
    assert.equal(lights.sun.visible===false,failures>=4);
    assert.notEqual(lights.hemi.visible,false);
    assert.equal(state.failed,failures===6?1:0);
    assert.equal(state.sampled,Math.min(6,failures+1));
  }
});
