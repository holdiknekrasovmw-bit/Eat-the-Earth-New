import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {woodland} from '../src/copse.js';
import {Surface,V} from '../src/lib.js';
import {onEarth} from '../src/earth-space.js';
import {placeLandscape,bendGeometry} from '../src/valley-curve.js';
import {edibleGround} from '../src/ground.js';
import {biteSize} from '../src/growth.js';
import {latePower} from '../src/late-progression.js';

test('forest detail fits the original draw budget and the bark stays edible at every distance',t=>{
  const saved=globalThis.OffscreenCanvas;
  const ctx=new Proxy({},{get:()=>()=>{}});
  globalThis.OffscreenCanvas=class{getContext(){return ctx}};
  t.after(()=>{if(saved)globalThis.OffscreenCanvas=saved;else delete globalThis.OffscreenCanvas});
  const scene=new T.Scene(),soil=new Surface(),trees=woodland(soil),roots=[];
  // Nearby broadleaf and spruce, middle valley, then two highland trees.
  for(const [x,z,sides] of [[4.75,-2.25,8],[12.25,5.75,8],[25.25,-22.75,5],[62.75,-61.75,4],[85.75,-55.75,4]]){
    const q=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([u,v])=>soil.vert(x+u*.25,1.25,z+v*.25));
    const start=trees.canopy.length;
    trees.grow(q,x,z,.5,1.25,.15,.6);
    const {uvs,positions}=trees.canopy;
    const root=V();
    for(let i=0;i<sides;i++){
      // Include the closing facet, previously stretched over the whole tile.
      const u=uvs[2*(start+i)],next=uvs[2*(start+(i+1)%sides)];
      assert(u>.70&&u<.98&&Math.abs(u-next)<.17);
      root.add(V().fromArray(positions,3*(start+i)));
    }
    roots.push(root.multiplyScalar(1/sides));
  }
  trees.finish(scene);
  assert.equal(scene.children.length,1);
  const [mesh]=scene.children;
  assert(mesh.geometry.attributes.position.count<=3554);
  assert(mesh.geometry.index.count<=6000*3);
  bendGeometry(mesh.geometry);
  placeLandscape(scene,null);
  const geo={depth:(x,y)=>-y,flavor:()=>'matcha'};
  const ground=edibleGround({scene,map:{halfX:60,halfZ:90,base:()=>0},world:{geo},tags:[]});
  assert.equal(mesh.treeRows.length,9*roots.length);
  const original=mesh.geometry.index.array.slice();
  for(let i=0;i<roots.length;i++){
    const {x,y,z}=onEarth(...roots[i].toArray());
    const target={x,y,z,key:'matcha',entry:V(0,1,0)};
    const scoop={body:40,biteScale:68,form:'melon',tool:'melon'};
    const plan=ground.plan(target,517,V(0,0,-1),scoop);
    assert.equal(plan.trees?.size,1);
    const cut=ground.take(target,517,V(0,0,-1),scoop,plan);
    const [start,end]=mesh.treeRows.subarray(i*9);
    const ix=mesh.geometry.index.array;
    assert(!ix.subarray(start,end).some(Boolean));
    assert.deepEqual(ix.subarray(0,start),original.subarray(0,start));
    assert.deepEqual(ix.subarray(end),original.subarray(end));
    cut.undo();cut.release();
    assert.deepEqual(mesh.geometry.index.array,original);
  }
  const body=4,stroke={body,biteScale:biteSize(body)*latePower.melon.width,form:'melon',tool:'melon'};
  for(const {x,y,z} of roots){
    const ray=new T.Raycaster(onEarth(x,y+.085,z).add(V(3,0,0)),V(-1,0,0));
    const hit=()=>ray.intersectObjects([mesh,ground.root])[0];
    const first=hit();
    assert(first?.object===mesh);
    const cut=ground.take(ground.hit(first,body),47,V(0,1,0),stroke);
    scene.updateMatrixWorld(true);
    const after=hit();
    assert(cut.bit.volume>0&&after?.object.tile&&after.distance>first.distance);
    cut.undo();cut.release();
    assert.equal(hit().distance,first.distance);
  }
});
