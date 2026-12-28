import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {edibleGround} from '../src/ground.js';
import {profileDepth} from '../src/topography.js';
import {findPurchase} from '../src/sponge.js';
import {shape} from '../src/transfer.js';

const geo={depth:(x,y)=>-y};
const origin=V(98,6,-80),up=V(1,0,0);
const stroke={biteScale:2,body:1.8,form:'spoon'};
function scenery(size){
  const scene=new T.Scene();
  const geometry=new T.BoxGeometry(...size).translate(...origin.toArray());
  const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({side:T.DoubleSide}));
  mesh.earthLayer='detail';scene.add(mesh);
  const field=edibleGround({scene,map:{halfX:60,halfZ:90,base:()=>0},world:{geo},tags:[]});
  return {mesh,field};
}

for(const [name,normal] of [['canopy underside',V(0,-1,0)],['upright fence',V(0,0,1)],['back of fence',V(0,0,-1)]]){
  test(name+' recedes into cake and restores its original face on undo',()=>{
    const {field,mesh}=scenery([2,.4,.4]);
    const p=origin.clone().addScaledVector(normal,.2);
    const cell={...p,key:'matcha',entry:normal};
    const sample=()=>new T.Raycaster(p.clone().addScaledVector(normal,.3),normal.clone().negate())
      .intersectObjects([field.root,mesh])[0];
    assert(Math.abs(sample().distance-.3)<.00001);
    const cut=field.take(cell,745,up,stroke);
    const after=sample();
    assert(cut.bit.volume>0);
    assert(after.object.tile);
    assert(after.distance>.325&&after.distance<.409);
    const tine=[normal.clone().multiplyScalar(.018),normal.clone().multiplyScalar(-.018)];
    assert.deepEqual(findPurchase(cut.bit,p,new T.Quaternion(),V(1,1,1),[tine]),[true]);
    cut.undo();cut.release();
    assert.equal(field.eaten,0);
    assert.equal(sample().object,mesh);
    assert(Math.abs(sample().distance-.3)<.00001);
  });
}
test('the back of a thin board and the gap under it stay empty, including after worker transfer',()=>{
  const {field}=scenery([1,.12,.04]);
  const normal=V(0,0,1);
  const plan=field.plan({...origin.clone().addScaledVector(normal,.02),entry:normal,key:'lemon'},87,up,stroke);
  const profile=structuredClone(plan.profile);
  const depth=profileDepth(geo,shape(plan.tool.params),profile,()=>0);
  for(const [y,z,inside] of [[0,0,true],[.031,-.017,true],[0,.022,false],[0,-.023,false],[-.084,0,false]]){
    assert.equal(depth(origin.x,origin.y+y,origin.z+z)>0,inside);
  }
});
test('a stale detail stroke with no contact cannot attach a phantom piece to a fork',()=>{
  const {field,mesh}=scenery([2,.4,.4]);
  const n=V(0,0,1),p=origin.clone().addScaledVector(n,.2);
  const cell={...p,entry:n,key:'matcha'};
  const plan=field.plan(cell,97,up,stroke);
  assert(plan.profile.low);
  mesh.visible=false;
  const cut=field.take(cell,97,up,stroke,plan);
  assert(cut.bit.empty);
  assert.equal(cut.bit.volume,0);
  assert.equal(cut.bit.root.children.length,0);
  assert.equal(cut.edges[0].children.length,0);
  cut.undo();cut.release();
  assert.equal(field.eaten,0);
  assert.equal(field.cells.size,0);
});
