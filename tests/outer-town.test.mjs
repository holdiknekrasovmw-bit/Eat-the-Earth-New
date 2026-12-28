import test,{before} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {G,Streetscape} from '../src/plan.js';
import {outskirts} from '../src/surroundings.js';
import {sideStreets} from '../src/side-streets.js';
import {groundMaterials} from '../src/paving.js';
import {edibleGround} from '../src/ground.js';
import {plan} from '../src/portions.js';
import {carve} from '../src/carve.js';
import {hollow} from '../src/scoop.js';
import {encoded} from '../src/transfer.js';
import {checkpoint} from '../src/prop-checkpoint.js';

const town=new T.Group(),houses=new Set();
before(async()=>{
  const pixels=(w,h)=>({data:new Uint8ClampedArray(4*w*h)});
  const gradient=()=>({addColorStop(){}});
  const context=new Proxy({
    createImageData:pixels,getImageData:(x,y,w,h)=>pixels(w,h),
    createLinearGradient:gradient,createRadialGradient:gradient
  },{get:(o,k)=>o[k]??(()=>{})});
  const {document,MessageChannel}=globalThis;
  try{
    globalThis.document={createElement:()=>({getContext:()=>context})};
    globalThis.MessageChannel=undefined;
    const map=new Streetscape(),m=groundMaterials({
      road:new T.Texture(),turf:new T.Texture(),pavement:new T.Texture(),bark:new T.Texture()
    });
    await outskirts(town,m,map);
    sideStreets(town,m,map);
    town.updateMatrixWorld(true);
    town.traverse(o=>{for(const {tag} of o.regions||[])if(tag.kind==='house')houses.add(tag)});
  }finally{
    if(document===undefined)delete globalThis.document;else globalThis.document=document;
    globalThis.MessageChannel=MessageChannel;
  }
});

test('outer lots and both courts keep their house order and material budgets',()=>{
  assert.deepEqual([...houses].map(t=>t.number),[224,212,208,220,204,216,224,200,301,303,401,403]);
  const budgets={'Beyond the block':13,'Briar Avenue park':8,'Maple Court':38,'Willow Court':36};
  for(const g of town.children){
    if(!(g.name in budgets))continue;
    let draws=0;
    g.traverse(o=>{if(o.isMesh)draws++});
    assert(draws<=budgets[g.name],g.name+' exceeded draw budget');
  }
});

test('park paving joins are continuous, cut through to cake and restore on undo',()=>{
  const scene=new T.Scene(),path=town.getObjectByName('Park path').clone();
  path.applyMatrix4(town.getObjectByName('Briar Avenue park').matrixWorld);
  scene.add(path);
  const field=edibleGround({scene,map:{halfX:60,halfZ:90,base:()=>G},
    world:{geo:{depth:(x,y)=>G-y}},tags:[]});
  const cast=z=>new T.Raycaster(V(0,.4,z),V(0,-1,0)).intersectObject(scene)[0];
  const seam=-54.6-20/34,hit=cast(seam);
  assert.equal(hit.object.groundKey,'caramel');
  assert(Math.abs(hit.point.y-G-.0025)<1e-6);
  assert(Math.abs(cast(seam+.05).point.y-G-.0095)<1e-6);
  const cut=field.take({...hit.point,key:'caramel',entry:V(0,1,0)},73,V(0,0,1),
    {biteScale:2.1,body:1.7,form:'spoon'});
  assert(cut.bit.volume>0);
  for(const z of [seam-.02,seam+.02])assert(cast(z).point.y<G);
  cut.undo();cut.release();
  assert.equal(cast(seam).object,path);
});

test('old garage panels and new handles replay through the same house slot',()=>{
  const [tag]=houses;
  plan(tag);carve(tag,true);
  assert.equal(tag.parts.length,1);
  const [part]=tag.parts;
  const ray=new T.Raycaster(V(5.688,1.075,.93),V(0,0,-1));
  const {point}=ray.intersectObjects(part.root.children)[0];
  assert(Math.abs(point.z-.5)<1e-5);
  const stroke={body:3.54,biteScale:4.16,plunge:1.16,press:.82,edge:[.007,.001,.021,.006]};
  carve(tag);
  const bite=hollow(part,point,V(0,0,1),V(0,1,0),73,{filling:true},stroke);
  assert(bite.bit.volume>0);
  const raw=encoded(part);
  for(const z of [point.z,.4305]){
    const recipe={slot:0,p:[point.x,point.y,z],n:[0,0,1],u:[0,1,0],stroke};
    const {history}=checkpoint([raw],[{recipe,seed:73,vol:bite.bit.volume}]);
    assert.equal(history.length,1);
    assert.equal(history[0].bit.volume,bite.bit.volume);
  }
});
