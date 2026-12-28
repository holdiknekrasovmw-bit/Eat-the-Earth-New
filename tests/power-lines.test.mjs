import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {carve,fragmentAt} from '../src/carve.js';
import {plan} from '../src/portions.js';
import {Streetscape} from '../src/plan.js';
import {geography,onEarth,fieldUnit} from '../src/earth-space.js';
import {gravity,rapierReady} from '../src/gravity.js';
import {restoreWireContact} from '../src/power-lines.js';
import {hollow} from '../src/scoop.js';
import {encoded,decoded} from '../src/transfer.js';
import {stock} from '../src/stock.js';
import {surfaceRaycast,prepareSurface} from '../src/ray-sections.js';
import {forkStage,timings} from '../src/fork.js';
import {tools} from '../src/cutlery.js';
import {response} from '../src/pressure.js';
import {biteSize} from '../src/growth.js';
import {inReach} from '../src/reach.js';
import {crumbs} from '../src/crumbs.js';

// Exercise the authored meshes without sending a frame to a window.
globalThis.OffscreenCanvas=class{
  getContext(){
    return new Proxy({createImageData:(w,h)=>({data:new Uint8ClampedArray(4*w*h)})},
      {get:(target,key)=>target[key]??(()=>{})});
  }
};
const {prepareUtilities}=await import('../src/utility.js');
const scene=new T.Group(),map=new Streetscape({id:'planet',index:0,start:1});
const geo=geography();
prepareUtilities(scene,map)(geo);
map.drop=()=>0;
scene.updateMatrixWorld(true);
const inventory=new Set();
scene.traverse(o=>{for(const q of o.regions||[])inventory.add(q.tag)});
const tags=[...inventory],poles=tags.filter(t=>t.kind==='pole'),spans=tags.filter(t=>t.cord);
tags.forEach(plan);
const where=tag=>V().setFromMatrixPosition(tag.frame);
const shaft=x=>poles.find(t=>where(t).x===x&&where(t).z===-41);
const serving=new T.MeshStandardMaterial({side:T.DoubleSide});serving.filling=true;serving.recipe='roll';
const stroke={body:6,biteScale:19,press:1,cant:.03,rake:.628,tool:'mint',edge:[.007,.001,.021,.006]};
const near=(a,b,eps=.00001)=>assert(Math.abs(a-b)<eps,a+' != '+b);
const span=spans.find(t=>t.cord.axis[0][0]===-24&&t.cord.axis[0][2]<-42);
const settled=r=>[...r.rigs][0].snapshot().here;

test('all roadside poles meet the surface, including the sloping apiary verge',()=>{
  assert.equal(poles.length,17);
  assert.equal(spans.length,56);
  for(const tag of poles){
    const {x,y,z}=where(tag);carve(tag,true);
    const bottom=y+tag.parts[0].bounds.min.y;
    if(Math.abs(x)>map.halfX){
      const u=x/fieldUnit,v=z/fieldUnit,grade=onEarth(u,geo.land.altitude(u,v),v).y;
      near(y,grade);assert(bottom<grade-.10);
      if(x===-81&&z>0){near(z,39.21);assert(y<-.8)}
    }else if(tag.name==='Telephone pole'){
      near(Math.abs(z),41);near(y,.122);
    }
  }
});

test('legacy cable hits stay on the same span while current hits are unchanged',()=>{
  const {cord}=span,current=V(...cord.axis[9]),normal=[0,0,1];
  const hit=current.clone().addScaledVector(V(...normal),cord.radius);
  const unchanged=hit.clone();
  restoreWireContact(cord,hit,normal);
  assert.deepEqual(hit,unchanged);
  const old=V(-37.5,10.4-.86,-40.65+cord.radius);
  restoreWireContact(cord,old,normal);
  near(old.x,-37.5);assert(old.distanceTo(current)<cord.radius);
});

