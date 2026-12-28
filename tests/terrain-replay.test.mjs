import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V,box,group} from '../src/lib.js';
import {batch} from '../src/static.js';
import {gather} from '../src/crust.js';
import {previewStreet} from '../src/street-replay.js';
import {section,streetShells} from '../src/topography.js';
import {prepareSurface} from '../src/ray-sections.js';
import {mirror,preloadLayers,requestCut} from '../src/terrain-cut.js';

test('a deep excavation informs a later street cut without predicting its own terrain',async()=>{
  const events=Array.from({length:96},(_,i)=>({
    cell:{x:0,y:i===0?-1.68:i===1?-.59:0,z:0,key:'matcha',entry:[0,1,0]},
    vol:100,seed:1746,up:[0,0,1],stroke:{biteScale:10,body:6,links:[]}
  }));
  let reline;
  const predicted=new Promise(resolve=>{reline=resolve});
  const worker=()=>({enabled:true,reline,dispose(){}});
  const early=previewStreet(events,false,8,worker);
  early.start(new T.Group(),new T.Group());
  const first=await predicted;
  const deep=early.brushes.get(events[0]);
  assert(deep&&deep.box.max.y<=-.54);
  assert(!early.jobs.has(events[0]));
  assert.equal(first,early.jobs.get(events[1]).estimate);
  assert.deepEqual(first.older,[deep]);
  early.finish(null,0);
});

test('street jobs predict the exact sidewalk joint triangles after lot batching',()=>{
  const lots=new T.Group(),lot=group(lots,-16.2,.135,10,Math.PI/2);
  box(lot,0x827568,0,-.043,9.048,20,.07,1.60).castShadow=false;
  const events=Array.from({length:96},()=>({
    cell:{x:-6.9,y:.144,z:9.72,key:'vanilla'},vol:1,seed:42,up:[0,0,1],
    stroke:{biteScale:4.1,body:4.1,links:[]}
  }));
  const worker=()=>({enabled:true,reline(){},resurface(){},dispose(){}});
  const preview=previewStreet(events,false,8,worker);
  preview.start(new T.Group(),lots);
  const {estimate}=preview.jobs.get(events[0]);
  preview.finish(null,0);
  batch(lot);
  lots.updateMatrixWorld(true);
  const actual=gather(lot.children.map(section),estimate.tool);
  assert.ok(actual.triangles.length);
  assert.deepEqual(estimate.triangles,actual.triangles);
});

test('street tile candidates retain uncut triangles across mask changes and skip spanning empty batches',()=>{
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([
    -20,0,0, -20,0,2, -19,0,0, 16,0,0, 16,0,2, 17,0,0
  ],3));
  g.setIndex([0,1,2,3,4,5]);
  const f=section(new T.Mesh(g));
  const select=streetShells([f],new T.Box3(V(-60,-.52,-90),V(60,.45,90)));
  const tool=(x,end=x+1,r=.6)=>({r,box:new T.Box3(V(x,-.5,0),V(end,.5,1))});
  assert.deepEqual(select(tool(2)),[]);
  f.hidden=new Uint8Array([1,1]);
  assert.deepEqual(select(tool(-20)),[f]);
  f.hidden.fill(0);
  assert.deepEqual(select(tool(-19.75)),[f]);
  assert.deepEqual(select(tool(15.5)),[f]);
  assert.deepEqual(select(tool(2,17)),[f]);
  assert.deepEqual(select(tool(2,3,1)),[f]);
});

