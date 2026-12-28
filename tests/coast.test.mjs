import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Raycaster} from 'three/webgpu';
import {V} from '../src/lib.js';
import {onEarth} from '../src/earth-space.js';
import {landform} from '../src/watershed.js';
import {sailing} from '../src/coast.js';
import {scenery} from '../src/scenery.js';
import {jetty} from '../src/jetty.js';
import {bendGeometry,placeLandscape} from '../src/valley-curve.js';
import {edibleGround} from '../src/ground.js';
import {biteSize} from '../src/growth.js';
import {latePower} from '../src/late-progression.js';
import {profileDepth} from '../src/topography.js';
import {shape} from '../src/transfer.js';

const land=landform();
const size=8.95,stroke={form:'melon',body:size,biteScale:biteSize(size)*latePower.melon.width};
function fixture(){
  const scene=new Scene();
  sailing(scene,land);
  for(const m of scene.children)bendGeometry(m.geometry);
  placeLandscape(scene,null);
  const geo={depth:(x,y)=>onEarth(0,.05,0).y-y,flavor:()=> 'blueberry'};
  const ground=edibleGround({scene,map:{halfX:60,halfZ:90,base:()=>0},world:{geo},tags:[]});
  return {scene,ground,geo};
}
function point(x,y,z){
  const a=.067,c=Math.cos(a),s=Math.sin(a);
  return onEarth(2.23+c*x-s*z,y,41.68+s*x+c*z);
}
test('the fishing dock and all 17 boats retain their two batches and enclose every fitting',()=>{
  const scene=new Scene(),kit=scenery(land);
  sailing(scene,land);jetty(kit,Array(27).fill(0xc08042));
  assert.deepEqual(scene.children.map(m=>m.name),['Hillside details','Bay water']);
  const boats=scene.children[0];
  assert.deepEqual(boats.regions.map(q=>q.tag.name),[
    ...Array(17).fill('Sloop'),'Pier deck',...Array(12).fill('Mooring'),'Ice chest'
  ]);
  // Water trails are deliberately flat. Every edge in the boats and
  // solid pier must be shared by two faces with opposite winding.
  for(const g of [boats.geometry,kit.surface.geometry()]){
    const indices=g.index.array,edges=new Set();
    assert(indices instanceof Uint16Array);
    for(let i=0;i<indices.length;i+=3)for(let j=0;j<3;j++){
      const a=indices[i+j],b=indices[i+(j+1)%3];
      assert.notEqual(a,b);
      if(!edges.delete(b*65536+a))edges.add(a*65536+b);
    }
    assert.equal(edges.size,0);
  }
});
test('the board grooves and white mooring caps cut through to cake',()=>{
  const {scene,ground}=fixture(),up=V(0,0,1);
  for(const [x,z] of [[1.074,0],[1.1205,.065],[1.212,.19]]){
    const ray=new Raycaster(point(x,.79,z),V(0,-1,0));
    const hit=()=>ray.intersectObject(scene)[0];
    const original=hit(),cell=ground.hit(original,size);
    assert.equal(cell.landmark?.name,z===.19?'Mooring':'Pier deck');
    const cut=ground.take(cell,344,up,stroke);
    assert(cut.bit.volume>0);
    const after=hit();
    assert(after?.object.tile);
    assert(after.distance>original.distance+.32&&after.distance<original.distance+.92);
    cut.undo();cut.release();
    assert.equal(hit().distance,original.distance);
  }
});
test('the red sloop contains cake through the cabin into the hull',()=>{
  const {scene,ground}=fixture(),a=1.259,c=Math.cos(a),s=Math.sin(a);
  const x=9.1,z=48.189,y=land.altitude(x,z),f=.729;
  const from=onEarth(x-f*.245*c,y+f*.4,z-f*.245*s);
  const ray=new Raycaster(from,V(0,-1,0));
  const hit=()=>ray.intersectObject(scene)[0];
  for(let i=0;i<3;i++){
    const before=hit(),cell=ground.hit(before,size);
    if(!i)assert.equal(cell.landmark?.name,'Sloop');
    const cut=ground.take(cell,841+i,V(1,0,0),stroke);
    assert(cut.bit.volume>0);
    const after=hit();
    assert(after?.object.tile);
    assert(after.distance>before.distance+.3&&after.distance<before.distance+.87);
    cut.release();
  }
});
test('the fishing chest under its white lid contains cake at melon baller size',()=>{
  const {scene,ground,geo}=fixture();
  const ray=new Raycaster(point(.332,.62,-.088),V(0,-1,0)),up=V(1,0,0);
  const hit=()=>ray.intersectObject(scene)[0];
  const original=hit(),first=original.distance,actions=[];
  assert.equal(ground.hit(original,size).landmark?.name,'Ice chest');
  for(let i=0;i<2;i++){
    const before=hit(),cell=ground.hit(before,size);
    const plan=ground.plan(cell,841+i,up,stroke);
    const depth=profileDepth(geo,shape(plan.tool.params),structuredClone(plan.profile),()=>0);
    const p=before.point;
    assert(depth(p.x,p.y-.45,p.z)>0,'cooler behind the lid is hollow');
    const cut=ground.take(cell,841+i,up,stroke,plan);
    actions.push(cut);
    assert(cut.bit.volume>0);
    const next=hit();
    assert(next?.object.tile);
    assert(next.distance>before.distance+.35&&next.distance<before.distance+.87);
    for(const dx of [-.2,0,.2])for(const dz of [-.2,0,.2]){
      const probe=new Raycaster(ray.ray.origin.clone().add(V(dx,0,dz)),ray.ray.direction);
      assert(probe.intersectObject(scene)[0]?.object.tile,'gap in the cut face');
    }
  }
  for(const cut of actions.reverse()){cut.undo();cut.release()}
  assert.equal(hit().distance,first);assert.equal(ground.eaten,0);
});
