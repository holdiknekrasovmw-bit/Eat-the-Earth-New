import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {buildHome} from '../src/homes.js';
import {Streetscape} from '../src/plan.js';
import {batch} from '../src/static.js';
import {plan} from '../src/portions.js';
import {carve} from '../src/carve.js';
import {hollow} from '../src/scoop.js';
import {encoded} from '../src/transfer.js';
import {checkpoint} from '../src/prop-checkpoint.js';
import {V} from '../src/lib.js';

const doc=globalThis.document;
before(()=>{
  const pixels=(w,h)=>({data:new Uint8ClampedArray(4*w*h)});
  const gradient=()=>({addColorStop(){}});
  const context=new Proxy({
    createImageData:pixels,getImageData:(x,y,w,h)=>pixels(w,h),
    createLinearGradient:gradient,createRadialGradient:gradient
  },{get:(o,k)=>o[k]??(()=>{})});
  globalThis.document={createElement:()=>({getContext:()=>context})};
});
after(()=>{if(doc===undefined)delete globalThis.document;else globalThis.document=doc});

function house(style,scenery){
  const lot=new T.Group();
  if(scenery)lot.scale.setScalar(.74);
  if(style%2)lot.scale.x*=-1;
  const {tag}=buildHome(lot,{style,scenery});
  batch(lot);lot.updateMatrixWorld(true);
  plan(tag);carve(tag,true);
  assert.equal(tag.parts.length,1);
  assert.equal(tag.parts[0].id,0);
  return tag.parts[0];
}
const cast=(part,eye,direction)=>new T.Raycaster(eye,direction).intersectObjects(part.root.children)[0];
const near=(a,b)=>assert(Math.abs(a-b)<.0001,`${a} differs from ${b}`);

test('one through-cut under a chimney releases the cap even when only small pots remain',()=>{
  for(const [style,x,dz,rise] of [[0,-5.81,1.11,1.053],[1,-6.986,-.687,1.119],
    [2,.637,-.715,.753],[4,-5.933,-.916,.813],[5,.392,.738,.933],[6,1.983,-.912,.826],[7,-5.918,-.817,1.132]]){
    const p=house(style,false),{back,eave,slope}=p.tag;
    carve(p.tag);
    const h=eave-back*.5*slope+rise;
    const cut=size=>hollow(p,V(x,h-.62,back*.5+dz+.363),V(0,0,1),V(0,1,0),82,{filling:true},
      {body:10,biteScale:size,press:.86,plunge:2,form:'slab',tool:'slab',edge:[.007,.001,.021,.006]});
    const notch=cut(4);
    assert.equal(notch.parts.length,1);
    assert(notch.parts[0].fixed&&notch.parts[0].bounds.max.y>h);
    for(const size of [19,21]){
      const {parts,loose}=cut(size);
      assert(parts.find(q=>q.fixed).bounds.max.y<h-.45,'floating trim on style '+style);
      assert(parts.some(q=>!q.fixed&&q.bounds.max.y>h)||loose.some(q=>q.bounds.max.y>h));
      if(size===19)assert(parts.some(q=>!q.fixed&&q.bounds.max.y>h));
    }
  }
});

test('rear glazing and garden doors stay within each original house and draw budget',()=>{
  for(const scenery of [false,true])for(let style=0;style<8;style++){
    const p=house(style,scenery),{back,hip}=p.tag;
    // The rear gutter was and remains the rearmost edge of each home.
    near(p.bounds.min.z,back-(hip?.6265:.6115));
    const budget=scenery?([3,4].includes(style)?5:6):(style===3?10:8);
    assert(p.root.children.length<=budget);
    for(const [x,y,z] of [[-2.619,2.08,back-.091],[6.752,1.59,-7.351]]){
      const hit=cast(p,V(x,y,z-1),V(0,0,1));
      assert.equal(hit.object.material.map?.name,'House / two-tone window reflections');
      near(hit.point.z,z);
    }
  }
});

test('the collector and the slate under it both accept replayable house bites',()=>{
  const p=house(2,false),{slope,eave}=p.tag;
  const n=V(0,1,slope).normalize(),u=V(0,slope,-1).normalize();
  const slate=V(.2405,eave+slope*2.375,-2.375).addScaledVector(u,-.939);
  const top=cast(p,slate.clone().addScaledVector(n,.5),n.clone().negate());
  near(top.distance,.334);
  const stroke={body:6.33,biteScale:7.8,press:.86,plunge:1.15,edge:[.007,.001,.021,.006]};
  carve(p.tag);
  const bite=hollow(p,top.point,n,u,73,{filling:true},stroke);
  assert(bite.bit.volume>0);
  const raw=encoded(p);
  // A saved stroke records the local target, slot and actual volume. Both
  // a new panel hit and a pre-panel slate hit must survive a cold replay.
  for(const point of [top.point,slate]){
    const recipe={slot:0,p:point.toArray(),n:n.toArray(),u:u.toArray(),stroke};
    const {history}=checkpoint([raw],[{recipe,seed:73,vol:bite.bit.volume}]);
    assert.equal(history.length,1);
    assert.equal(history[0].bit.volume,bite.bit.volume);
    if(point===top.point)assert.deepEqual(history[0].parts[0].ids,bite.parts[0].ids);
  }
});

test('number plates use the existing pole slots and keep the wire inventory in order',async()=>{
  const {prepareUtilities}=await import('../src/utility.js');
  const scene=new T.Group(),map=new Streetscape(),inventory=new Set();
  prepareUtilities(scene,map)({land:{altitude:()=>0}});
  scene.updateMatrixWorld(true);
  scene.traverse(o=>{for(const {tag} of o.regions||[])inventory.add(tag)});
  const all=[...inventory],poles=all.slice(0,17);
  assert.equal(all.length,73);
  assert(all.slice(17).every(t=>t.cord));
  for(const [i,tag] of poles.entries()){
    assert.equal(tag.kind,'pole');
    plan(tag);carve(tag,true);
    const hit=i<5?cast(tag.parts[0],V(-.4,1.86,0),V(1,0,0))
                 :cast(tag.parts[0],V(0,1.78,.4),V(0,0,-1));
    assert.equal(Math.floor(hit.uv.x*8)+8*Math.floor((1-hit.uv.y)*3),i);
  }
});
