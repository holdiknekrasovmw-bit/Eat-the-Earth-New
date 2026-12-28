import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {Streetscape} from '../src/plan.js';
import {gravity,rapierReady} from '../src/gravity.js';
import {localShade} from '../src/canopy.js';
import {spoon} from '../src/tear.js';

function setup(t,tags=[]){
  const map=new Streetscape({id:'planet',index:0}),sun=new T.DirectionalLight();
  map.base=map.drop=()=>0;
  sun.position.set(1,106,0);sun.shadow.camera.right=69;sun.shadow.needsUpdate=false;
  const patch=localShade(sun),stamps=[];
  patch.size(6656);
  const moving={local:{stamp(center,radius){
    const accepted=patch.stamp(center,radius);
    stamps.push({center:center.clone(),radius,accepted});
    return accepted;
  }}};
  const sim=gravity({map,scene:new T.Group(),tags,lights:{sun,moving}});
  t.after(()=>sim.w.free());
  function ground(x,z=0,r=.22){
    const tool=spoon(V(x,0,z),V(0,1,0),V(1,0,0),r,845,true);
    return sim.undermine(x,z,tool);
  }
  function frame(){
    sim.update(1/60);
    const full=sun.shadow.needsUpdate;
    if(full)patch.reset();
    sun.shadow.needsUpdate=false;
    return full;
  }
  return {sim,map,sun,stamps,ground,frame,moving};
}

test('nearby pavement bites retain earlier shadows until a full map captures both sites',async t=>{
  await rapierReady;
  const {ground,frame,stamps}=setup(t);
  for(const x of [2,3,4]){
    ground(x);assert.equal(frame(),false);
  }
  ground(8);assert.equal(frame(),true);
  const undo=ground(9);assert.equal(frame(),false);
  assert.deepEqual(stamps.map(s=>s.accepted),[true,true,true,false,true]);
  undo();assert.equal(frame(),true);
});

test('multiple edits in one frame, large or outlying cuts and unsupported renderers keep the full pass',async t=>{
  await rapierReady;
  const {ground,frame,map,moving,stamps}=setup(t);
  ground(1);ground(2);assert.equal(frame(),true);
  ground(1,0,1.4);assert.equal(frame(),true);
  ground(map.halfX-.05);assert.equal(frame(),true);
  moving.local=null;
  ground(2);assert.equal(frame(),true);
  assert.deepEqual(stamps,[]);
});

function falling(t,x=-2){
  const tag=post();
  tag.frame.makeScale(-1,1,1).setPosition(x,2,-2);
  const state=setup(t,[tag]),source=tag.parts[0];
  // The projecting trim is much wider than the single Rapier shape.
  const bounds=new T.Box3(V(-.17,-.17,-.17),V(.87,.31,.23));
  const part={...source,fixed:false,root:new T.Group(),bounds};
  const cut=state.sim.detach(source,{position:V(x,3,-1)},{bit:{center:V()},parts:[part]});
  return {...state,part,cut};
}

test('a falling fragment covers every old and new pose between shadow samples, then undoes cleanly',async t=>{
  await rapierReady;
  const {frame,stamps,part,cut}=falling(t);
  const poses=[];
  function remember(){
    const {min,max}=part.bounds;
    for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
      poses.push(V(x,y,z).applyMatrix4(part.root.matrixWorld));
    }
  }
  assert(frame()); // a structural change always refreshes the full sun
  let samples=0;
  for(let i=0;i<240;i++){
    remember();assert.equal(frame(),false);remember();
    if(samples===stamps.length)continue;
    const {center,radius,accepted}=stamps.at(-1);
    assert(accepted);assert(poses.every(p=>p.distanceTo(center)<=radius));
    poses.length=0;samples=stamps.length;
  }
  assert(samples>10);assert(part.rig.body.isSleeping());
  cut.undo();assert(frame());
  assert.equal(stamps.length,samples);
});

test('a sudden long fall or a shadow reaching outside the street refreshes the full map',async t=>{
  await rapierReady;
  const jump=falling(t);
  assert(jump.frame());
  jump.part.rig.body.setTranslation(V(10,2,-2),true);
  assert(!jump.frame());assert(jump.frame());
  assert.equal(jump.stamps.at(-1).accepted,false);
  const edge=falling(t,58);
  assert(edge.frame());assert(!edge.frame());assert(edge.frame());
  assert.equal(edge.stamps.length,0);
});

function post(){
  const tag={kind:'mailbox',blocks:[[-2,-2,.16]],regions:[],carved:true,
    frame:new T.Matrix4().makeTranslation(-2,0,-2)};
  const form={nx:1,ny:1,xyz:new Float32Array(3),edge:V(.33,.33,.33)};
  tag.parts=[{root:new T.Group(),tag,slot:0,fixed:true,form,ids:[0]}];
  return tag;
}

test('stationary cuts refresh the same patch as the ground but released pieces need a full pass',async t=>{
  await rapierReady;
  const tag=post(),{sim,ground,frame,stamps}=setup(t,[tag]);
  ground(-1,-2);assert.equal(frame(),false);
  function cut(source,fixed){
    const part={...source,fixed,root:new T.Group()};
    const tool=spoon(V(),V(0,1,0),V(1,0,0),.22,849);
    sim.detach(source,{position:V(-2,3,-1)},{bit:{center:V(),tool},parts:[part]});
    return part;
  }
  const piece=cut(tag.parts[0],true);assert.equal(frame(),false);
  assert(stamps[1].center.equals(V(-2,0,-2)));
  cut(piece,false);assert.equal(frame(),true);
  assert.equal(stamps.length,2);
});

test('an undermined support keeps full shadow invalidation even for a tiny bite',async t=>{
  await rapierReady;
  const tag=post(),{ground,frame,stamps,map}=setup(t,[tag]);
  map.drop=()=>.13;
  ground(-2,-2);
  assert(tag.uprooted);
  assert.equal(frame(),true);
  assert.deepEqual(stamps,[]);
});
