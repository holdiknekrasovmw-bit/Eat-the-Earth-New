import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {onEarth} from '../src/earth-space.js';
import {scenery} from '../src/scenery.js';
import {trafficCar} from '../src/cars-traffic.js';
import {orchard} from '../src/orchard.js';
import {bendGeometry,placeLandscape} from '../src/valley-curve.js';
import {edibleGround} from '../src/ground.js';
import {profileOf,profileDepth,section} from '../src/topography.js';
import {spoon} from '../src/tear.js';
import {shape} from '../src/transfer.js';
import {biteSize} from '../src/growth.js';
import {lateWidths} from '../src/late-progression.js';

const stroke={biteScale:biteSize(6.09)*lateWidths.tongs,body:6.09,form:'grip'};
function fixture(hay){
  const scene=new T.Scene(),kit=scenery({altitude:()=>1.08});
  const x=-10.432,z=3.508,base=onEarth(x,1.08,z);
  if(hay)orchard(kit.surface).bale(kit.place(x,z),0,0,.187,0xefa554);
  else trafficCar(kit,x,z,0,'pickup',0x35aebb,1);
  const mesh=kit.finish(scene,'Lemon paving',{flatShading:false});
  bendGeometry(mesh.geometry);placeLandscape(scene,null);
  const geo={depth:(x,y)=>base.y-y,flavor:()=> 'matcha'};
  const ground=edibleGround({scene,map:{halfX:60,halfZ:90,base:()=>0},world:{geo},tags:[]});
  const ray=new T.Raycaster(V(),V(-1,0,0));
  const eye=base.clone().add(hay?V(4,1.6,.27):V(4,.85,.284));
  function hit(y=0,z=0){
    ray.ray.origin.copy(eye).add(V(0,y,z));
    return ray.intersectObjects([mesh,ground.root])[0];
  }
  function take(seed,replay){
    const before=hit(),cell=ground.hit(before,6.09),up=V(0,1,0);
    const settings=replay?{...stroke,restoring:replay}:stroke;
    const plan=ground.plan(cell,seed,up,settings);
    const depth=profileDepth(geo,shape(plan.tool.params),structuredClone(plan.profile),()=>0);
    const p=before.point;
    assert(depth(p.x-.12,p.y,p.z)>0,'Transferred brush lost the interior');
    const cut=ground.take(cell,seed,up,settings,plan);
    scene.updateMatrixWorld(true);
    const after=hit();
    assert(after?.object.tile,'No cake lining at centre');
    assert(after.distance>before.distance+.05&&after.distance<before.distance+.45,'Bite went through the object');
    return cut;
  }
  return {hit,take,ground};
}

test('turquoise pickup grille, trim and hood enclose a single cake even after replay',()=>{
  const {hit,take,ground}=fixture(false);
  const original=hit().distance;
  const first=take(829),distance=hit().distance;
  for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++){
    const sample=hit(i*.027,j*.027);
    assert(sample&&sample.distance<original+.45,'See-through grille at '+i+','+j);
  }
  const second=take(830);
  second.undo();second.release();
  assert.equal(hit().distance,distance);
  const volume=first.bit.volume;
  first.undo();first.release();
  assert.equal(hit().distance,original);assert.equal(ground.eaten,0);
  take(829,volume);
  assert.equal(hit().distance,distance);
});

test('a tunnel into a hay roll stays lined after the original surface is out of reach',()=>{
  const {take,hit,ground}=fixture(true);
  const original=hit().distance,cuts=[];
  for(let i=0;i<6;i++)cuts.push(take(829+i));
  assert(hit().distance>original+1);
  for(const cut of cuts.reverse()){cut.undo();cut.release()}
  assert.equal(hit().distance,original);
  assert.equal(ground.cells.size,0);
});

test('the gap between two props stays empty even on a return cut',()=>{
  const fields=[-1,1].map(x=>{
    const m=new T.Mesh(new T.BoxGeometry(.4,2,2).translate(100+x,3,1));
    m.earthLayer='detail';
    return section(m);
  });
  const tool=spoon(V(100,3,1),V(1,0,0),V(0,1,0),.26,829,true,1,stroke);
  const geo={depth:(x,y)=>-y};
  for(const continuing of [false,true]){
    const profile=profileOf(tool,fields,[],continuing);
    const depth=profileDepth(geo,tool,profile,()=>0);
    for(const x of [99.8,100,100.2])assert(depth(x,3,1)<0);
  }
});