test('first wide street cut skips distant country faces while preserving profile searches',()=>{
  // Two walls in one draw, with the car in the empty space between them.
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([
    -3,0,0,-3,0,2,-3,1,0, 3,0,0,3,0,2,3,1,0
  ],3));
  g.setIndex(Array.from({length:6144},(_,i)=>i%6));
  const wall=new T.Mesh(g);
  wall.earthLayer='detail';
  const field={...section(wall),order:1};
  const roof={...section(new T.Mesh(new T.BoxGeometry())),order:2};
  roof.o.regions=[];
  const tool={r:1.5,box:new T.Box3(V(-2,-1,-1),V(2,1,2))};
  const plan={tool,street:[],outer:[field],props:[roof],roof:[roof],previous:[]};
  const seen=new Set();
  assert.deepEqual(requestCut(plan,new Set()).outer,[1]); // no prepared picking tree
  prepareSurface(g);
  const result=requestCut(plan,seen);
  assert.deepEqual(result.outer,[]);
  assert.deepEqual(result.added.map(f=>f.order),[2]);
  assert(!seen.has(1));
  // A cut in the valley can need both walls beyond its box.
  assert.deepEqual(requestCut({...plan,props:[],roof:[]},new Set()).outer,[1]);
  tool.box.max.x=3;
  assert.deepEqual(requestCut(plan,seen).added.map(f=>f.order),[1]);
});

test('idle copies are transferable without detaching original layers or overwriting a live cut',()=>{
  const g=new T.PlaneGeometry(16,16,360,360);
  const f={...section(new T.Mesh(g)),order:81};
  const small={...section(new T.Mesh(new T.BoxGeometry())),order:82};
  const seen=new Set(),messages=[];
  const send=(fields,transfer)=>messages.push(...structuredClone(fields,{transfer}));
  const work=preloadLayers([f,small],seen,send);
  assert(!work.next().done);
  assert(!seen.has(f.order));
  assert.equal(messages.length,0);
  for(const _ of work){}
  assert.deepEqual([...seen],[81,82]);
  assert.deepEqual(messages,mirror([f,small],new Set()));
  assert(g.index.count>0&&g.attributes.position.array.byteLength>0);
  messages.length=0;seen.clear();
  const interrupted=preloadLayers([f,small],seen,send);
  assert(!interrupted.next().done);
  assert.equal(mirror([f],seen).length,1);
  for(const _ of interrupted){}
  assert.deepEqual(messages.map(f=>f.order),[82]);
});

test('cross streets and finished lots can both prepare paint before the ground is attached',async()=>{
  const scene=new T.Group(),staging=new T.Group(),lot=group(staging,33,0,47.5);
  const plane=(parent,name,y)=>{
    const mesh=new T.Mesh(new T.PlaneGeometry(4,3).rotateX(-Math.PI/2),new T.MeshStandardMaterial());
    mesh.name=name;mesh.position.y=y;parent.add(mesh);
    return mesh;
  };
  const slab=plane(lot,'Lemon paving',.144);
  const turf=plane(scene,'Matcha turf',.1);
  turf.position.set(33,.1,47.5);
  const curb=box(scene,0xa7a395,33,.06,47.5,.17,.13,4);
  const events=Array.from({length:257},(_,i)=>({
    cell:{x:33,y:.144,z:47.5,key:'vanilla'},vol:2,seed:i,up:[0,0,1],
    stroke:{biteScale:3,body:2,links:[]}
  }));
  const worker=()=>({enabled:true,reline(){},dispose(){},
    async resurface(tool,triangles,surfaces,batched=false){
      const map=new Map();
      for(const {f,offsets} of surfaces)if(batched||f.primary)map.set(f.o,{edge:f.edge,offsets});
      return map;
    }
  });
  const early=previewStreet(events,false,8,worker);
  early.start(scene,staging);
  const first=early.jobs.get(events[0]);
  const start=await first.coating;
  assert(!start.has(slab),'the pre-batch object cannot own the final mask');
  assert.equal(start.get(curb).edge,true);
  assert.equal(start.get(turf).edge,false);
  scene.add(lot);batch(lot);
  early.lots([lot]);
  const actual=lot.children.find(o=>o.name==='Lemon paving');
  const coating=await first.coating;
  assert(actual&&actual!==slab);
  assert(coating.has(actual)&&coating.has(turf)&&coating.has(curb));
  assert.equal(coating.get(actual).edge,false);
  assert.equal(first.lotsReady,true);
  early.finish(null,0);
});
