import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import RenderObjects from 'three/src/renderers/common/RenderObjects.js';
import {releaseCut} from '../src/cut-lifetime.js';
import {CutDraws} from '../src/cut-draws.js';
import {TerrainPass} from '../src/terrain-view.js';
import {stageCuts} from '../src/stage.js';
import {disposePayload} from '../src/scoop.js';
import {impression} from '../src/impression.js';
import {printField,response} from '../src/pressure.js';

// Exercise the real Three registry and disposal listeners, without
// requiring a GPU or asking Three to compile a material in Node.
function registry(){
  const noop=()=>{},renderer={_currentSourceMaterial:null,contextNode:{id:1,version:0}};
  const objects=new RenderObjects(renderer,
    {getCustomProgramCacheKey:()=>'',getCacheKey:()=>1,delete:noop},
    {deleteVertexState:noop,deleteNodeAttributes:noop},{delete:noop},{deleteForRender:noop},{});
  const scene=new T.Scene(),lens=new T.PerspectiveCamera(),sun=new T.OrthographicCamera();
  const shadow=new T.MeshDepthMaterial(),lights=new T.EventDispatcher(),a={},b={};
  function submit(mesh){
    objects.get(mesh,mesh.material,scene,lens,lights,a,null);
    renderer._currentSourceMaterial=mesh.material;
    objects.get(mesh,shadow,scene,sun,lights,b,null,'shadow');
    renderer._currentSourceMaterial=null;
  }
  return {submit,get count(){return objects._renderObjects.size}};
}

test('retiring a cut releases eye and shadow draws without unloading shared paint or breaking undo',()=>{
  const draws=registry(),owner=new T.Mesh(new T.PlaneGeometry());
  let materials=0,buffers=0;
  owner.material.addEventListener('dispose',()=>materials++);
  owner.geometry.addEventListener('dispose',()=>buffers++);
  draws.submit(owner);
  for(let i=0;i<256;i++){
    const copy=owner.clone(false);
    draws.submit(copy);
    assert.equal(draws.count,4);
    releaseCut(copy,true);
    assert.equal(draws.count,2);
  }
  assert.equal(buffers,0);
  releaseCut(owner);
  assert.equal(draws.count,0);
  draws.submit(owner);
  assert.equal(draws.count,2);
  releaseCut(owner);
  assert.equal(draws.count,0);
  assert.equal(buffers,2);
  assert.equal(materials,0);
});

function patches(n){
  const root=new T.Group(),material=new T.MeshStandardMaterial();
  root.name='Excavations';
  for(let i=0;i<n;i++){
    const g=new T.PlaneGeometry().translate(i,0,0);
    g.setAttribute('color',new T.BufferAttribute(new Float32Array(12),3));
    const o=new T.Mesh(g,material);
    o.tile={};root.add(new T.Group().add(o));
  }
  return root;
}

test('packing retires the original draws, verifies restored masks and frees the last proxy',()=>{
  const draws=registry(),cuts=new CutDraws(),root=patches(36);
  for(const p of root.children)draws.submit(p.children[0]);
  cuts.prepare(root);
  assert.equal(draws.count,8); // last four remain separate
  const visible=()=>{
    const output=[],list={begin(){},push(o){output.push(o)}};
    cuts.beginRenderList(list);
    for(const p of root.children){
      const o=p.children[0];
      cuts.pushRenderItem(list,o,o.geometry,o.material,0,0,null,null);
    }
    return output;
  };
  const packed=visible();
  assert.equal(packed.length,5);
  draws.submit(packed[0]);
  const mesh=root.children[9].children[0],index=mesh.geometry.index;
  const saved=index.array.slice();
  index.array.fill(0);index.needsUpdate=true;
  assert.equal(visible()[1],mesh);
  index.array.set(saved);index.needsUpdate=true;
  assert.deepEqual(visible(),packed);
  for(const p of root.children.slice(0,31))releaseCut(p.children[0]);
  assert.equal(draws.count,10);
  releaseCut(root.children[31].children[0]);
  assert.equal(draws.count,8);
  assert.equal(cuts.used,0);
  for(const p of root.children.slice(32))releaseCut(p.children[0]);
  assert.equal(draws.count,0);
});

test('pressure marks are reused across frames and retired only when the tool lifts',()=>{
  const draws=registry(),field=printField(),handle=new T.Group(),surface=impression(new T.PerspectiveCamera(),field);
  const skin=new T.Mesh(new T.PlaneGeometry(.5,.5)),point=new T.Vector3();
  const b={skin,point,body:1,radius:.046,travel:.84,reaction:response('dessert','velvet'),touched:true};
  const tracks=[-.009,-.003,.003,.009].map(x=>[new T.Vector3(x,0,.023),new T.Vector3(x,0,-.014)]);
  for(let i=0;i<8;i++)field.measure(tracks,handle,point,new T.Vector3(0,0,1),.014,1/60,b);
  const draw=surface.show(b),patch=skin.children[0];
  draws.submit(patch);
  draw.restore();
  assert.equal(draws.count,2);
  surface.show(b);
  assert.equal(skin.children[0],patch);
  surface.clear();
  assert.equal(draws.count,0);
  assert.equal(skin.children.length,0);
});

test('undo across the packing threshold keeps surviving batches until their last cut retires',()=>{
  const scene=new T.Scene(),pass=new TerrainPass(scene,new T.PerspectiveCamera());
  const renderer=new T.WebGPURenderer({canvas:{width:640,height:480}}),prior=renderer.drawingPipeline;
  const root=patches(64);scene.add(root);
  pass.prepareCuts(root);
  assert(pass.cuts.used>0);
  root.remove(root.children.at(-1));
  renderer.render=()=>assert.equal(renderer.drawingPipeline,pass.cuts);
  pass.updateBefore({renderer});
  assert.equal(renderer.drawingPipeline,prior);
  for(const p of root.children)releaseCut(p.children[0]);
  renderer.render=()=>assert.equal(renderer.drawingPipeline,prior);
  pass.updateBefore({renderer});
});

test('canceled staging retires preview meshes and a committed forkful lives until consumed',()=>{
  const draws=registry(),street=new T.Scene(),hand={scene:new T.Scene()},stage=stageCuts(street,hand);
  const piece=mesh=>({root:new T.Group().add(mesh)});
  const source=new T.Mesh(new T.PlaneGeometry()),bit=piece(source);
  bit.tag={parts:[bit]};
  let buffers=0;
  source.geometry.addEventListener('dispose',()=>buffers++);
  const result={bit:piece(new T.Mesh(new T.PlaneGeometry())),parts:[piece(source.clone(false))]};
  stage.step({bit,result});
  for(const scene of [street,hand.scene])scene.traverse(o=>{if(o.isMesh)draws.submit(o)});
  const biteMesh=result.bit.root.children[0];
  assert.equal(result.contactViews.get(biteMesh).geometry,biteMesh.geometry);
  assert.equal(draws.count,6); // remainder, lifted piece and paired street view
  stage.clear();
  assert.equal(draws.count,6);
  stage.discard();
  assert.equal(draws.count,0);
  assert.equal(buffers,0);
  const bite=piece(new T.Mesh(new T.PlaneGeometry()));
  stage.step({bit,result:{bit:bite,parts:[]}});
  draws.submit(bite.root.children[0]);
  stage.done();
  assert.equal(draws.count,2);
  disposePayload(bite);
  assert.equal(draws.count,0);
});
