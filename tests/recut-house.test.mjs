import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3,Group,Raycaster} from 'three/webgpu';
import {buildHome} from '../src/homes.js';
import {batch} from '../src/static.js';
import {plan} from '../src/portions.js';
import {carve} from '../src/carve.js';
import {hollow,split} from '../src/scoop.js';
import {pack} from '../src/transfer.js';
import {biteSize} from '../src/growth.js';
import {spoon} from '../src/tear.js';
import {V,rng} from '../src/lib.js';

test('signed blocks certify only intact or fully removed faces, including the narrow pizza cutter',()=>{
  const rand=rng(20261227);
  const direction=()=>V(rand()-.5,rand()-.5,rand()-.5).normalize();
  let inside=0,outside=0,mixed=0;
  for(const form of [undefined,'pizza','slab','spade','melon','whisk','star','golden']){
    for(let i=0;i<10;i++){
      const stroke={form,unit:14,biteScale:16,plunge:rand.range(.85,3),press:rand(),
        cant:rand.range(-1,1),rake:rand(),edge:[-.002,.005,.028,.016]};
      if(i%2)stroke.stance=[...direction().toArray(),rand(),rand()];
      const t=spoon(V(1,.4,2),direction(),direction(),.74,i*737,true,1,stroke,'velvet');
      for(let k=0;k<60;k++){
        const centre=t.o.clone().addScaledVector(direction(),rand()*1.8*t.r);
        const span=V(rand(),rand(),rand()).multiplyScalar(.24*t.r);
        const box=new Box3().setFromCenterAndSize(centre,span);
        const sign=t.distance.boxSign(box);
        if(!sign){mixed++;continue}
        if(sign<0)inside++;else outside++;
        for(let j=0;j<12;j++){
          const {min:a,max:b}=box;
          const p=j<8?V(j&1?a.x:b.x,j&2?a.y:b.y,j&4?a.z:b.z):
            V(rand.range(a.x,b.x),rand.range(a.y,b.y),rand.range(a.z,b.z));
          assert(sign*t.distance(p.x,p.y,p.z)>0);
        }
      }
    }
  }
  assert(inside>500&&outside>500&&mixed>500);
});

test('many small roof cuts keep a compact panel and a later large cut replays exactly',t=>{
  const doc=globalThis.document;
  t.after(()=>{if(doc===undefined)delete globalThis.document;else globalThis.document=doc});
  const pixels=(w,h)=>({data:new Uint8ClampedArray(4*w*h)}),gradient=()=>({addColorStop(){}});
  const context=new Proxy({createImageData:pixels,getImageData:(x,y,w,h)=>pixels(w,h),
    createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??(()=>{})});
  globalThis.document={createElement:()=>({getContext:()=>context})};
  const lot=new Group(),{tag}=buildHome(lot,{style:0,scenery:false});
  batch(lot);lot.updateMatrixWorld(true);plan(tag);carve(tag);
  const {slope,eave}=tag;
  const n=V(0,1,slope).normalize(),up=V(0,slope,-1).normalize();
  let house=tag.parts[0];
  const aim=(x,z)=>{
    const origin=V(x,eave-z*slope,z).addScaledVector(n,1.75);
    return new Raycaster(origin,n.clone().negate()).intersectObjects(house.root.children)[0].point;
  };
  const paint=()=>house.root.children.reduce((sum,m)=>sum+(m.material.filling?0:m.geometry.attributes.position.count),0);
  const before=paint(),old={body:1.1,biteScale:biteSize(1.1),press:.72,rake:.62,
    cant:-.18,edge:[-.003,.005,.022,.009],plunge:1.1};
  for(let i=0;i<12;i++){
    const p=aim(-2.7+(i%7-3)*.105,-2.37+((i/7|0)-2)*.105);
    house=hollow(house,p,n,up,89029+i,{filling:true},old).parts[0];
  }
  assert.equal(house.cuts.length,12);
  assert(paint()-before<12*2200,'intact panel faces must not retain every temporary midpoint');
  const point=aim(-2.679,-2.37);
  const stroke={...old,body:6.3,form:'slab',biteScale:biteSize(6.3)*1.2,edge:[.006,-.023,.014,.064]};
  const cut=volume=>hollow(house,point,n,up,89028,{filling:true},stroke,volume,true);
  const original=structuredClone(house.root.children.map(m=>pack(m.geometry)));
  const current=cut(),saved=cut(current.bit.volume);
  assert(current.bit.volume>0);
  assert(current.bit.bounds.equals(saved.bit.bounds));
  assert.deepEqual(house.root.children.map(m=>pack(m.geometry)),original,'Undo keeps the original paint and sponge');
  const snapshot=q=>[...q.parts,...q.loose].map(p=>[p.ids,p.gaps,p.root.children.map(m=>pack(m.geometry))]);
  assert.deepEqual(snapshot(current),snapshot(saved));
  // A plain distance wrapper disables the block shortcut. The triangles,
  // winding and shading at the rim must match even across old cut faces.
  const tool=current.tool;
  let classified=0;
  const normal={...tool,distance:(x,y,z)=>tool.distance(x,y,z)};
  const fast={...tool,distance:Object.assign((x,y,z)=>tool.distance(x,y,z),{
    boxSign:box=>{const sign=tool.distance.boxSign(box);if(sign)classified++;return sign}
  })};
  for(const m of house.root.children){
    const run=t=>{
      const {rest,take}=split(m.geometry,t,false,!m.material.filling,.34);
      return [rest&&pack(rest),take&&pack(take)];
    };
    assert.deepEqual(run(fast),run(normal));
  }
  assert(classified>100);
});
