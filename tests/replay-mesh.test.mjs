import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {split} from '../src/scoop.js';
import {pack,unpack} from '../src/transfer.js';
import {compactMesh,expandMesh} from '../src/replay-mesh.js';

function painted(n,twig=false){
  const g=new T.PlaneGeometry(10,10,n,n);
  const count=g.attributes.position.count;
  const tint=Float32Array.from({length:count*3},(_,i)=>i%11/11);
  tint[0]=-0;
  g.setAttribute('color',new T.BufferAttribute(tint,3));
  if(twig)g.setAttribute('twig',new T.BufferAttribute(Float32Array.from({length:count},(_,i)=>i%19),1));
  return g;
}
function cut(g,x=0,replay=true,saved=true){
  const r=.55,o=new T.Vector3(x,.15,0),n=new T.Vector3(0,0,1);
  const box=new T.Box3().setFromCenterAndSize(o,new T.Vector3().setScalar(2*r));
  const tool={o,n,box,r,seed:103,distance:(a,b,c)=>Math.hypot(a-o.x,b-o.y,c)-r};
  return split(g,tool,false,true,Infinity,saved?new T.Box3():null,replay).rest;
}
const bytes=data=>Object.values(data).reduce((size,v)=>size+v.byteLength,0);
const raw=a=>new Uint8Array(a.buffer,a.byteOffset,a.byteLength);

test('overlapping saved cuts reconstruct exact painted vertices across real transfers',()=>{
  for(const [resolution,twig] of [[128,false],[256,true]]){
    let source=painted(resolution,twig);
    for(const x of [0,.72]){
      const g=cut(source,x),expected=pack(cut(source,x,false));
      const delta=compactMesh(g);
      assert(delta?.remap);
      assert(Object.values(delta).every(ArrayBuffer.isView));
      assert(bytes(delta)<bytes(expected)*.5);
      const moved=structuredClone(delta,{transfer:Object.values(delta).map(a=>a.buffer)});
      assert.equal(delta.remap.byteLength,0);
      const result=expandMesh(moved,source);
      assert.deepEqual(Object.keys(result).sort(),Object.keys(expected).sort());
      for(const [key,a] of Object.entries(result)){
        assert.equal(a.constructor,expected[key].constructor);
        assert.deepEqual(raw(a),raw(expected[key]));
        assert.notEqual(a.buffer,pack(source)[key].buffer);
      }
      source=unpack(result);
    }
  }
});

test('live, unchanged, tiny or subsequently edited geometry uses the ordinary mesh path',()=>{
  const source=painted(64);
  assert.equal(compactMesh(cut(source,0,false,false)),null);
  assert.equal(compactMesh(cut(source,0,false)),null);
  assert.equal(compactMesh(cut(source,20)),null);
  assert.equal(compactMesh(cut(painted(1))),null);
  const edited=cut(source);
  edited.attributes.uv.array[0]+=.25;
  assert.equal(compactMesh(edited),null);
  const delta=compactMesh(cut(source));
  assert(delta?.remap);
  assert.throws(()=>expandMesh(delta,painted(63)),/Mismatched/);
  assert.throws(()=>expandMesh({...delta,color:new Float32Array()},source),/Invalid/);
});
