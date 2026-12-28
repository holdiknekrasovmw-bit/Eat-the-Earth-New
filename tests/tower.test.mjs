import test,{before} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {waterTower} from '../src/tower.js';
import {G,Streetscape} from '../src/plan.js';
import {walkingSurfaces} from '../src/walk-surface.js';
import {plan} from '../src/portions.js';
import {carve} from '../src/carve.js';
import {hollow} from '../src/scoop.js';
import {encoded} from '../src/transfer.js';
import {checkpoint} from '../src/prop-checkpoint.js';
import {gravity,rapierReady} from '../src/gravity.js';
import {towerPoint} from '../src/tower-support.js';

const scene=new T.Group(),map=new Streetscape();
let tower,tag,body;
before(()=>{
  const doc=globalThis.document;
  const context=new Proxy({createLinearGradient:()=>({addColorStop(){}})},
    {get:(o,k)=>o[k]??(()=>{})});
  globalThis.document={createElement:()=>({getContext:()=>context})};
  try{tower=waterTower(scene,map)}
  finally{if(doc===undefined)delete globalThis.document;else globalThis.document=doc}
  scene.updateMatrixWorld(true);
  tag=tower.foodTag;
  [body]=plan(tag);carve(tag);
});

test('the pump house and tank retain one tower slot, grounded foundations and an open park approach',()=>{
  assert.equal(tag.kind,'tower');
  assert.equal(tag.parts.length,1);
  assert.equal(tag.blocks.length,8);
  assert.deepEqual(tower.position.toArray(),[1.4,G,-77.2]);
  assert.equal(tower.rotation.y,-.008);
  assert.equal(tower.scale.x,.84);
  assert(tower.children.length<=8);
  let triangles=0;
  for(const o of tower.children){
    assert(o.isMesh&&o.regions.length===1);
    const [r]=o.regions;
    assert.equal(r.tag,tag);assert.equal(r.slot,0);
    assert.equal(r.end-r.start,o.geometry.index.count);
    assert.equal(o.material.side,T.DoubleSide);
    triangles+=o.geometry.index.count/3;
  }
  assert(triangles<42000);
  for(const [x,z,r,end] of tag.blocks){
    if(end!=null)continue;
    const ray=new T.Raycaster(V(x,G-.15,z),V(0,1,0),0,.144);
    assert(ray.intersectObjects(tower.children).length,'unsupported footing at '+[x,z,r]);
  }
  map.obstacles=walkingSurfaces(map,[tag],[]);
  const player=V(0,G+1.61,-65),landing=V(2.75,0,10.162).applyMatrix4(tag.frame);
  map.move(player,0,landing.z-player.z);
  map.move(player,landing.x-player.x,0);
  assert(Math.hypot(player.x-landing.x,player.z-landing.z)<.001);
  map.move(player,0,-2);
  const door=tower.worldToLocal(player);
  assert(door.z>8.4&&door.z<8.9);
});

function stroke(size){return {body:size,biteScale:size,press:.86,plunge:1.15,edge:[.007,.001,.021,.006]}}

test('bites in the glazing, handwheel, pitched roof and tank leave the structure connected',()=>{
  for(const [eye,aim,key] of [
    [V(2.55,1.78,11),V(0,0,-1),'vanilla'],[V(4.81,.635,10),V(0,0,-1),'vanilla'],
    [V(4.21,6.8,7.25),V(0,-1,0),'vanilla'],[V(0,22,8),V(0,0,-1),'mint']
  ]){
    const hit=new T.Raycaster(eye,aim,0,5).intersectObjects(body.root.children)[0];
    assert(hit);
    const up=aim.y?V(0,0,1):V(0,1,0);
    if(aim.y)assert(hit.face.normal.x>.35&&hit.point.y>4);
    const {bit,parts}=hollow(body,hit.point,hit.face.normal,up,301,{filling:true},stroke(6.33));
    assert(bit.volume>0);assert.equal(bit.key,key);
    assert.equal(parts.length,1);assert(parts[0].fixed);
  }
});

test('saved points on the old door, flat roof, west wall, intake and tank still replay in order',()=>{
  const hits=[
    [[2.75,1.2,8.38],[0,0,1]],[[3.47,3.51,6.05],[0,1,0]],[[.77,2.2,7.31],[-1,0,0]],
    [[4.84,1.56,8.4],[0,0,1]],[[0,22,6.3],[0,0,1]]
  ];
  const steps=hits.map(([p,n],i)=>({
    recipe:{slot:0,p,n,u:n[1]?[0,0,1]:[0,1,0],stroke:stroke(1)},vol:97+i,seed:301+i
  }));
  const {history}=checkpoint([encoded(body)],steps);
  assert.deepEqual(history.map(({bit})=>bit.key),['vanilla','vanilla','vanilla','vanilla','mint']);
  assert.deepEqual(history.map(({bit})=>bit.volume),steps.map(e=>e.vol));
});

test('a nick in the last support holds, then the tank falls clear and undo puts it back',async()=>{
  await rapierReady;
  const terrain=new Streetscape({id:'planet',index:0});
  terrain.drop=()=>0;
  const world=gravity({scene,map:terrain,tags:[tag],lights:{sun:{shadow:{}}}});
  const back=[],steps=[],base=encoded(body);
  let current=body;
  try{
    for(const [i,y,size] of [[0,3.2,10.2],[1,3.4,10.2],[2,3.5,10.2],[3,12.4,10.2],
      [4,3.7,10.2],[5,3.9,2],[5,3.9,10.2]]){
      const normal=V().fromArray(towerPoint(i,0,1)).negate();
      const point=V().fromArray(towerPoint(i,y)).addScaledVector(normal,.24);
      const stroke={body:size*.72,biteScale:size,press:.86,plunge:1.7,form:'spoon',tool:'cherry',edge:[.007,.001,.021,.006]};
      const cut=hollow(current,point,normal,V(0,1,0),82,{filling:true},stroke);
      assert(cut.bit?.volume>0);
      steps.push({recipe:{slot:0,p:point.toArray(),n:normal.toArray(),u:[0,1,0],stroke},seed:82,vol:cut.bit.volume});
      const eye=point.clone().addScaledVector(normal,2).applyMatrix4(tag.frame);
      back.push(world.detach(current,{position:eye},cut).undo);
      current=cut.parts.find(p=>p.bounds.max.y>25);
      assert.equal(current.fixed,steps.length<7);
    }
    const {history}=checkpoint([base],steps);
    assert.equal(history.length,steps.length);
    assert.equal(history.at(-1).parts.find(p=>p.hi[1]>25).fixed,false);
    const shed=[...tag.rigs].find(r=>r.fixed);
    const foot=shed.root.position.clone();
    const top=()=>V(0,25,0).applyMatrix4(current.rig.root.matrixWorld).y;
    const start=top();
    for(let i=0;i<300;i++)world.update(1/60);
    assert(top()<start-5,'the moving tank must clear the pump room');
    assert(foot.distanceTo(shed.root.position)<.00001);
    back.pop()();
    assert([...tag.rigs].every(r=>r.fixed));
  }finally{
    while(back.length)back.pop()();
    world.w.free();
  }
});
