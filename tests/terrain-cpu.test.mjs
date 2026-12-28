import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {Streetscape} from '../src/plan.js';
import {surfaceAt} from '../src/crust.js';
import {cutShell,section} from '../src/topography.js';

test('road heights keep the triangle tolerance, missing corners and gaps between rows',()=>{
  const tile=(x,z,h)=>[x,h,z,x,h,z+1,x+1,h,z,x,h,z+1,x+1,h,z+1,x+1,h,z];
  const under=[],road=[];
  for(let z=0;z<5;z++)for(let x=0;x<5;x++){
    under.push(...tile(x,z,-1));
    road.push(...tile(x,z,.25));
  }
  const read=top=>surfaceAt(Float32Array.from([...under,...top]));
  // Reverse the triangle order to force the ordinary barycentric path.
  const reversed=[];
  for(let i=0;i<road.length;i+=9)reversed.unshift(...road.slice(i,i+9));
  const full=read(road),reference=read(reversed);
  for(const x of [-.00006,-.00004,0,1.2,3,5,5.00002,5.0001]){
    for(let z=-.1;z<=5.1;z+=.05)assert.equal(full(x,z),reference(x,z));
  }
  for(const n of [9,18,90]){
    const broken=road.slice();
    broken.splice(12*18,n);
    assert.equal(read(broken)(2.2,2.2),-1);
  }
  const ramp=road.slice();
  ramp[1]=.75;
  assert.equal(read(ramp)(.25,.25),.5);
});

test('stepping across a cell boundary honors disabled and restored steps and new blockers',()=>{
  const map=new Streetscape(),root=new T.Group();
  const step=map.rect(root,-8,-4,-4,4,.65);
  map.rect(root,-6,0,-2,4,.3);
  map.drop=()=>.05;
  assert.equal(map.floor(-4,4),.65);
  step.off=true;
  assert.equal(map.floor(-4,4),.3);
  step.off=false;
  assert.equal(map.footing(-4,4),.65);
  const p=new T.Vector3();
  map.disk(root,.3,0,.2).surface={};
  map.obstacles=(x,z)=>[x,z];
  map.move(p,.3,0);
  assert.ok(Math.abs(p.x-.3)<1e-10);
  const blocker=map.disk(root,1,0,.1);
  map.move(p,.6,0);
  assert.ok(Math.abs(p.x-.66)<1e-10);
  blocker.off=true;
  map.move(p,.2,0);
  assert.ok(Math.abs(p.x-.86)<1e-10);
});

test('one masked region does not mark the preceding untouched objects as eaten',()=>{
  const mesh=new T.Mesh(new T.BoxGeometry()),f=section(mesh),undo=[];
  mesh.regions=Array.from({length:12},(_,i)=>({start:3*i,end:3*i+3,tag:{}}));
  f.order=3;
  const offsets=new Uint32Array([12,30]);
  const tool={r:1,closed:true,box:f.box,distance:()=>0,finished:new Map([[3,{offsets}]])};
  cutShell([], [f],tool,()=>{},undo);
  assert.deepEqual(mesh.regions.map(q=>!!q.tag.largeCut),mesh.regions.map((_,i)=>i===4||i===10));
  while(undo.length)undo.pop()();
  assert.equal(mesh.geometry,f.original);
  assert(!mesh.regions.some(q=>q.tag.largeCut));
});
