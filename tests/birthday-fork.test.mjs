import test from 'node:test';
import assert from 'node:assert/strict';
import {V} from '../src/lib.js';
import {findPurchase} from '../src/sponge.js';
import {birthdayPlate} from '../src/birthday-plate.js';
import {birthdayFork} from '../src/birthday-fork.js';

function lowest(mesh){
  const p=V(),a=mesh.geometry.attributes.position;
  let value=Infinity;
  for(let i=0;i<a.count;i++)value=Math.min(value,p.fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld).y);
  return value;
}

function setting(t,ceramic=false){
  const canvas=globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas=class {
    getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}}}
  };
  t.after(()=>{
    if(canvas)globalThis.OffscreenCanvas=canvas;
    else delete globalThis.OffscreenCanvas;
  });
  const plate=birthdayPlate(),{root}=plate;
  const motion=birthdayFork(root,plate,{ceramic});
  t.after(()=>{motion.dispose();plate.dispose()});
  motion.wear('hal');
  const handle=root.getObjectByName('The first forkful'),fork=handle.children[0];
  return {plate,motion,handle,fork};
}

test('two taps bounce off the intact glaze at the end of the game',t=>{
  const {plate,motion,fork}=setting(t,true);
  const {root,normal,point,coat,bite}=plate;
  const initial=bite.position.clone(),glaze=coat.geometry.attributes.position.array.slice();
  const tip=V();
  const gap=time=>{
    motion.update(time);
    root.updateMatrixWorld(true);
    assert(bite.position.equals(initial));
    return Math.min(...fork.rails.map((path,k)=>fork.railPoint(tip,k,path.length-1)
      .applyMatrix4(fork.matrixWorld).sub(point).dot(normal)));
  };
  // The same lead tine touches the tangent plane twice, a little under
  // half a second apart. Allow a tenth of a millimetre for metal flex.
  for(let i=0;i<180;i++)assert(gap(.5+i/180)>=-.00001);
  for(const tap of [.68,1.095]){
    assert(gap(tap-.06)>.005);
    assert(gap(tap)<.0001);
    assert(gap(tap+.06)>.005);
  }
  assert(gap(.84)>.02);
  assert(!root.getObjectByName('Crumbs from the plate'));
  assert(!bite.getObjectByName('Red velvet').visible);
  assert.deepEqual(coat.geometry.attributes.position.array,glaze);
});

test('the birthday fork enters the original china, lifts it on four tines and can replay',t=>{
  const {plate,motion,handle,fork}=setting(t),{root,bite,coat,dish}=plate;
  const scatter=root.getObjectByName('Crumbs from the plate');
  const initial=bite.position.clone(),fixed=dish.geometry.attributes.position.array.slice();
  const glaze=coat.geometry.attributes.position.array,unmarked=glaze.slice();
  const at=s=>{
    plate.update(s);motion.update(s);root.updateMatrixWorld(true);
    handle.traverseVisible(m=>{if(m.isMesh)assert(lowest(m)>-.00015,`${m.name} under table at ${s}`)});
  };
  // Use the same triangle-on-metal check as the playable street.
  const purchase=()=>{
    const rails=fork.rails.map((path,k)=>path.map((_,i)=>
      fork.railPoint(V(),k,i).multiply(fork.scale).add(fork.position)));
    const q=handle.quaternion.clone().invert().multiply(bite.quaternion);
    const pin=handle.position.clone().sub(bite.position).applyQuaternion(bite.quaternion.clone().invert());
    return findPurchase({root:bite},pin,q,V(1,1,1),rails);
  };
  at(-1);
  assert(Math.abs(Math.min(...fork.children.filter(m=>m.visible).map(lowest)))<.00001);
  for(const s of [-.3,-.14,0,.07,.17,.42,.656])at(s);
  assert(!purchase().some(Boolean));
  assert.deepEqual(glaze,unmarked);
  at(.79);
  assert(purchase().some(Boolean)&&!purchase().every(Boolean));
  at(1.04);
  assert(bite.position.distanceTo(initial)<1e-7);
  assert(purchase().every(Boolean));
  assert(glaze.some((x,i)=>Math.abs(x-unmarked[i])>.001));
  const onFork=()=>handle.matrixWorld.clone().invert().multiply(bite.matrixWorld);
  const seat=onFork();
  assert(!scatter.visible);
  for(const s of [1.14,1.21,1.26,1.39,1.86,2.76,3.34,4.11,4.56]){
    at(s);
    assert(purchase().every(Boolean),`lost a prong at ${s}`);
    assert(onFork().elements.every((x,i)=>Math.abs(x-seat.elements[i])<1e-6));
    if(s>1.8&&s<4.2)assert(lowest(coat)>.1);
  }
  assert(scatter.visible);
  assert.deepEqual(dish.geometry.attributes.position.array,fixed);
  at(-.22);
  assert(!scatter.visible);
  assert(bite.position.equals(initial));
  assert.deepEqual(glaze,unmarked);
  at(1.04);assert(purchase().every(Boolean));
});
