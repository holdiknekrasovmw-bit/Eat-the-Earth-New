import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {lights,uniform} from 'three/tsl';
import {movingShadows,refitSun} from '../src/canopy.js';
import {sunlight} from '../src/day.js';
import {V,fade} from '../src/lib.js';
import {planetRadius} from '../src/dimensions.js';
import {CutDraws} from '../src/cut-draws.js';

function streetSun(){
  const sun=new T.DirectionalLight();
  sun.position.copy(sunlight).multiplyScalar(106);
  Object.assign(sun.shadow.camera,{left:-69,right:69,top:54,bottom:-49,near:1,far:206});
  sun.shadow.mapSize.set(6656,4968);
  return sun;
}

test('walking and successive pavement bites reuse the street map until the edge of its margin',()=>{
  function count(positions,needsFit){
    const sun=streetSun(),camera=sun.shadow.camera;
    let refreshes=0;
    for(const [x,z] of positions){
      const up=V(x,planetRadius,z).normalize(),q=new T.Quaternion().setFromUnitVectors(V(0,1,0),up);
      const look=V(x,0,z);
      look.lerp(V(0,3,0),1-fade(13,52,look.length()));
      const point=sunlight.clone().applyQuaternion(q).multiplyScalar(106).add(look);
      if(needsFit(sun,look,point,up,1,1)){
        sun.target.position.copy(look);sun.position.copy(point);camera.up.copy(up);
        refreshes++;
      }
      assert(sun.target.position.distanceTo(look)<=3);
      assert.equal(sun.shadow.mapSize.x,6656);
      assert.equal(camera.right-camera.left,138);
    }
    return refreshes;
  }
  const old=(sun,look,point)=>sun.target.position.distanceTo(look)>.47||sun.position.distanceTo(point)>.52;
  const street=Array.from({length:841},(_,i)=>[0,i*.1-42]);
  const sidewalk=Array.from({length:6},(_,i)=>[20.7-i*.45,39.22]);
  assert(count(street,refitSun)<count(street,old)*.25);
  assert.equal(count(sidewalk,refitSun),1);
  assert(count(sidewalk,old)>=4);
});

test('pending redraws, growth, rotation and giant-scale travel retain full sun refits',()=>{
  const sun=streetSun(),look=V(1,0,0),point=sun.position.clone().add(look),up=V(0,1,0);
  assert.equal(refitSun(sun,look,point,up,1,1),false);
  sun.shadow.needsUpdate=true;
  assert.equal(refitSun(sun,look,point,up,1,1),true);
  sun.shadow.needsUpdate=false;
  assert.equal(refitSun(sun,look,point,up,1.006,1),true);
  assert.equal(refitSun(sun,look,point,V(.001,1,0),1,1),true);
  assert.equal(refitSun(sun,look,point.clone().addScalar(.01),up,1,1),true);
  assert.equal(refitSun(sun,look,point,up,2.01,2.01),true);
});

test('wind and foot shadows skip old ground cuts while preserving the full live caster list',()=>{
  const renderer=new T.WebGPURenderer({canvas:{width:1,height:1}});
  renderer._bindings={getSharedBindGroup:group=>group};
  renderer.backend.capabilities.getUniformBufferLimit=()=>65536;
  renderer.hasCompatibility=()=>true;renderer.hasFeature=()=>false;renderer.shadowMap.enabled=true;
  const scene=new T.Scene(),sun=streetSun(),camera=new T.PerspectiveCamera();
  camera.coordinateSystem=T.WebGPUCoordinateSystem;
  const street=new T.Group(),valley=new T.Group(),cuts=new T.Group();
  cuts.name='Excavations';
  scene.add(sun,street,valley);
  const tree=new T.Mesh(new T.BoxGeometry(2,5,3),new T.MeshStandardMaterial());
  tree.frustumCulled=false;tree.castShadow=tree.receiveShadow=true;
  const terrain=tree.clone();valley.add(terrain);
  tree.userData.sway=true;street.add(tree);
  const stepLight={light:new T.DirectionalLight(),gain:uniform(1)};
  stepLight.light.shadow.camera.layers.set(4);
  sun.castShadow=stepLight.light.castShadow=true;
  const moving=movingShadows(scene,sun,{time:0},{shadow:6656,lite:false,stepLight});
  const foot=terrain.clone(),actor=terrain.clone();
  for(const o of [foot,actor])o.layers.enable(4);
  scene.add(cuts,foot,actor);
  let visits=0;
  const priorTest=terrain.layers.test;
  for(const o of [terrain,cuts])o.layers.test=function(layers){visits++;return priorTest.call(this,layers)};
  const builder=new T.WGSLNodeBuilder(tree,renderer);
  builder.scene=scene;builder.camera=camera;builder.lightsNode=lights([sun]);builder.build();
  const prior=renderer.drawingPipeline=new CutDraws();
  function collect(pipeline,eye){
    const result=[],list={begin(){},finish(){},pushLight(){},push(o){result.push(o.id)}};
    pipeline.begin(eye,{});pipeline.beginRenderList(list);pipeline.project(scene,eye,0,list,null);
    pipeline.finishRenderList(list);return result;
  }
  let drawn;
  renderer.render=(world,eye)=>{
    const all=collect(prior,eye);visits=0;
    drawn=collect(renderer.drawingPipeline,eye);
    assert.deepEqual(drawn,all);
  };
  function draw(light){
    const node=builder.updateBeforeNodes.find(n=>n.isShadowNode&&n.light===light);
    node.renderShadow({renderer,scene});
    assert.equal(renderer.drawingPipeline,prior);
    return drawn;
  }
  scene.updateMatrixWorld(true);
  for(const light of moving.samples){
    assert.deepEqual(draw(light),[tree.id]);assert.equal(visits,0);
    street.visible=false;assert.deepEqual(draw(light),[]);street.visible=true;
  }
  assert.deepEqual(draw(stepLight.light),[foot.id,actor.id]);assert.equal(visits,0);
  actor.removeFromParent();assert.deepEqual(draw(stepLight.light),[foot.id]);
  stepLight.light.shadow.camera.layers.enable(1);
  draw(stepLight.light);assert.equal(visits,2);
});
