import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {onEarth} from '../src/earth-space.js';
import {scenery} from '../src/scenery.js';
import {cropland} from '../src/crops.js';
import {orchard} from '../src/orchard.js';
import {bendGeometry,placeLandscape} from '../src/valley-curve.js';
import {edibleGround} from '../src/ground.js';
import {biteSize} from '../src/growth.js';
import {lateWidths} from '../src/late-progression.js';

test('harvest rows, cut-off furrows and fences share one closed, repeatable field mesh',()=>{
  const farms=[{x:-1,z:12.9,w:2,d:3,a:0,type:5},{x:-3,z:17,w:2,d:3,a:0,type:0}];
  function build(){
    const scene=new T.Group();
    cropland(scene,{altitude:()=>1.08},{farms,roadAt:(x,z)=>Math.abs(z-17)<.12});
    assert.equal(scene.children.length,1);
    return scene.children[0].geometry;
  }
  const original=globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas=class{
    getContext(){
      return new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})});
    }
  };
  try{
    const a=build(),b=build(),p=a.attributes.position,uv=a.attributes.uv,idx=a.index.array;
    assert.deepEqual(a.index.array,b.index.array);
    assert.deepEqual(p.array,b.attributes.position.array);
    assert(uv.array.every(v=>v>=0&&v<=1));
    // A fruit must occupy the interior of the original empty plot.
    assert(p.array.some((v,i)=>i%3===1&&v>1.18&&Math.abs(p.array[i-1]+1)<.68&&Math.abs(p.array[i+1]-12.9)<1.2));
    const edges=new Set();
    for(let i=0;i<idx.length;i+=3)for(let j=0;j<3;j++){
      const start=idx[i+j],end=idx[i+(j+1)%3];
      assert.notEqual(start,end);
      assert(!edges.has(start*p.count+end),'duplicate directed edge');
      edges.add(start*p.count+end);
    }
    for(const key of edges)assert(edges.has(key%p.count*p.count+Math.floor(key/p.count)),'open edge');
  }finally{
    if(original)globalThis.OffscreenCanvas=original;
    else delete globalThis.OffscreenCanvas;
  }
});

test('a narrow scoop across an orchard trunk clears only that fruit tree',t=>{
  const original=globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas=class{
    getContext(){
      return new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})});
    }
  };
  t.after(()=>{if(original)globalThis.OffscreenCanvas=original;else delete globalThis.OffscreenCanvas});
  const scene=new T.Scene(),farms=[{x:-1,z:12.9,w:2,d:3,a:.37,type:4}];
  cropland(scene,{altitude:()=>1.08},{farms,roadAt:()=>false});
  const [mesh]=scene.children,rows=mesh.treeRows;
  assert(rows.length>9);
  const [start,end,u,h,v]=rows;
  const {x,y,z}=onEarth(u,h,v);
  bendGeometry(mesh.geometry);placeLandscape(scene,null);
  const geo={depth:(_,alt)=>y-alt,flavor:()=>'matcha'};
  const ground=edibleGround({scene,map:{halfX:60,halfZ:90,base:()=>0},world:{geo},tags:[]});
  const before=mesh.geometry.index.array.slice();
  const target={x,y:y+.14,z,key:'matcha',entry:V(0,1,0)};
  const stroke={body:13.1,biteScale:20,form:'melon',tool:'melon'};
  const cut=ground.take(target,384,V(0,0,-1),stroke);
  assert(cut.bit.volume>0);
  assert(!mesh.geometry.index.array.subarray(start,end).some(Boolean));
  assert.deepEqual(mesh.geometry.index.array.subarray(rows[9],rows[10]),before.subarray(rows[9],rows[10]));
  cut.undo();cut.release();
  assert.deepEqual(mesh.geometry.index.array,before);
});

test('successive melon baller cuts expose solid cake through a pumpkin and undo cleanly',()=>{
  const scene=new T.Scene(),kit=scenery({altitude:()=>1.08});
  const x=-1.134,z=12.852,base=onEarth(x,1.08,z);
  orchard(kit.surface).squash(kit.place(x,z),0,0,.13,.25,0xee701f);
  const mesh=kit.finish(scene,'Matcha turf',{flatShading:false});
  bendGeometry(mesh.geometry);placeLandscape(scene,null);
  const geo={depth:(x,y)=>base.y-y,flavor:()=> 'matcha'};
  const ground=edibleGround({scene,map:{halfX:60,halfZ:90,base:()=>0},world:{geo},tags:[]});
  const ray=new T.Raycaster(base.clone().add(V(4,1.66,.17)),V(-1,0,0));
  const hit=()=>ray.intersectObjects([mesh,ground.root])[0];
  const stroke={biteScale:biteSize(8.95)*lateWidths.melon,body:8.95,form:'melon'};
  const original=hit().distance,cuts=[];
  for(let i=0;i<3;i++){
    const before=hit(),cell=ground.hit(before,stroke.body);
    cuts.push(ground.take(cell,826+i,V(0,1,0),stroke));
    scene.updateMatrixWorld(true);
    const after=hit();
    assert(after?.object.tile,'missing cake lining');
    assert(after.distance>before.distance+.05&&after.distance<before.distance+1.1);
  }
  for(const cut of cuts.reverse()){cut.undo();cut.release()}
  assert.equal(hit().distance,original);
  assert.equal(ground.cells.size,0);
});
