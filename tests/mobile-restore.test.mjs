import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,BoxGeometry,Mesh,Scene} from 'three/webgpu';
import {V} from '../src/lib.js';
import {edibleGround} from '../src/ground.js';
import {crossingRigs} from '../src/rig-cut.js';
import {restoreOrder} from '../src/restore.js';

function history(){
  const scene=new Scene(),map={halfX:60,halfZ:90,base:()=>0};
  const ground=edibleGround({scene,map,world:{},tags:[]});
  const events=Array.from({length:96},(_,i)=>({
    cell:{x:i*.02,y:0,z:0,key:'cocoa',entry:[0,1,0]},
    seed:1357+i,vol:240+i,up:[0,0,1],
    stroke:{body:4,biteScale:5,links:[],detail:18}
  }));
  return {ground,events};
}

test('long mobile restores reduce only the filling mesh and retain the exact saved brush',()=>{
  const {ground,events}=history();
  events[2].stroke.detail=5;
  const stored=structuredClone(events);
  function restore(list,size,limited){
    const brushes=new Map();
    assert.deepEqual(ground.history(list,brushes,size,limited),list);
    return brushes.get(events[0]);
  }
  const full=restore(events,10,false),compact=restore(events,10,true);
  assert.equal(full.params[7].detail,16);
  assert.equal(compact.params[7].detail,9);
  assert.equal(restore(events,20,true).params[7].detail,6);
  assert.equal(restore(events.slice(0,95),10,true).params[7].detail,16);
  assert.equal(restore(events,3,true).params[7].detail,18);
  assert.equal(compact.params[7].restoring,events[0].vol);
  assert.deepEqual(compact.box,full.box);
  for(let x=-.35;x<.35;x+=.013){
    assert.equal(compact.distance(x,.02,.03),full.distance(x,.02,.03));
  }
  const brushes=new Map();
  ground.history(events,brushes,10,true);
  assert.equal(brushes.get(events[2]).params[7].detail,5);
  assert.deepEqual(events,stored);
});

test('overlapping predicted cuts project a continuation before their predecessor commits',async()=>{
  const {ground,events}=history(),brushes=new Map();
  ground.history(events,brushes,10,true);
  const jobs=[];
  const worker=()=>({enabled:true,reline(plan){jobs.push(plan);return null},dispose(){}});
  for await(const item of restoreOrder(events,ground,worker(),worker,2,brushes)){
    assert.equal(jobs[0].continuing,false);
    assert.equal(jobs[1].continuing,true);
    assert.deepEqual(jobs[1].older,[jobs[0].tool]);
    assert.equal(item.event,events[0]);
    break;
  }
});

test('saved rigid bodies share bounds only during the static replay, excluding deforming cables',()=>{
  const root=new Mesh(new BoxGeometry()),rig={root},cable={skin:new Mesh(new BoxGeometry())};
  const tool={r:1,box:new Box3(V(-2,-2,-2),V(2,2,2))};
  const cache=new WeakMap(),rigs=new Set([rig,cable]);
  const hits=map=>[...crossingRigs(rigs,tool,map)].map(row=>row.rig);
  assert.deepEqual(hits(cache),[rig,cable]);
  const first=cache.get(rig);
  assert.ok(first);
  assert.equal(cache.has(cable),false);
  cable.skin.position.x=8;
  assert.deepEqual(hits(cache),[rig]);
  assert.equal(cache.get(rig),first);
  root.position.x=8;
  assert.deepEqual(hits(),[]);
  assert.deepEqual(hits(new WeakMap()),[]);
});
