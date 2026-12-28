import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {groundPastry,pastry,bindCrumb} from '../src/recipes.js';
import {streetFlavor,streetTier} from '../src/filling-map.js';
import {edibleGround} from '../src/ground.js';
import {Streetscape} from '../src/plan.js';
import {stageCuts} from '../src/stage.js';
import {groundLining,surfaceAt} from '../src/crust.js';
import {roadways,groundMaterials} from '../src/paving.js';

const shovel={tool:'ember',form:'spade',press:.77,detail:32,biteScale:98,body:28.72,plunge:1,links:[]};

test('one broad cut retains local cake on both sides of each street seam',()=>{
  // World-space sample points in the original uncut neighborhood.
  const spots=[
    [0,-1,28,'cookies'],[3.95,-1,28,'vanilla'],[5.15,-1,28,'pistachio'],
    [6.75,-1,28,'vanilla'],[9.35,-1,25.8,'pistachio'],
    [19,3,30,'berry'],[-19,3,30,'blueberry'],[16,3,35.4,'vanilla'],
    [19,3,10,'birthday'],[1.5,17,-77.2,'mint'],[2.8,1,10.25,'velvet'],
    [9.35,2,25.8,'roll'],[9.35,6,25.8,'matcha'],
    [0,-1,46,'cocoa'],[-1,-.8,-74,'caramel']
  ];
  for(const [x,y,z,key] of spots){
    for(const target of ['cookies','vanilla','pistachio','roll']){
      assert.equal(streetFlavor(target,3,{x,y,z}),key);
    }
  }
  for(const [tier,lawn,road] of [[1,'matcha','cocoa'],[2,'matcha','cookies'],[3,'pistachio','cookies']]){
    assert.equal(streetFlavor('vanilla',tier,V(5,-1,28)),lawn);
    assert.equal(streetFlavor('vanilla',tier,V(2,-1,28)),road);
    assert.equal(streetFlavor('lime',tier,V(62,-1,28)),'lime');
    assert.equal(streetFlavor('berry',tier,V(5,-200,28)),'berry');
  }
});

test('small and far cuts keep their shader, mixed cuts share one graph per lift pass',()=>{
  const tool={box:new T.Box3(V(-10,-5,-10),V(10,5,10)),r:5,params:{7:shovel}};
  assert.equal(streetTier(tool),3);
  assert.equal(streetTier({...tool,r:1,params:{7:{body:4}}}),2);
  assert.equal(streetTier({...tool,params:{7:{unit:1}}}),0);
  assert.equal(groundPastry('vanilla',{...tool,r:.1}),pastry('vanilla'));
  assert.equal(groundPastry('lime',{...tool,box:tool.box.clone().translate(V(130,10,-340))}),pastry('lime'));
  const mixed=groundPastry('vanilla',tool);
  assert.notEqual(mixed.colorNode,pastry('vanilla').colorNode);
  for(const glazed of [false,true]){
    const g=new T.BoxGeometry();
    if(glazed)g.setAttribute('glaze',new T.BufferAttribute(new Float32Array(g.attributes.position.count*4),4));
    const piece=new T.Mesh(g,mixed);
    bindCrumb(piece);
    const m=piece.material;
    assert.equal(m.streetTier,3);assert.equal(m.recipe,'vanilla');
    assert.equal(m.colorNode,pastry('roll',true,glazed,1).colorNode);
    assert.equal(m.colorNode,pastry('birthday',true,glazed,2).colorNode);
    const original=g.attributes.position.getX(0);
    g.attributes.position.setX(0,original+10);
    assert.equal(g.attributes.cakeRest.getX(0),original);
  }
});

test('the staged wall, forkful, older trimmed cavity, undo and replay all retain regional recipes',()=>{
  const scene=new T.Scene(),staged=stageCuts(scene,{scene:new T.Scene()});
  roadways(scene,groundMaterials({road:null,pavement:null,turf:null,bark:null}));
  const world={geo:{depth:(_x,y)=>-y}};
  const ground=edibleGround({scene,map:new Streetscape(),world,tags:[]});
  const cell={x:3,y:0,z:28,key:'cookies'},up=V(0,0,-1),seed=981;
  const paving=ground.plan(cell,seed,up,shovel);
  const {tool,older,triangles,step,profile}=paving;
  const result=paving.prepared=groundLining(tool,older,surfaceAt(triangles),step,world.geo,profile);
  staged.step({cell,paving});staged.done();
  const first=ground.take(cell,seed,up,shovel,paving);
  const wall=result.models.get(result.cavity),piece=result.models.get(result.peel);
  assert.equal(first.bit.key,'cookies');
  assert.equal(piece.material.carried,true);
  assert.equal(piece.material.streetTier,wall.material.streetTier);
  assert.equal(wall.material.streetTier,3);
  assert(first.edges[0].children.includes(wall));
  assert(first.bit.root.children.includes(piece));
  function sample(x){
    const ray=new T.Raycaster(V(x,5,28),V(0,-1,0));
    const hits=ray.intersectObject(ground.root).filter(h=>h.object.tile);
    assert(hits.length);
    return ground.hit(hits[0],19).key;
  }
  const check=()=>assert.deepEqual([1,3.95,5.15,6.75].map(sample),['cookies','vanilla','pistachio','vanilla']);
  check();
  const previous=wall.geometry;
  const other=ground.take({...cell,x:7,key:'vanilla'},991,up,{...shovel,biteScale:57});
  assert.notEqual(wall.geometry,previous);
  assert.equal(sample(1),'cookies');
  other.undo();other.release();assert.equal(wall.geometry,previous);check();
  first.undo();first.release();
  assert.equal(ground.cells.size,0);
  const replay=ground.take(cell,seed,up,{...shovel,restoring:first.bit.volume});
  check();
  replay.undo();replay.release();
});
