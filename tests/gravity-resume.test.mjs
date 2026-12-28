import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import R from '@dimforge/rapier3d-compat';
import {V} from '../src/lib.js';
import {Streetscape} from '../src/plan.js';
import {gravity,rapierReady} from '../src/gravity.js';

function prop(x=-2,z=-2,blocks=[]){
  const tag={name:'Post',kind:'mailbox',blocks,regions:[],carved:true,
    frame:new T.Matrix4().makeTranslation(x,2,z)};
  const form={nx:1,ny:1,xyz:new Float32Array(3),edge:V(.33,.33,.33)};
  tag.parts=[{root:new T.Group(),tag,slot:0,fixed:true,form,ids:[0]}];
  return tag;
}
function setup(t,tags=[prop()]){
  const map=new Streetscape({id:'planet',index:0}),shadow={},impacts=[];
  map.base=()=>0;map.drop=()=>0;
  const sim=gravity({scene:new T.Group(),map,tags,lights:{sun:{shadow}},
    audio:{impact:(...args)=>impacts.push(args)}});
  t.after(()=>sim.w.free());
  return {sim,map,shadow,impacts,source:tags[0].parts[0]};
}
function release({sim,source}){
  const part={...source,fixed:false,root:new T.Group()};
  const cut=sim.detach(source,{position:V(-2,3,-1)},{bit:{center:V()},parts:[part]});
  return {part,cut};
}

test('rigid cuts skip post-step collider scans while preserving contacts and handles',async t=>{
  await rapierReady;
  const a=setup(t),b=setup(t),w=a.sim.w;
  b.sim.w.mapNewSoftBodies=R.World.prototype.mapNewSoftBodies;
  const scan=t.mock.method(w.colliders,'mapNewColliders');
  const {part,cut}=release(a),reference=release(b).part;
  const body=part.rig.body,collider=body.collider(0);
  for(let i=0;i<160;i++){
    a.sim.update(w.timestep);b.sim.update(w.timestep);
    assert.deepEqual(body.translation(),reference.rig.body.translation());
    assert.deepEqual(body.rotation(),reference.rig.body.rotation());
    assert.deepEqual(body.linvel(),reference.rig.body.linvel());
    assert.equal(body.isSleeping(),reference.rig.body.isSleeping());
  }
  assert(a.impacts.length>0);
  assert.deepEqual(a.impacts,b.impacts);
  assert.equal(scan.mock.callCount(),0);
  assert.equal(w.getCollider(collider.handle),collider);
  cut.undo();
  assert(!w.getCollider(collider.handle));
  assert(!w.getRigidBody(body.handle));
  const rope=w.createSoftBody(R.SoftBodyDesc.rope(V(0,3,0),V(0,5,0),6));
  const before=scan.mock.callCount();
  w.step();
  assert.equal(scan.mock.callCount(),before+1);
  w.removeSoftBody(rope);
});

test('resume lets old props land silently and leaves the solver idle until the next cut',async t=>{
  await rapierReady;
  const scene=setup(t),{sim,shadow,impacts}=scene;
  const {part,cut}=release(scene);
  let steps=0;
  const step=sim.w.step.bind(sim.w);
  sim.w.step=()=>{steps++;step()};
  assert(sim.settle(.035));
  const initial=steps;
  sim.update(0);sim.prime();
  assert.equal(steps,initial);
  assert(part.rig.root.position.distanceTo(part.rig.body.translation())<1e-6);
  while(sim.settle(.3))assert(steps<800);
  const landed=part.rig.root.position.clone(),atRest=steps;
  assert(part.rig.body.isSleeping());
  assert(landed.y>.14&&landed.y<.32);
  assert.deepEqual(impacts,[]);
  shadow.needsUpdate=false;
  for(let i=0;i<90;i++)sim.update(1/60);
  assert.equal(steps,atRest);
  assert(!shadow.needsUpdate);
  const undo=sim.freeze(part.rig);
  assert.equal(sim.rigs.size,0);
  undo();
  assert(part.rig.body.isSleeping());
  assert(part.rig.root.position.equals(landed));
  cut.undo();
  assert.equal(sim.rigs.size,0);
  release(scene);
  for(let i=0;i<90;i++)sim.update(1/60);
  assert(impacts.length>0);
});

test('an immediate Continue preserves the live trajectory and a later menu stays paused',async t=>{
  await rapierReady;
  const a=setup(t),b=setup(t);
  const early=release(a).part,live=release(b).part;
  assert(a.sim.settle(.035));
  const count=Math.round(early.rig.time/a.sim.w.timestep);
  for(let i=0;i<count;i++)b.sim.update(b.sim.w.timestep);
  for(const dt of [1/60,.01,.037,1/60,.04]){
    a.sim.update(dt);b.sim.update(dt);
    assert.equal(a.sim.settle(),false);
    assert.deepEqual(early.rig.body.translation(),live.rig.body.translation());
    assert.deepEqual(early.rig.body.rotation(),live.rig.body.rotation());
  }
  a.sim.reset();
  // Co-op keeps the menu open while it replays the next save. No
  // simulated movement is allowed between two recorded cuts.
  const next=release(a).part;
  assert.equal(a.sim.settle(),false);
  assert.equal(next.rig.time,0);
  assert(a.sim.settle(.035));
  assert(next.rig.time>0);
});

test('a wide moving group creates support only at its feet, including after crossing a tile',async t=>{
  await rapierReady;
  const scene=setup(t),{sim,map,source}=scene;
  const xyz=new Float32Array(21);
  xyz[18]=8;
  source.form={...source.form,nx:7,xyz};source.ids=[0,6];
  const tiles=new Set();
  map.drop=(x,z)=>{tiles.add(Math.floor(x/4)+','+Math.floor(z/4));return 0};
  const {part}=release(scene);
  assert.equal(part.rig.shapes.length,2);
  sim.update(0);
  assert.deepEqual(tiles,new Set(['-1,-1','1,-1']));
  tiles.clear();
  sim.update(0);
  assert.equal(tiles.size,0);
  part.rig.body.setTranslation(V(2,2,-2),true);
  sim.update(0);sim.update(0);
  assert.deepEqual(tiles,new Set(['0,-1','2,-1']));
});

test('ground cuts find nearby round and rectangular supports once in original order across a cell boundary',async t=>{
  await rapierReady;
  const post=prop(-4.98,-2,[[-4.98,-2,.12]]);
  const block=prop(-4.7,-2,[[-5,-2.4,-4.6,-1.8],[-4.8,-2.2,-4.5,-1.7]]);
  const far=prop(-5.2,-2,[[-5.2,-2,.12]]);
  const {sim,map}=setup(t,[post,block,far]);
  map.drop=()=>.21;
  const tool={r:.94,max:1.5,box:new T.Box3(V(-5.35,-.4,-3.5),V(-2.45,.4,-.5))};
  const undo=sim.undermine(-3.95,-2,tool);
  assert.deepEqual([...sim.rigs].map(r=>r.tag),[post,block]);
  assert(!far.rigs);
  map.drop=()=>0;undo();
  assert.equal(sim.rigs.size,0);
  assert.equal(post.colliders.length,1);
  assert.equal(block.colliders.length,2);
});
