import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker as NodeWorker} from 'node:worker_threads';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {baker} from '../src/baker.js';
import {edibleGround} from '../src/ground.js';
import {geography} from '../src/earth-space.js';
import {restoreOrder} from '../src/restore.js';
import {previewStreet,replayThreads} from '../src/street-replay.js';
import {worldGeometry} from '../src/crust.js';
import {split} from '../src/scoop.js';
import {spoon} from '../src/tear.js';
import {pack} from '../src/transfer.js';

function identical(a,b){
  assert.equal(!!a,!!b);
  if(!a)return;
  const source=pack(a),result=pack(b);
  assert.deepEqual(Object.keys(source),Object.keys(result));
  for(const k in source){
    assert.equal(source[k].constructor,result[k].constructor);
    const bytes=v=>Buffer.from(v.buffer,v.byteOffset,v.byteLength);
    assert(bytes(source[k]).equals(bytes(result[k])),k+' buffer differs');
  }
}

test('skipping the swallowed half leaves identical triangles on both sides of the subdivision threshold',()=>{
  const floor=new T.Mesh(new T.PlaneGeometry(1,1,6,6).rotateX(-Math.PI/2));
  const g=worldGeometry(floor);
  for(const r of [.08,.19,.25,.77,3])for(const x of [0,.41,5]){
    const tool=spoon(V(x,0,.01),V(0,1,0),V(0,0,1),r,4566,true,1,{form:'carve'},'vanilla');
    const full=split(g,tool),saved=split(g,{...tool,restOnly:true});
    assert.equal(!!full.take,!!saved.removed);
    assert.equal(saved.take,undefined);
    identical(full.rest,saved.rest);
  }
});

function ground(early){
  const scene=new T.Scene();
  for(const [name,y] of [['Road surface',0],['Surface wear',.001],['Lemon paving',-.04]]){
    const g=new T.PlaneGeometry(4,4,8,8).rotateX(-Math.PI/2).translate(0,y,0);
    const o=new T.Mesh(g,new T.MeshStandardMaterial());
    o.name=name;scene.add(o);
  }
  // A curb uses the three-dimensional cut through its sides, while the
  // flat paving above uses the footprint projected onto the top surface.
  const curb=new T.Mesh(new T.BoxGeometry(.16,.13,4,2,1,8).translate(.53,.046,0));
  curb.name='Lemon paving';scene.add(curb);
  early?.start(scene,new T.Group());
  const map={halfX:60,halfZ:90,base:()=>0};
  return edibleGround({scene,map,world:{geo:geography(),street:{},landscape:{},planet:{}},tags:[]});
}

test('undo a wide cut restores the original sheet order and exact sampled heights',()=>{
  const field=ground();
  const cut=scale=>field.take({x:0,y:0,z:0,key:'cocoa'},784,V(0,0,1),{biteScale:scale,detail:9});
  cut(1).release();
  const patch=field.root.children[0],before=patch.children.slice();
  assert.ok(before.length>=3);
  const at=field.drop(.0171,.0041);
  const next=field.drop(.01745,.0041);
  const large=cut(19);
  assert.ok(patch.children.length<before.length);
  large.undo();large.release();
  assert.equal(patch.children.length,before.length);
  before.forEach((m,i)=>assert.equal(m.id,patch.children[i].id));
  assert.equal(field.drop(.01745,.0041),next);
  assert.equal(field.drop(.0171,.0041),at);
});

function compare(left,right){
  assert.equal(left.eaten,right.eaten);
  assert.deepEqual(left.edge(V(0,1,0)),right.edge(V(0,1,0)));
  for(let x=-1;x<=1;x+=.12)for(let z=-1;z<=1;z+=.15)assert.equal(left.drop(x,z),right.drop(x,z));
  for(const [i,f] of left.layers.entries()){
    const actual=right.layers[i];
    assert.equal(actual.o.visible,f.o.visible);
    assert.deepEqual(actual.hidden,f.hidden);
    assert.deepEqual(actual.o.geometry.index.array,f.o.geometry.index.array);
  }
  assert.equal(left.cells.size,right.cells.size);
  const result=[...right.cells];
  for(const [i,tile] of [...left.cells].entries()){
    const actual=result[i];
    assert.deepEqual(tile.bounds,actual.bounds);
    assert.deepEqual(tile.patch.cutBounds,actual.patch.cutBounds);
    assert.equal(tile.patch.children.length,actual.patch.children.length);
    for(const [j,o] of tile.patch.children.entries()){
      const m=actual.patch.children[j];
      assert.equal(o.sheet?.order,m.sheet?.order);
      identical(o.geometry,m.geometry);
    }
  }
}

