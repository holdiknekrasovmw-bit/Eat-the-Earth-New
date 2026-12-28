import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {lights,uniform} from 'three/tsl';
import {movingShadows} from '../src/canopy.js';
import {CutDraws} from '../src/cut-draws.js';

// Build the real shadow nodes and compare the render lists without a GPU.
test('a fork shadow only walks its live casters and restores the surrounding pipeline',()=>{
  const renderer=new T.WebGPURenderer({canvas:{width:1,height:1}});
  renderer._bindings={getSharedBindGroup:group=>group};
  renderer.backend.capabilities.getUniformBufferLimit=()=>65536;
  renderer.hasCompatibility=()=>true;renderer.hasFeature=()=>false;
  renderer.shadowMap.enabled=true;
  const scene=new T.Scene(),sun=new T.DirectionalLight(),camera=new T.PerspectiveCamera();
  camera.coordinateSystem=T.WebGPUCoordinateSystem;
  const tree=new T.Mesh(new T.BoxGeometry(2,5,3),new T.MeshStandardMaterial());
  tree.castShadow=tree.receiveShadow=tree.userData.sway=true;
  const reaching=new T.Group(),piece=new T.Group(),castLight=new T.DirectionalLight();
  const hand={castLight,castGain:uniform(1),reaching};
  const shadow=castLight.shadow;
  shadow.camera.layers.set(3);shadow.mapSize.set(1152,1152);
  sun.castShadow=castLight.castShadow=true;
  const oldCuts=new T.Group();
  scene.add(sun,tree,oldCuts,reaching);
  reaching.add(piece);
  const blade=new T.Mesh(new T.BoxGeometry(.05,.09,.01),new T.MeshBasicMaterial());
  blade.layers.set(3);blade.castShadow=true;blade.frustumCulled=false;
  reaching.add(blade);
  movingShadows(scene,sun,{time:0},{shadow:6656,lite:false,hand,localShadows:true});
  const builder=new T.WGSLNodeBuilder(tree,renderer);
  builder.scene=scene;builder.camera=camera;builder.lightsNode=lights([sun]);builder.build();
  const node=builder.updateBeforeNodes.find(n=>n.isShadowNode&&n.light===castLight);
  assert(node);
  let visits=0,scope;
  const layers=oldCuts.layers,test=layers.test;
  layers.test=function(mask){visits++;return test.call(this,mask)};
  const standard=renderer.drawingPipeline;
  function collect(pipeline,eye){
    const objects=[],list={begin(){},finish(){},pushLight(){},push(o,g,m,order,z){
      objects.push([o.id,g.id,m.id,order,z]);
    }};
    pipeline.begin(eye,{});
    pipeline.beginRenderList(list);
    pipeline.project(scene,eye,0,list,null);
    pipeline.finishRenderList(list);
    return objects;
  }
  renderer.render=(world,eye)=>{
    assert.equal(world,scene);assert.equal(eye,shadow.camera);
    const all=collect(standard,eye);
    visits=0;
    const filtered=collect(renderer.drawingPipeline,eye);
    assert.deepEqual(filtered,all);scope=filtered.map(x=>x[0]);
  };
  function draw(pipeline,expectedVisits=0){
    scene.updateMatrixWorld(true);
    renderer.drawingPipeline=pipeline;
    node.renderShadow({renderer,scene});
    assert.equal(renderer.drawingPipeline,pipeline);
    assert.equal(visits,expectedVisits);
    return scope;
  }
  assert.deepEqual(draw(standard),[blade.id]);
  const packed=new CutDraws(),leaf=blade.clone();
  leaf.material=new T.MeshStandardMaterial({alphaTest:.4});
  piece.add(leaf);
  assert.deepEqual(draw(packed),[leaf.id,blade.id]);
  piece.visible=false;assert.deepEqual(draw(packed),[blade.id]);
  piece.visible=true;leaf.removeFromParent();
  reaching.visible=false;assert.deepEqual(draw(standard),[]);
  reaching.visible=true;
  shadow.camera.layers.enable(1);
  draw(packed,1);
  shadow.camera.layers.set(3);
  const other=new class extends T.StandardDrawingPipeline{}();
  draw(other,1);
  const group=new T.Group();scene.add(group);group.add(reaching);
  draw(packed,1);
  scene.add(reaching);
  renderer.render=()=>{throw Error('interrupted')};
  assert.throws(()=>node.renderShadow({renderer,scene}),/interrupted/);
  assert.equal(renderer.drawingPipeline,packed);
});
