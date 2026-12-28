import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {grassCover,lawnDetail} from '../src/ground-grass.js';
import {streetGrassCover,streetVerges} from '../src/verges.js';
import {V} from '../src/lib.js';

function lawn(z){
  const o=new T.InstancedMesh(new T.BoxGeometry(8,.1,10),new T.MeshLambertMaterial(),1);
  o.position.z=z;
  return o;
}
function mask(o){
  let tex;
  o.material.maskNode.traverse(n=>{if(n.value?.isTexture)tex=n.value});
  return tex;
}
function draw(object){
  const material=object.material,nodes=new Set();
  for(const graph of [material.maskNode,material.positionNode]){
    graph?.traverse(n=>{if(n.updateType==='object')nodes.add(n)});
  }
  for(const n of nodes)n.update({object,material});
  const values=Array.from(nodes,n=>n.value);
  return {
    tex:mask(object),
    uv:values.filter(v=>v?.isVector2).map(v=>v.toArray()),
    limit:values.find(v=>typeof v==='number')
  };
}
function addColor(o){
  const count=o.geometry.attributes.position.count;
  o.geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(3*count),3));
}
function cut(x,z,r){
  const box=new T.Box3().setFromCenterAndSize(V(x,0,z),V(2*r,2*r,2*r));
  return {box,r,distance:(a,b,c)=>Math.hypot(a-x,b,c-z)-r};
}

test('cross-street tufts share the garden buffers and stay clear of the court entrances',()=>{
  const scene=new T.Scene();
  const patch=new T.InstancedMesh(new T.BoxGeometry(1,.1,1),new T.MeshLambertMaterial(),1);
  const detail=streetVerges(scene,patch);
  const here=V(20,1.6,39.3);
  detail(here);
  const view=new T.Box3(V(19,-1,40.2),V(21,1,42));
  const frustum={intersectsBox:box=>box.intersectsBox(view)};
  for(const o of scene.children){
    assert.equal(o.geometry.index,patch.geometry.index);
    assert.equal(o.geometry.attributes.position,patch.geometry.attributes.position);
    const b=new T.Box3().expandByObject(o);
    for(const sign of [-1,1]){
      const entry=new T.Box3().setFromCenterAndSize(V(41*sign,0,41*sign),V(14.68,2,3));
      assert(!b.intersectsBox(entry));
    }
  }
  const nearby=scene.children.find(o=>o.intersectsFrustum(frustum));
  assert(nearby);
  assert.equal(nearby.geometry.drawRange.count,patch.geometry.index.count);
  detail(V(0,90,0));
  assert(!scene.children.some(o=>o.intersectsFrustum(frustum)));
  detail(here);
  assert(nearby.intersectsFrustum(frustum));
});

test('grass transitions keep complete tufts and retain all blades at full density',()=>{
  for(const n of [71,186]){
    const g=new T.BufferGeometry().setIndex(Array(n*12).fill(0));
    let previous=0;
    for(let step=0;step<=1000;step++){
      lawnDetail(g,step/1000);
      const limit=g.userData.tuftLimit;
      assert(limit>=previous&&limit-previous<1);
      assert.equal(g.drawRange.count%12,0);
      assert(g.drawRange.count<=n*12);
      if(step===0)assert.equal(g.drawRange.count,0);
      previous=limit;
    }
    assert.equal(g.drawRange.count,g.index.count);
    assert(g.userData.tuftLimit>=(n-1)+4);
  }
});

test('only the bitten parcel uploads a new grass mask, including on undo',()=>{
  const a=lawn(-5),b=lawn(5),cover=streetGrassCover([a,b],()=>0);
  const first=mask(a),second=mask(b),version=second.version;
  assert.notEqual(first,second);
  const undo=cover.cut(cut(-2,-5,.31));
  assert(first.image.data.includes(255));
  assert.equal(second.version,version);
  undo();
  assert(!first.image.data.includes(255));
  assert.equal(second.version,version);
});

test('shared lawn shaders bind each plot’s own mask, UVs and density on every draw',()=>{
  const a=lawn(-5),b=lawn(5);
  b.material=a.material;
  for(const o of [a,b])addColor(o);
  b.scale.x=.5;
  a.geometry.userData.tuftLimit=31;
  b.geometry.userData.tuftLimit=53;
  const cover=streetGrassCover([a,b],()=>0);
  assert.notEqual(a.material,b.material);
  assert.equal(a.material.customProgramCacheKey(),b.material.customProgramCacheKey());
  assert(a.material.colorNode&&a.material.colorNode===b.material.colorNode);
  const first=draw(a),second=draw(b);
  assert.notEqual(first.tex,second.tex);
  assert.deepEqual(first.uv,[[-5,-11],[10,12]]);
  assert.deepEqual(second.uv,[[-3,-1],[6,12]]);
  assert.equal(first.limit,31);
  assert.equal(second.limit,53);
  const undo=cover.cut(cut(0,-5,.31));
  assert.deepEqual(draw(a),first);
  assert(first.tex.image.data.includes(255));
  assert.deepEqual(draw(b),second);
  assert(!second.tex.image.data.includes(255));
  undo();
  assert(!draw(a).tex.image.data.includes(255));
});

test('plain grass, colored blades and distinct sources keep separate variants',()=>{
  const plain=lawn(0),blades=lawn(0),other=lawn(0);
  blades.material=plain.material;
  other.material.color.set(0x253424);
  for(const o of [blades,other])addColor(o);
  grassCover([plain,blades,other],()=>0);
  assert(!plain.material.colorNode&&!plain.material.positionNode);
  assert(blades.material.colorNode&&blades.material.positionNode);
  assert.equal(other.material.color.getHex(),0x253424);
  assert.notEqual(other.material.maskNode,blades.material.maskNode);
  assert.equal(draw(plain).tex,draw(blades).tex);
  assert.equal(draw(other).tex,draw(blades).tex);
});

test('a tiled lawn and one continuous lawn agree across seams, giant bites, overlap and reset',()=>{
  const full=[lawn(-5),lawn(5)],tiled=[lawn(-5),lawn(5)];
  const ground=(x,z)=>.1*Math.sin(x+z);
  const old=grassCover(full,ground),next=streetGrassCover(tiled,ground);
  const original=mask(full[0]).image;
  const compare=()=>{
    for(let i=0;i<tiled.length;i++){
      const {width,height,data}=mask(tiled[i]).image;
      assert.equal(width,original.width);
      // The 1 m padding is outside each 10 m plot.
      const start=48*width,end=(height-48)*width,offset=i*10*48*width;
      assert.deepEqual(data.subarray(start,end),original.data.subarray(start+offset,end+offset));
    }
  };
  const undo=[];
  for(const bite of [cut(.21,-.1,.51),cut(.2,.11,.47),cut(-1.02,.3,2.14),cut(3.7,-4.21,8.35)]){
    undo.unshift([old.cut(bite),next.cut(bite)]);compare();
  }
  for(const [a,b] of undo){a();b();compare()}
  next.cut(cut(0,0,200));
  assert(tiled.every(o=>!o.visible));
  next.reset();
  assert(tiled.every(o=>o.visible));compare();
});