test('a severed crossarm drops its wires, preserves the other mounts, and undoes in reverse',async()=>{
  await rapierReady;
  const sim=gravity({scene,map,tags,lights:{sun:{shadow:{}}}});
  const tick=frames=>{for(let i=0;i<frames;i++)sim.update(1/60)};
  const camera={position:V(-51,3,-39.5)};
  const cutPole=x=>{
    const tag=shaft(x);carve(tag);
    const p=tag.parts[0],cut=hollow(p,V(0,1.56,.11),V(0,0,1),V(0,1,0),2271,serving,stroke);
    assert(cut.parts.some(p=>p.fixed)&&cut.parts.some(p=>!p.fixed));
    camera.position.x=x;
    return sim.detach(p,camera,cut);
  };
  try{
    const post=shaft(-51);carve(post);
    const nick=hollow(post.parts[0],V(0,1.56,.15),V(0,0,1),V(0,1,0),31,serving,{...stroke,biteScale:2});
    const nibble=sim.detach(post.parts[0],camera,nick);
    assert(nibble?.bit);assert(!spans.some(t=>t.rigs));nibble.undo();nibble.release();
    for(let i=0;i<2;i++){
      const first=cutPole(-51),original=settled(span);
      assert.equal(spans.filter(t=>t.rigs).length,6);
      tick(60);
      const moving=settled(span);
      near(moving[0].distanceTo(original[0]),0);
      assert(moving.at(-1).y<original.at(-1).y-1);
      tick(210);
      const fell=settled(span);
      assert(fell[0].y>10&&fell.at(-1).y<.35);
      const second=cutPole(-24);tick(360);
      assert(settled(span).every(p=>p.y<1.1));
      second.undo();
      for(const [j,p] of settled(span).entries())near(p.distanceTo(fell[j]),0);
      first.undo();
      assert.equal(sim.rigs.size,0);assert(!span.rigs);
      first.release();second.release();
    }
  }finally{sim.reset();sim.w.free()}
});

test('a cable splits into two edible strands and keeps the same local cut after falling',async()=>{
  await rapierReady;
  const sim=gravity({scene,map,tags,lights:{sun:{shadow:{}}}});
  try{
    carve(span);
    const base=span.parts[0],recipe=V(...span.cord.axis[9]);
    const part=decoded(structuredClone(encoded(base)));
    part.form=stock(part);
    assert(part.form.ids.length>3000);
    const cut=hollow(base,recipe,V(0,0,1),V(0,1,0),123,serving,{...stroke,biteScale:3});
    assert(cut.bit?.volume>0);assert.equal(cut.parts.length,2);
    const split=sim.detach(base,{position:V(-37,8,-41)},cut);
    // A first pick can cache this shell high above the road.
    const cast=surfaceRaycast();
    for(const r of span.rigs)for(const m of r.skin.children)prepareSurface(m.geometry);
    for(let i=0;i<300;i++)sim.update(1/60);
    assert.equal(span.rigs.size,2);
    for(const r of span.rigs){
      const {here,marks}=r.snapshot(),j=3;
      assert(Math.min(here[0].y,here.at(-1).y)<.25);
      assert(Math.max(here[0].y,here.at(-1).y)>10);
      const ray=new T.Raycaster(here[j].clone().add(V(0,0,.2)),V(0,0,-1),0,.4);
      const direct=[],hits=[],shell=r.skin.children[0];
      shell.raycast(ray,direct);cast(shell,ray,hits);
      assert(direct.length>0);
      assert.deepEqual(hits.map(h=>h.faceIndex),direct.map(h=>h.faceIndex));
      r.aim(here[j]);
      const p=here[j].clone().applyMatrix4(r.root.matrixWorld.clone().invert());
      near(p.distanceTo(V(...span.cord.axis[Math.round(marks[j])])),0);
      assert.equal(fragmentAt(span,0,p),r.group[0]);
      assert(r.skin.children.every(m=>m.portion===r.group[0]));
    }
    const piece=[...span.rigs][0],point=piece.snapshot().here[4];
    piece.aim(point);
    const local=point.clone().applyMatrix4(piece.root.matrixWorld.clone().invert());
    const source=fragmentAt(span,0,local);
    const bite=hollow(source,local,V(0,0,1),V(0,1,0),249,serving,{...stroke,biteScale:3});
    const twice=sim.detach(source,{position:V(-37,2,-41)},bite);
    assert(twice.bit.volume>0);assert.equal(span.rigs.size,3);
    for(let i=0;i<180;i++)sim.update(1/60);
    assert([...span.rigs].some(r=>r.snapshot().here.every(v=>v.y<.28)));
    twice.undo();twice.release();
    assert.equal(span.rigs.size,2);
    split.undo();split.release();
    assert.equal(sim.rigs.size,0);
  }finally{sim.reset();sim.w.free()}
});

