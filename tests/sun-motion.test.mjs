import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {lights} from 'three/tsl';
import {V,rng} from '../src/lib.js';
import {sunlight} from '../src/day.js';
import {localShade} from '../src/canopy.js';
import {SunMotion} from '../src/sun-motion.js';
import {CutDraws} from '../src/cut-draws.js';

// Intercept only the WebGPU calls. Exercise real light matrices, frustum
// clipping and renderer state, including the reversed depth clear value.
async function setup(){
  const sun=new T.DirectionalLight(),{shadow}=sun,{camera}=shadow;
  sun.position.copy(sunlight).multiplyScalar(106);
  Object.assign(camera,{left:-69,right:69,top:54,bottom:-49,near:1,far:206,
    coordinateSystem:T.WebGPUCoordinateSystem,_reversedDepth:true});
  camera.layers.set(1);camera.updateProjectionMatrix();
  sun.updateMatrixWorld(true);sun.target.updateMatrixWorld(true);
  shadow.autoUpdate=false;shadow.needsUpdate=true;
  shadow.mapSize.set(6656,4968);shadow.updateMatrices(sun);
  const map=new T.RenderTarget(6656,4968);
  map.depthTexture=new T.DepthTexture(6656,4968);
  const renderer=new T.WebGPURenderer({canvas:{width:1,height:1},reversedDepthBuffer:true});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  renderer._textures=new Map([[map,{depthInitialized:true}]]);
  renderer.drawingPipeline=new CutDraws();
  const trace=[],pipeline={},gpu={format:'depth24plus',createView:()=>view},view={};
  renderer.backend.get(map.depthTexture).texture=gpu;
  renderer.backend.device={
    createShaderModule:({code})=>({code}),
    async createRenderPipelineAsync(desc){
      assert.equal(desc.depthStencil.format,gpu.format);
      assert.equal(desc.depthStencil.depthCompare,'always');
      assert(desc.depthStencil.depthWriteEnabled);
      return pipeline;
    },
    createCommandEncoder(){
      return {
        beginRenderPass({colorAttachments,depthStencilAttachment:a}){
          assert.deepEqual(colorAttachments,[]);
          assert.deepEqual(a,{view,depthLoadOp:'load',depthStoreOp:'store'});
          return {
            setScissorRect(...v){trace.push(v)},
            setPipeline(p){assert.equal(p,pipeline)},
            draw(n){trace.push(n)},
            end(){}
          };
        },
        finish(){return 'clear'}
      };
    },
    queue:{submit(buffers){trace.push(...buffers)}}
  };
  const motion=new SunMotion();
  motion.remember(renderer,camera,map);
  const a=new T.Box3(V(13,-2,-40),V(17,3,-36)),b=new T.Box3(V(3,-2,9),V(15,4,25));
  motion.request(a);motion.request(b);
  assert(!motion.canPatch(renderer,shadow,map));
  await Promise.resolve();
  assert(motion.canPatch(renderer,shadow,map));
  return {sun,renderer,map,motion,shadow,camera,a,b,trace,gpu};
}

test('the changed rays cover both sides of the street with the original sun projection',async()=>{
  const {renderer,map,motion,camera,a,b,trace}=await setup();
  const projection=camera.projectionMatrix.clone(),prior=renderer.drawingPipeline;
  const {x,y,width,height}=motion.scissor;
  const scissor=map.scissor.clone();
  assert(width*height<.17*map.width*map.height);
  const random=rng(21);
  motion.render(renderer,map,()=>{
    assert.deepEqual(trace,[motion.scissor.toArray(),3,'clear']);
    assert.equal(renderer.autoClearDepth,false);
    assert.equal(map.scissorTest,true);
    assert(map.scissor.equals(motion.scissor));
    assert.equal(renderer.drawingPipeline,motion);
    motion.begin(camera,{});
    const casters=[],list={begin(){},push(o){casters.push(o)}};
    motion.beginRenderList(list);
    assert.equal(prior.pass,1);
    const item=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
    item.layers.set(1);
    a.getCenter(item.position);item.updateMatrixWorld();
    motion.project(item,camera,0,list);
    assert.equal(casters.length,0);
    item.castShadow=true;
    motion.project(item,camera,0,list);
    assert.equal(casters.length,1);
    item.position.set(.95,.98,.5).unproject(camera);
    item.updateMatrixWorld();
    motion.project(item,camera,0,list);
    assert.equal(casters.length,1);
    for(const box of [a,b]){
      const {min,max}=box;
      for(const i of [min.x,max.x])for(const j of [min.y,max.y])for(const k of [min.z,max.z]){
        const v=V(i,j,k).project(camera),u=(1+v.x)*map.width/2,w=(1-v.y)*map.height/2;
        assert(u>=x&&u<x+width&&w>=y&&w<y+height);
      }
    }
    // Every ray that can hit this patch must survive culling, including
    // casters between the sun and the moving piece or far underneath it.
    for(let i=0;i<2000;i++){
      const u=(x+random()*width)*2/map.width-1;
      const v=1-(y+random()*height)*2/map.height;
      const p=V(u,v,.001+.998*random()).unproject(camera);
      assert(motion._frustum.containsPoint(p));
    }
    assert(!motion._frustum.containsPoint(V(.95,.98,.5).unproject(camera)));
    assert(camera.projectionMatrix.equals(projection));
  });
  assert.equal(renderer.autoClearDepth,true);
  assert.equal(renderer.drawingPipeline,prior);
  assert.equal(map.scissorTest,false);
  assert(map.scissor.equals(scissor));
});

