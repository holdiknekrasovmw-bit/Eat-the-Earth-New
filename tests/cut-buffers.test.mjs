import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {cutBuffers,cutReader} from '../src/cut-buffers.js';
import {pack} from '../src/transfer.js';
import {restoredIndex} from '../src/serving.js';
import {liftedMesh,prepareLift} from '../src/lift-mesh.js';

function grid(n){
  const g=new T.PlaneGeometry(1,1,n,n),count=g.attributes.position.count;
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(3*count),3));
  return g;
}

test('a repeated surface is borrowed only while every input is still identical',()=>{
  const sender=cutBuffers(),reader=cutReader(),g=grid(36);
  function send(geometry,rig=false){
    const next=sender.batch(),raw=structuredClone(next.encode(geometry));
    next.commit();
    reader.read(rig?{dictionary:true,paving:{work:{rigs:[{},{geometry:raw}]}}}:
      {dictionary:true,source:{meshes:[{},raw]}});
    for(const [k,v] of Object.entries(pack(geometry)))assert.deepEqual(raw[k],v);
    return raw;
  }
  const first=send(g),second=send(g,true);
  assert.ok(first.keep);
  assert.equal(second.reuse,first.keep);
  assert.equal(second.position,first.position);
  const single=new Uint8Array(3).buffer;
  assert.deepEqual(reader.transfers([first.index.buffer,single,single,first.position.buffer]),[single]);
  const before=g.index.version;
  g.index.needsUpdate=true;g.index.needsUpdate=true;
  restoredIndex(g,before);
  assert.equal(send(g).reuse,first.keep);
  g.index.needsUpdate=true;
  assert.ok(send(g).keep);
  g.attributes.normal.needsUpdate=true;
  assert.ok(send(g).keep);
  g.setAttribute('color',g.attributes.color.clone());
  assert.ok(send(g).keep);
  assert.equal(send(grid(2)).keep,undefined);
  assert.ok(send(g).keep,'only the previous request can be reused');
  sender.clear();reader.clear();
  assert.ok(send(g).keep);
  assert.throws(()=>reader.read({dictionary:true,source:{meshes:[{reuse:-1}]}}));
});

test('moving geometry retains the open perimeter and its original material coordinates',()=>{
  const original=grid(150),pos=original.attributes.position;
  const low=liftedMesh(original,new T.Vector3(),.03);
  assert.ok(low.index.count<original.index.count*.23);
  const samples=new Set();
  for(let j=0;j<low.attributes.position.count;j++){
    const {position:p,uv}=low.attributes;
    samples.add(p.getX(j)+','+p.getY(j));
    assert.ok(Math.abs(uv.getX(j)-.5-p.getX(j))<1e-6);
    assert.ok(Math.abs(uv.getY(j)-.5-p.getY(j))<1e-6);
  }
  for(let i=0;i<pos.count;i++)if(Math.max(Math.abs(pos.getX(i)),Math.abs(pos.getY(i)))===.5)
    assert.ok(samples.has(pos.getX(i)+','+pos.getY(i)));
  assert.equal(original.index.count,150*150*6);
  assert.equal(liftedMesh(original,new T.Vector3(900,0,0),.0001),original);
});

test('the exact solver result, new face and shared paint survive a large lift',()=>{
  const g=grid(295),shared=grid(40),fresh=grid(41);
  shared.source=1;
  const root={children:[g,shared,fresh].map((geometry,i)=>({geometry,material:{source:i===2?-1:i}}))};
  const bit={tool:{o:new T.Vector3(),r:2.5},tag:{kind:'house'},root};
  const revert=prepareLift(bit);
  assert.ok(root.children[0].geometry.index.count<g.index.count/4);
  assert.equal(root.children[1].geometry,shared);
  assert.equal(root.children[2].geometry,fresh);
  revert();assert.equal(root.children[0].geometry,g);
  bit.tag.arbor=true;
  assert.equal(prepareLift(bit),undefined);
});