test('a 4.05× forkful draws cream from both falling cable ends, snaps and sheds four beads',async t=>{
  await rapierReady;
  globalThis.innerWidth=1440;globalThis.innerHeight=900;
  t.after(()=>{delete globalThis.innerWidth;delete globalThis.innerHeight});
  const sim=gravity({scene,map,tags,lights:{sun:{shadow:{}}}});
  const body=4.05,scale=biteSize(body),camera=new T.PerspectiveCamera(54,1.6,.045,1200);
  camera.bodySize=map.bodySize=body;
  const tag=spans.find(t=>t.cord.axis.at(-1)[2]===-37.39);
  const target=V(...tag.cord.axis[16]).applyMatrix4(tag.frame);
  camera.position.set(target.x,4.1495,target.z+1.04212);
  camera.lookAt(target);camera.updateMatrixWorld(true);
  const ray=new T.Raycaster();ray.setFromCamera({x:0,y:0},camera);
  const region=tag.regions[0],hit=ray.intersectObject(region.mesh)
    .find(h=>3*h.faceIndex>=region.start&&3*h.faceIndex<region.end);
  assert(hit&&inReach(camera,hit.point));
  const normal=hit.face.normal.clone().transformDirection(region.mesh.matrixWorld);
  if(normal.dot(ray.ray.direction)>0)normal.negate();
  normal.multiplyScalar(.66).addScaledVector(ray.ray.direction,-.58).normalize();
  const options={lite:true,still:false},item=tools[0];
  const hand=forkStage(null,options,scene,camera,new T.DirectionalLight());
  const fx=crumbs(scene,hand,map,camera,options);
  const ribbons=scene.children.filter(o=>o.name==='Buttercream');
  const drops=scene.getObjectByName('Drops of icing');
  const input={x:.5,y:.5,space:hit.distance/body,normal};
  const b={point:hit.point,normal,body,biteScale:scale,perks:{tool:item.id,tempo:1},
    radius:.0445*scale/body,reaction:response(item.id,'roll'),age:0,sliceTime:timings.slice,
    chew:0,seed:1509210611,sourceTag:tag,twist:0,pullBias:0,rockX:0,rockY:0};
  try{
    hand.equip(item);
    for(let i=0;i<9;i++)hand.move(.07,.3,null,input,0);
    hand.prepare(b);
    for(let j=1;j<=36;j++){
      const dt=timings.slice/36;
      b.age=dt*j;b.touched=b.age>=timings.touch;
      hand.move(dt,b.age,b,input,0);
    }
    carve(tag);
    const source=tag.parts[0],p=b.point.clone().applyMatrix4(tag.frame.clone().invert());
    const cut=hollow(source,p,normal,b.up,b.seed,serving,b.stroke);
    Object.assign(b,sim.detach(source,camera,cut));
    assert(hand.grab(b));fx.breakOff(b);
    assert.equal(b.wireEnds.length,2);
    const dt=1/60,shift=new T.Matrix4(),first=V();
    let snapped=0,peak=0;
    for(let i=1;i<=20;i++){
      b.age=timings.slice+i*dt;
      sim.update(dt);hand.move(dt,b.age,b,input,0);fx.update(dt,b);
      if(i===6)for(const [j,m] of ribbons.entries()){
        assert(m.visible&&m.geometry.drawRange.count===m.geometry.index.count);
        assert(m.geometry.attributes.normal.array.every(Number.isFinite));
        // The source moves with the live skin, not the original wire.
        assert(b.wireEnds[j].skin.children.some(o=>{
          const attr=o.geometry.attributes.position;
          for(let k=0;k<attr.count;k++)if(V().fromBufferAttribute(attr,k).distanceToSquared(m.position)<1e-12)return true;
        }));
      }
      for(const [j,m] of ribbons.entries())if(m.visible&&m.geometry.drawRange.count<m.geometry.index.count)snapped|=1<<j;
      if(drops.count&&!peak){drops.getMatrixAt(drops.count-1,shift);first.setFromMatrixPosition(shift)}
      peak=Math.max(peak,drops.count);
    }
    assert.equal(snapped,3);assert.equal(peak,4);
    assert(ribbons.every(m=>!m.visible));
    drops.getMatrixAt(drops.count-1,shift);
    assert(V().setFromMatrixPosition(shift).y<first.y);
    hand.consume();fx.clear();b.undo();b.release();
    assert.equal(drops.count,0);assert.equal(sim.rigs.size,0);assert(!tag.rigs);
  }finally{sim.reset();sim.w.free()}
});