test('the patch rejects changed surfaces, large sweeps, stale projections and unsupported shadows',async()=>{
  const {renderer,map,motion,shadow,camera}=await setup();
  const ready=()=>motion.canPatch(renderer,shadow,map);
  for(const [target,key,value] of [
    [renderer,'reversedDepthBuffer',false],[renderer.shadowMap,'type',T.VSMShadowMap],
    [renderer.shadowMap,'transmitted',true],[map,'width',4096],[map,'scissorTest',true],
    [renderer._textures.get(map),'depthInitialized',false],
    [renderer.backend.get(map.depthTexture),'texture',{}],[camera.layers,'mask',1],
    [camera.projectionMatrix.elements,0,.001]
  ]){
    const old=target[key];target[key]=value;assert(!ready());target[key]=old;assert(ready());
  }
  motion.request(new T.Box3(V(-75,-75,-75),V(75,75,75)));
  assert(!ready());
  motion.reset();assert(!motion.pending);
  motion.dispose();assert(!ready());
});

test('the full shadow node preserves its scissor and an intervening invalidation wins',async()=>{
  const {renderer,sun,shadow,camera,a,b,trace,gpu}=await setup();
  const scene=new T.Scene(),eye=new T.PerspectiveCamera();
  const receiver=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());
  receiver.receiveShadow=true;sun.castShadow=true;scene.add(sun,receiver);
  eye.coordinateSystem=T.WebGPUCoordinateSystem;
  renderer._bindings={getSharedBindGroup:group=>group};
  renderer.backend.capabilities.getUniformBufferLimit=()=>65536;
  renderer.hasCompatibility=()=>true;renderer.hasFeature=()=>false;
  const wind={time:1},local=localShade(sun,wind);
  shadow.shadowNode=local.shade;
  const builder=new T.WGSLNodeBuilder(receiver,renderer);
  builder.scene=scene;builder.camera=eye;builder.lightsNode=lights([sun]);builder.build();
  const node=builder.updateBeforeNodes.find(n=>n.isShadowNode&&n.light===sun);
  const target=node.shadowMap;
  renderer.backend.get(target.depthTexture).texture=gpu;
  renderer._textures.set(target,{depthInitialized:true});
  const draws=[];
  let lastFull;
  renderer.render=(world,view)=>{
    assert.equal(world,scene);assert.equal(view,camera);
    assert.equal(renderer.getRenderTarget(),target);
    if(target.scissorTest){
      assert.equal(camera.userData.treeTime,lastFull);
      assert.notEqual(wind.time,lastFull);
      assert.deepEqual(target.scissor.toArray(),trace.at(-3));
      assert(target.scissor.width<target.width);
      assert.equal(renderer.autoClearDepth,false);
    }else{
      assert(!('treeTime' in camera.userData));
      lastFull=wind.time;
    }
    draws.push(target.scissorTest);
  };
  function paint(frameId){
    wind.time=frameId;
    node.updateBefore({scene,renderer,camera:eye,frameId});
    assert(!('treeTime' in camera.userData));
    assert.equal(wind.time,frameId);
    assert(!target.scissorTest);
    assert(renderer.autoClearDepth);
  }
  paint(1);
  await Promise.resolve();
  assert(local.sweep(a));assert(local.sweep(b));paint(2);
  assert(local.sweep(a));shadow.needsUpdate=true;paint(3);
  paint(4);
  assert(local.sweep(a));paint(5);
  assert.deepEqual(draws,[false,true,false,true]);
});
