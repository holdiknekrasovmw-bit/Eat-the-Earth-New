import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three/webgpu';
import {lights} from 'three/tsl';
import {V} from '../src/lib.js';
import {Batch} from '../src/grove-shapes.js';
import {spray,leafy} from '../src/grove-sprays.js';
import {summerBreeze} from '../src/breeze.js';
import {dressSurfaces} from '../src/surfaces.js';
import {canopyShadows,movingShadows} from '../src/canopy.js';
import {spoon} from '../src/tear.js';
import {split} from '../src/scoop.js';

function sprig(far){
  const b=new Batch();
  spray(b,V(),V(0,1,0),V(1,0,0),1,V(0,0,1),new T.Color(),0,far);
  return b.geometry();
}
function coverage(g){
  const {position:p}=g.attributes,ix=g.index.array;
  let front=0,back=0;
  for(let j=0;j<ix.length;j+=3){
    const [a,b,c]=[0,1,2].map(k=>V().fromBufferAttribute(p,ix[j+k]));
    const z=b.sub(a).cross(c.sub(a)).z;
    if(z>0)front+=z;
    else back-=z;
  }
  assert(front>0);
  assert(Math.abs(front-back)<1e-5);
  return front;
}

test('both sides of folded sprigs cast the same silhouette before and after a cut',()=>{
  const tool=spoon(V(.16,.46,.05),V(0,0,1),V(0,1,0),.2,721);
  for(const far of [false,true]){
    const g=sprig(far),original=coverage(g);
    const {rest,take}=split(g,tool,false,true);
    assert(coverage(rest)<original);
    assert(coverage(take)<original);
  }
});

test('moving and cut leaf shaders place the receiver toward each light and keep solid crown shading',t=>{
  const saved=globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas=class {
    getContext(){return new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})})}
  };
  t.after(()=>{
    if(saved===undefined)delete globalThis.OffscreenCanvas;
    else globalThis.OffscreenCanvas=saved;
  });
  const scene=new T.Scene(),lot=new T.Group(),sun=new T.DirectionalLight();
  sun.castShadow=true;scene.add(sun,lot);
  const leaves=new T.Mesh(sprig(false),leafy());
  const crown=new T.Mesh(new T.BoxGeometry(),new T.MeshLambertMaterial({
    name:'Painted foliage',side:T.DoubleSide,shadowSide:T.BackSide}));
  const single=new T.Mesh(new T.PlaneGeometry(),new T.MeshLambertMaterial({side:T.DoubleSide}));
  for(const o of [leaves,crown,single]){
    o.geometry.computeBoundingSphere();
    o.castShadow=o.receiveShadow=o.userData.tree=true;
    lot.add(o);
  }
  const wind=summerBreeze(scene,[lot]);
  dressSurfaces(scene);canopyShadows(scene);
  movingShadows(scene,sun,wind,{shadow:6656,localShadows:true});
  assert.equal(single.material.side,T.DoubleSide);
  assert.equal(single.material.shadowSide,null);
  assert.equal(crown.material.shadowSide,T.BackSide);
  const renderer=new T.WebGPURenderer({canvas:{width:1,height:1}});
  renderer._bindings={getSharedBindGroup:g=>g};
  renderer.backend.capabilities.getUniformBufferLimit=()=>65536;
  renderer.hasCompatibility=()=>true;renderer.hasFeature=()=>false;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const camera=new T.PerspectiveCamera();
  camera.coordinateSystem=T.WebGPUCoordinateSystem;
  const cut=new T.Mesh(leaves.geometry,leaves.material.userData.staticSkin);
  cut.receiveShadow=cut.castShadow=true;
  for(const obj of [leaves,cut,crown]){
    if(obj!==crown){
      assert.equal(obj.material.shadowSide,T.FrontSide);
      assert.equal(obj.material.alphaTest,.37);
      assert.equal(obj.material.maskShadowNode,leaves.material.maskShadowNode);
    }
    const b=new T.WGSLNodeBuilder(obj,renderer);
    b.scene=scene;b.camera=camera;b.lightsNode=lights([sun]);b.build();
    const passes=b.updateBeforeNodes.filter(node=>node.isShadowNode).length;
    // Both the live and cut materials need the local patch for shadows
    // from pieces moving through the canopy.
    assert.equal(passes,4);
    assert.equal(b.fragmentShader.match(/textureSampleCompare\(/g).length,passes*5);
    const offsets=b.fragmentShader.match(/shadowPositionWorld = \( shadowPositionWorld \+/g);
    assert.equal(offsets?.length??0,obj===crown?0:passes);
  }
});