test('worker replay preserves masks, exact overlaps, floor and a subsequent live cut and undo',async t=>{
  // Run the real scoop worker with transferable buffers. Lose one trim
  // response after the work was received to check the local retry too.
  const source=`
    import {parentPort} from 'node:worker_threads';
    globalThis.self={postMessage:(data,transfer)=>parentPort.postMessage(data,transfer)};
    await import(${JSON.stringify(new URL('../src/scoop-worker.js',import.meta.url))});
    parentPort.on('message',data=>self.onmessage({data}));
  `;
  const original=globalThis.Worker;
  let trims=0,attempts=0,lost=false,coat=0,edges=0;
  globalThis.__SCOOP_WORKER__='';
  globalThis.Worker=class{
    worker=new NodeWorker(new URL('data:text/javascript,'+encodeURIComponent(source)));
    constructor(){
      this.worker.on('message',data=>{
        if(data.job===this.fail){data.error='simulated lost trim';lost=true}
        else assert.equal(data.error,undefined);
        this.onmessage({data});
      });
    }
    postMessage(message){
      if(message.data?.trim&&++trims===1)this.fail=message.job;
      if(message.data?.preload?.terrain){
        const {ring}=message.data.preload.terrain;
        assert.ok(ring instanceof Float32Array&&ring.length>100000);
      }
      if(message.data?.paving)attempts++;
      if(message.data?.coating)coat++;
      if(message.data?.coating?.sheets.some(sheet=>sheet.edge))edges++;
      this.worker.postMessage(message);
    }
    terminate(){this.worker.terminate()}
  };
  t.after(()=>{
    delete globalThis.__SCOOP_WORKER__;
    if(original)globalThis.Worker=original;
    else delete globalThis.Worker;
  });
  const events=Array.from({length:98},(_,i)=>({
    cell:{x:(i%10-5)*.15,y:0,z:(Math.floor(i/10)-5)*.13,key:'cocoa',entry:[0,1,0]},
    seed:144857+i,vol:100+i,up:[0,0,1],
    stroke:{body:2,biteScale:i%4?3:5.1,links:[],detail:6,closed:i===54}
  }));
  const unchanged=structuredClone(events);
  const local=ground(),threaded=ground();
  const spawn=()=>baker(true,threaded),prep=spawn();
  t.after(()=>prep.dispose());
  for(const field of [local,threaded]){
    const live=field===threaded,brushes=live?new Map():undefined;
    const retained=field.history(events,brushes);
    if(live)assert.equal(brushes.size,retained.length);
    for await(const {event,cell,up,stroke,plan} of restoreOrder(retained,field,live?prep:{enabled:false},spawn,3,brushes)){
      if(live)assert.equal(plan.tool,brushes.get(event));
      field.take(cell,event.seed,up,stroke,plan).release();
    }
  }
  assert(lost&&trims>10&&attempts===events.length);
  assert.deepEqual(events,unchanged);
  compare(local,threaded);
  // Include a bank of non-ground events to exercise the full worker
  // pool, while leaving the same 98 overlapping cuts for comparison.
  const mixed=events.concat(Array.from({length:173},()=>({recipe:{}})));
  const early=previewStreet(mixed,false,8);
  const fast=ground(early);
  const retained=fast.history(mixed,early.brushes);
  let hits=0;
  for await(const {event,cell,up,stroke,plan} of restoreOrder(retained,fast,prep,()=>baker(true,fast),
    replayThreads(retained.length,8),early.brushes,early)){
    if(!cell)continue;
    if(plan.prepared?.coating?.size)hits++;
    fast.take(cell,event.seed,up,stroke,plan).release();
  }
  assert(coat>0&&edges>0&&hits>0);
  assert.deepEqual(events,unchanged);
  compare(local,fast);
  const cut=field=>field.take({x:0,y:0,z:0,key:'cocoa'},784,V(0,0,1),{biteScale:6,detail:9});
  const a=cut(local),b=cut(threaded),c=cut(fast);
  compare(local,fast);
  compare(local,threaded);
  a.undo();b.undo();c.undo();a.release();b.release();c.release();
  compare(local,fast);
  compare(local,threaded);
  local.reset();threaded.reset();
  compare(local,threaded);
});
