import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {individual} from '../src/static.js';
import {maskPaint} from '../src/carve.js';
import {edibleGround} from '../src/ground.js';
import {profileDepth} from '../src/topography.js';
import {requestCut,runCut,results} from '../src/terrain-cut.js';
import {groundLining,surfaceAt} from '../src/crust.js';
import {shape} from '../src/transfer.js';

const geo={depth:(x,y)=>-y};
const up=V(0,0,-1);
const shovel={body:28.72,biteScale:57.6388,form:'spade',tool:'ember',press:.657,cant:-.262,rake:.732,
  edge:[-.023,-.016,.026,.025],detail:14};
function fixture(){
  const scene=new T.Scene(),tags=[];
  const lawn=new T.Mesh(new T.PlaneGeometry(24,24).rotateX(-Math.PI/2));
  lawn.name='Matcha turf';scene.add(lawn);
  function box(kind,x,y,z,w,h,d,card=false){
    const o=new T.Mesh(new T.BoxGeometry(w,h,d).translate(x,y,z));
    if(card)o.material.alphaTest=.4;
    scene.add(o);
    const tag=individual(o,kind);
    tags.push(tag);
    return tag;
  }
  const build=()=>edibleGround({scene,map:{halfX:60,halfZ:90,base:()=>0},world:{geo},tags});
  return {box,build,scene,tags};
}
const at=x=>({x,y:0,z:0,key:'matcha',entry:V(0,1,0)});
function sample(ground){
  const plan=ground.plan(at(0),714,up,shovel);
  return profileDepth(geo,plan.tool,plan.profile,surfaceAt(plan.triangles));
}
function worker(ground,cell,seed,seen){
  const local=ground.plan(cell,seed,up,shovel);
  const job=ground.plan(cell,seed,up,shovel,true);
  const work=structuredClone(requestCut(job,seen));
  const reply=runCut(work,shape(job.tool.params),job.older,geo,job.step);
  const result=groundLining(local.tool,local.older,surfaceAt(local.triangles),local.step,geo,local.profile);
  assert.equal(reply.pair.volume,result.volume);
  assert.deepEqual(reply.pair.cavity.attributes.position.array,result.cavity.attributes.position.array);
  job.prepared={...reply.pair,...results(job,reply)};
  return job;
}
test('uprooting one tree clears its earlier trimmed crown, preserves an overlapping neighbor and undoes exactly',()=>{
  const {scene,tags,build}=fixture();
  function plant(x){
    const root=new T.Group();
    root.position.x=x;scene.add(root);
    root.add(new T.Mesh(new T.BoxGeometry(.4,7,.4).translate(0,3.5,0)),
      new T.Mesh(new T.BoxGeometry(6,2,4).translate(0,7,0)));
    const arbor={arms:[{path:[[0,0,0,.22],[0,1,0,.2],[0,6,0,.12]]}]};
    const tag=individual(root,'tree',{arbor,h:8,type:'maple'});
    tags.push(tag);
    return tag;
  }
  const tree=plant(0),neighbor=plant(5),ground=build(),seen=new Set();
  const visible=tag=>tag.regions.some(({mesh})=>mesh.visible&&mesh.geometry.index.array.some(Boolean));
  const pieces=()=>[...ground.cells].flatMap(c=>c.patch.children.filter(m=>m.geometry.attributes.twig?.array.includes(-tree.treeId)));
  const high={...at(-2),y:8};
  const trim=worker(ground,high,532,seen);
  assert(!trim.trees);
  const top=ground.take(high,532,up,shovel,trim);
  const count=pieces().length;
  assert(count>0&&visible(tree)&&visible(neighbor));
  const job=worker(ground,at(0),533,seen);
  assert.deepEqual([...job.trees.keys()],[tree.treeId]);
  const dig=ground.take(at(0),533,up,shovel,job);
  assert(!visible(tree)&&visible(neighbor));
  assert.equal(pieces().length,0);
  assert.equal(dig.loose.length,1);
  const empty=ground.plan(high,534,up,shovel,true);
  assert(!empty.trees);
  assert.equal(runCut(structuredClone(requestCut(empty,seen)),shape(empty.tool.params),empty.older,geo,empty.step),null);
  dig.undo();dig.release();
  assert.equal(pieces().length,count);
  assert(visible(tree)&&visible(neighbor));
  const saved=ground.take(at(0),533,up,{...shovel,restoring:1730412,closed:true});
  assert.equal(saved.loose.length,0);
  assert(!visible(tree)&&visible(neighbor));
  assert.equal(pieces().length,0);
  saved.undo();saved.release();
  top.undo();top.release();
  assert(visible(tree)&&visible(neighbor));
  assert.equal(ground.cells.size,0);
});
test('a giant scoop leaves air below the canopy and between a raised sign and the branches',()=>{
  const {box,build}=fixture();
  box('tree',0,2.5,0,.44,5,.44);
  box('tree',0,4.5,0,5,1,5);
  box('sign',1,1.5,0,.55,.4,.55);
  box('tree',0,2.5,0,5,1,5,true);
  box('house',-1,2.5,0,.8,.25,.8);
  const depth=sample(build());
  assert(depth(1,4.5,0)>0&&depth(1,1.5,0)>0&&depth(1,-.1,0)>0);
  assert(depth(1,2.5,0)<0&&depth(1,.7,0)<0&&depth(1,3.95,0)<0);
  assert(depth(0,.7,0)>0&&depth(-1,.7,0)>0);
});
test('successive shovel cuts do not leave a floating rim, including on replay of an older save',()=>{
  const {box,build}=fixture();
  box('tree',0,2.5,0,.5,5,.5);
  box('tree',0,5,0,10,1,10);
  const ground=build(),seen=new Set();
  const verify=g=>{
    const p=g.attributes.position;
    assert(p.count>100);
    for(let i=0;i<p.count;i++)if(p.getY(i)>.12)assert(Math.hypot(p.getX(i),p.getZ(i))<.5,'lining in empty air');
  };
  const cuts=[];
  for(const x of [1.9,-1.9]){
    const cell=at(x),job=worker(ground,cell,801,seen);
    verify(job.prepared.cavity);
    const cut=ground.take(cell,801,up,shovel,job);
    cuts.push(cut);
    assert(cut.bit.volume>0);
  }
  for(const cut of cuts.reverse()){cut.undo();cut.release()}
  assert.equal(ground.cells.size,0);
  const saved=28432733;
  const restored=ground.take(at(1.9),801,up,{...shovel,restoring:saved,closed:true});
  assert.equal(restored.bit.volume,saved);
  verify(restored.edges[0].children.find(m=>m.tile).geometry);
  restored.undo();restored.release();
  assert.equal(ground.cells.size,0);
});
test('a masked prop follows its physical body, disappears when gone, and survives a partial freeze and undo',()=>{
  const {box,build}=fixture();
  const tag=box('tree',0,1.5,0,.7,3,.7),ground=build(),seen=new Set();
  const root=new T.Group(),part=new T.Group();
  const visible=tag.regions[0].mesh.clone();
  visible.geometry=visible.geometry.clone();
  part.add(visible);root.add(part);
  const rig={root,tag,group:[{root:part,bounds:visible.geometry.boundingBox}]};
  const rigs=tag.rigs=new Set([rig]);
  ground.physics={rigs,freeze(body){rigs.delete(body);return ()=>rigs.add(body)}};
  maskPaint(tag,true);
  root.position.x=1;
  const depth=sample(ground);
  assert(depth(0,1,0)<0&&depth(1,1,0)>0);
  const job=worker(ground,at(0),914,seen);
  const cut=ground.take(at(0),914,up,shovel,job);
  assert.equal(rigs.size,0);
  assert(sample(ground)(1,2.8,0)>0);
  cut.undo();cut.release();
  assert.equal(rigs.size,1);
  assert(sample(ground)(1,1,0)>0);
  rigs.clear();
  assert(sample(ground)(1,2.8,0)<0&&sample(ground)(0,1,0)<0);
  worker(ground,at(0),914,seen);
});
