import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import * as T from 'three/webgpu';
import {Streetscape} from '../src/plan.js';
import {groundMaterials,roadways} from '../src/paving.js';
import {edibleGround} from '../src/ground.js';
import {groundLining,surfaceAt} from '../src/crust.js';
import {stageCuts} from '../src/stage.js';
import {requestStreet,cutStreet,finishStreet} from '../src/street-cut.js';
import {shape} from '../src/transfer.js';
import {pastry} from '../src/recipes.js';

const up=new T.Vector3(-1,0,-.025).normalize();
function street(parallel){
  const scene=new T.Scene(),hand={scene:new T.Scene()},staged=stageCuts(scene,hand);
  const world={geo:{depth:(_x,y)=>-y}},seen=new Set();
  roadways(scene,groundMaterials({road:null,pavement:null,turf:null,bark:null}));
  const ground=edibleGround({scene,map:new Streetscape(),world,tags:[]});
  const history=[];
  function take(x,z,i,toolId='honey'){
    const stroke={tool:toolId,body:4.1,biteScale:6.04,detail:18,plunge:1.2,
      press:.604,cant:-.53,rake:.702,edge:[-.02757,-.01275,.02114,.00215]};
    const ray=new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0));
    const hit=ray.intersectObjects([...ground.targets,ground.root])[0];
    const cell=ground.hit(hit,stroke.body),seed=79119+i,rev=ground.revision;
    let paving;
    if(parallel){
      paving=ground.plan(cell,seed,up,stroke,true);
      const job=structuredClone(requestStreet(paving,seen)),buffers=[];
      const {tool,triangles,older,step,profile}=paving;
      const brush=shape(structuredClone(tool.params));
      const pair=groundLining(brush,older,surfaceAt(triangles),step,world.geo,profile);
      const reply=cutStreet(job,brush,triangles,step,pair.peel,null,buffers);
      const data=structuredClone(reply,{transfer:[...new Set(buffers)]});
      paving.epoch=rev;
      paving.prepared={...pair,...finishStreet(paving,data)};
      for(let j=0;j<8;j++){
        staged.clear();staged.step({cell,paving});
        scene.updateMatrixWorld();hand.scene.updateMatrixWorld();
      }
      staged.done();
      assert.equal(ground.revision,rev);
    }
    const cut=ground.take(cell,seed,up,stroke,paving);
    history.push(cut.undo);
    const geometry=inspect(cut.bit.root);
    cut.release();
    return {geometry,volume:cut.bit.volume};
  }
  const inspect=p=>p.children.map(m=>{
    const {attributes,index}=m.geometry;
    return [m.material.name,m.castShadow,m.receiveShadow,index.array,attributes.position.array,
      attributes.normal.array,attributes.uv.array,attributes.color.array];
  });
  return {take,undo(){history.pop()()},state:()=>[
    ground.layers.filter(f=>f.hidden).map(f=>[f.count,f.hidden]),
    ground.root.children.map(inspect),ground.eaten
  ]};
}
test('live worker cuts match local paving, exposed fillings and previous edges through undo',()=>{
  const local=street(false),threaded=street(true);
  let i=0;
  for(const [x,z,id] of [[20,39.3],[20,38.7],[20,39],[20.2,39.1,'plum'],[22,42.27],[21.94,42.43],[11,44]]){
    assert.deepEqual(threaded.take(x,z,i,id),local.take(x,z,i,id));
    const sizes=g=>g.state()[1].map(p=>p.map(m=>m[3].length));
    assert.deepEqual(sizes(threaded),sizes(local),'cut '+i);
    assert.deepEqual(threaded.state(),local.state());
    i++;
  }
  while(i-->0){
    threaded.undo();local.undo();
    assert.deepEqual(threaded.state(),local.state());
  }
});
test('common fillings reuse each shader graph, with independent flavor values',()=>{
  for(const held of [false,true]){
    const a=pastry('vanilla',held),b=pastry('berry',held);
    assert.equal(a.colorNode,b.colorNode);
    assert.notEqual(a.colorNode,pastry('roll',held).colorNode);
    assert.notEqual(a.colorNode,pastry('birthday',held).colorNode);
    assert.notEqual(a.userData.cake.getHex(),b.userData.cake.getHex());
    assert.notEqual(a.userData.fruit,b.userData.fruit);
  }
});
