import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {crumbs} from '../src/crumbs.js';
import {kitchenHead} from '../src/kitchen.js';
import {toolById} from '../src/cutlery.js';
import {V} from '../src/lib.js';

test('the ladle spills from its rolled lip and the last drop falls independently during a turn',()=>{
  const scene=new T.Scene(),handle=new T.Group(),fork=new T.Group(),camera=new T.PerspectiveCamera();
  scene.add(handle);handle.add(fork);
  fork.item=toolById.tide;
  const {pieces}=kitchenHead(fork.item,()=>{},()=>{});
  fork.add(new T.Mesh(pieces[0].geometry));
  fork.scale.set(.000394,.00057,.000443);fork.position.y=-.145;
  handle.position.set(0,0,-.32);handle.rotation.x=-1.25;
  const options={still:false},body=camera.bodySize=1300;
  const fx=crumbs(new T.Scene(),{scene,handle,fork},{bodySize:body},camera,options);
  const syrup=scene.getObjectByName('Ladle drizzle'),{geometry:g}=syrup;
  const bite={aim:{},bit:{key:'ube'},body,fleck:.055*body,sliceTime:.436,snapped:true};
  function step(age){
    bite.age=bite.sliceTime+age;
    scene.updateMatrixWorld();camera.updateMatrixWorld();
    fx.update(1/60,bite);
    return syrup.visible;
  }
  assert(!step(.17));
  options.still=true;assert(!step(.21));options.still=false;
  fork.item=toolById.cherry;assert(!step(.23));fork.item=toolById.tide;
  assert(step(.32));
  const {position,normal}=g.attributes;
  const anchor=V().fromBufferAttribute(position,12);
  handle.position.x+=.016;assert(step(.35));
  assert(V().fromBufferAttribute(position,12).sub(anchor).distanceTo(V(.016))<1e-6);
  for(let i=22;i<=36;i++)assert(step(i/60));
  // By now only one free bead remains. Its center should follow gravity
  // even when the bowl and view move in different directions.
  const centers=[37,38,39].map(i=>{
    camera.rotation.y+=.09;handle.position.x-=.032;
    assert(step(i/60));assert(normal.array.every(Number.isFinite));
    const center=V(),sample=V(),n=position.count/4;
    for(let j=0;j<n;j++)center.add(sample.fromBufferAttribute(position,j));
    return center.divideScalar(n).applyQuaternion(camera.quaternion);
  });
  const [a,b,c]=centers;
  assert(Math.abs(a.add(c).addScaledVector(b,-2).length()*3600-9.81)<.002);
  assert(!step(.72));
  assert(step(.32));fx.clear();assert(!syrup.visible);
});
