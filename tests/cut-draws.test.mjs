import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {CutDraws} from '../src/cut-draws.js';
import {pack} from '../src/transfer.js';
import {terrainDraw,TerrainPass} from '../src/terrain-view.js';

function road(scene){
  const root=new T.Group(),m=new T.MeshStandardMaterial({vertexColors:true});
  root.name='Excavations';scene.add(root);
  for(let i=0;i<76;i++){
    const patch=new T.Group();root.add(patch);
    const g=new T.PlaneGeometry(.2,.25).translate((i-38)*.21,0,-4);
    g.setAttribute('color',new T.BufferAttribute(new Float32Array(12).fill(i/80),3));
    const o=new T.Mesh(g,m);
    o.sheet={};o.castShadow=o.receiveShadow=true;o.layers.enable(1);patch.add(o);
  }
  scene.updateMatrixWorld(true);
  return root;
}
function draws(pipeline,scene,camera){
  camera.updateMatrixWorld(true);
  pipeline.renderer={sortObjects:true};
  const items=[],list={begin(){},finish(){},push(o,g,m,order,z,group){items.push({o,g,m,order,group})}};
  pipeline.begin(camera,{});
  pipeline.beginRenderList(list);
  pipeline.project(scene,camera,0,list,null);
  pipeline.finishRenderList(list);
  return items;
}
function triangles(items){
  const output=[];
  for(const {o,g,m,order,group} of items){
    const {start,count}=group||{start:0,count:g.index.count};
    for(let i=start;i<start+count;i+=3){
      const face=[o.castShadow,o.receiveShadow,o.layers.mask,order,o.renderOrder,m.id];
      for(let j=i;j<i+3;j++){
        const index=g.index.array[j];
        for(const k of ['position','normal','color','uv']){
          const a=g.attributes[k],p=index*a.itemSize;
          face.push(...a.array.subarray(p,p+a.itemSize));
        }
      }
      output.push(face.join(','));
    }
  }
  return output.sort();
}
test('packing preserves every visible triangle on a turn, in sunlight, during pressure, after a trim and undo',()=>{
  const scene=new T.Scene(),root=road(scene);
  const cuts=new CutDraws(),standard=new T.StandardDrawingPipeline();
  const eye=new T.PerspectiveCamera(70,1.8,.03,28);
  const sun=new T.OrthographicCamera(-9,9,3,-3,.01,30);
  sun.layers.set(1);
  const check=camera=>{
    const before=draws(standard,scene,camera),after=draws(cuts,scene,camera);
    assert.deepEqual(triangles(after),triangles(before));
    return [before.length,after.length];
  };
  cuts.prepare(root);
  const saved=draws(cuts,scene,eye);
  assert.deepEqual(check(sun),[76,14]);
  assert.deepEqual(triangles(saved),triangles(draws(standard,scene,eye)));
  eye.lookAt(6,0,-4);check(eye);
  eye.projectionMatrix.elements[8]=-.28;check(eye);
  const color=root.children[11].children[0].geometry.attributes.color;
  color.setXYZ(1,1,0,0);color.needsUpdate=true;
  check(sun);
  root.children[18].visible=false;
  root.children[22].children[0].layers.disable(1);
  const o=root.children[27].children[0],original=o.geometry,ix=original.index;
  const rest=ix.array.slice(),child=new T.Group();
  o.add(child);ix.array.fill(0);ix.needsUpdate=true;
  check(sun);
  o.remove(child);ix.array.set(rest);ix.needsUpdate=true;
  check(sun);
  original.dispose();
  o.geometry=original.clone().translate(34,0,0);check(sun);
  o.geometry.dispose();o.geometry=original;check(sun);
  root.traverse(o=>o.geometry?.dispose());
  assert.equal(cuts.used,0);
});
test('the draw pass restores the prior drawing pipeline even if rendering fails',()=>{
  const scene=new T.Scene();road(scene);
  const renderer=new T.WebGPURenderer({canvas:{width:600,height:360}});
  const prior=renderer.drawingPipeline,pass=new TerrainPass(scene,new T.PerspectiveCamera());
  renderer.render=()=>{
    assert(renderer.drawingPipeline instanceof CutDraws);
    throw Error('interrupted');
  };
  assert.throws(()=>pass.updateBefore({renderer}),/interrupted/);
  assert.equal(renderer.drawingPipeline,prior);
});

test('packing resumes at the next patch, rechecks partial batches and survives an intervening trim',()=>{
  const scene=new T.Scene(),root=road(scene),cuts=new CutDraws();
  const first=root.children[0],children=first.children;
  let reads=0;
  Object.defineProperty(first,'children',{get(){reads++;return children}});
  // 32 larger patches reach the upload budget in one batch. A second
  // material leaves an incomplete queue in the middle of those patches.
  const other=new T.MeshStandardMaterial({vertexColors:true});
  for(let i=0;i<root.children.length;i++){
    const o=root.children[i].children[0];
    if(i%3===1){o.material=other;continue}
    const g=new T.PlaneGeometry(.2,.25,24,24);
    g.setAttribute('color',new T.BufferAttribute(new Float32Array(g.attributes.position.count*3),3));
    o.geometry=g;
  }
  assert.equal(cuts.prepare(root),true);
  const initial=reads,old=root.children[1].children[0];
  old.geometry.dispose();
  old.geometry=old.geometry.clone();
  while(cuts.prepare(root)){}
  assert.equal(reads,initial);
  assert(!cuts.parts.has(old.geometry));
  // Let more one-off pieces age past the last four editable patches.
  for(let i=0;i<8;i++){
    const p=new T.Group(),o=new T.Mesh(old.geometry.clone(),other);
    o.sheet={};o.layers.enable(1);o.castShadow=o.receiveShadow=true;
    root.add(p);p.add(o);
    while(cuts.prepare(root)){}
  }
  // One of the original four editable patches uses the other material.
  for(let i=0;i<4;i++){
    root.add(new T.Group());
    while(cuts.prepare(root)){}
  }
  assert(cuts.parts.has(old.geometry));
  assert.equal(reads,initial);
  // Retiring an early patch moves the boundary. Revisit the older slots
  // safely, then restore this patch at the end, as Undo does.
  root.remove(first);children[0].geometry.dispose();
  while(cuts.prepare(root)){}
  root.add(first);
  while(cuts.prepare(root)){}
  assert(!cuts.parts.has(children[0].geometry));
  root.traverse(o=>o.geometry?.dispose());
  assert.equal(cuts.used,0);
});

test('large saved linings share vertices but edits and worker payloads stay local',()=>{
  const scene=new T.Scene(),root=road(scene),cuts=new CutDraws();
  const pieces=root.children.slice(0,9).map((p,i)=>{
    const mesh=p.children[0],g=new T.PlaneGeometry(.2,.25,75,75).translate(i,0,-4);
    g.setAttribute('color',new T.BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(i),3));
    mesh.geometry=g;mesh.sheet=null;mesh.tile={};
    return mesh;
  });
  const before=structuredClone(pack(pieces[2].geometry));
  while(cuts.prepare(root)){}
  const a=pieces[1].geometry,b=pieces[2].geometry,c=pieces[3].geometry;
  const part=cuts.parts.get(b),batch=part.batch.mesh.geometry;
  assert.equal(part.batch,cuts.parts.get(a).batch);
  assert.equal(part.batch,cuts.parts.get(c).batch);
  for(const k of Object.keys(b.attributes)){
    const v=b.attributes[k].array;
    assert.equal(v.buffer,batch.attributes[k].array.buffer);
    assert(v.byteOffset>0);
  }
  const wire=pack(b);
  for(const v of Object.values(wire))assert.equal(v.byteLength,v.buffer.byteLength);
  assert.deepEqual(wire,before);
  const ix=b.index.array;
  for(let i=0;i<ix.length;i++)assert.equal(batch.index.array[part.start+i],ix[i]+part.base);
  a.attributes.color.array.fill(.75);a.attributes.color.needsUpdate=true;
  c.dispose();
  assert.deepEqual(pack(b),before);
  assert(!cuts.parts.has(c));
  assert(cuts.parts.has(b));
  root.traverse(o=>o.geometry?.dispose());
  assert.equal(cuts.used,0);
});

test('uploads are bounded, respect hidden cuts and target only the player camera',()=>{
  const scene=new T.Scene(),root=road(scene),cuts=new CutDraws();
  const eye=new T.PerspectiveCamera(40,1,.03,30);
  eye.lookAt(0,0,6);
  const shadow=eye.clone();
  assert.equal(draws(cuts,scene,eye).length,0);
  root.children[0].visible=false;
  root.children[1].position.z=-80;
  scene.updateMatrixWorld(true);
  const pass=new TerrainPass(scene,eye);
  pass.openStreet();
  cuts.arrival=pass.arrival;
  cuts.arrival.count=2;cuts.arrival.bytes=8192;
  const seen=draws(cuts,scene,eye);
  assert.deepEqual(seen.map(d=>d.o.id),root.children.slice(2,4).map(p=>p.children[0].id));
  cuts.arrival.count=2;
  assert.equal(draws(cuts,scene,shadow).length,0);
  cuts.arrival.bytes=1;
  assert.equal(draws(cuts,scene,eye).length,0);
  cuts.arrival.bytes=8192;
  assert.deepEqual(draws(cuts,scene,eye).map(d=>d.o.id),root.children.slice(4,6).map(p=>p.children[0].id));
  cuts.arrival=null;
  assert.equal(draws(cuts,scene,eye).length,0);
});

test('lookahead prepares custom lawn bounds and untagged street props with no visible triangles',()=>{
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(45,1,.03,160);
  const pass=new TerrainPass(scene,eye),cuts=new CutDraws();
  const g=new T.PlaneGeometry(.2,.25);
  g.computeBoundingBox();
  const lawn=new T.InstancedMesh(g,new T.MeshStandardMaterial(),8);
  for(let i=0;i<8;i++)lawn.setMatrixAt(i,new T.Matrix4().makeTranslation(i/8,0,8));
  lawn.computeBoundingBox();
  lawn.intersectsFrustum=f=>f.intersectsBox(lawn.boundingBox);
  assert.equal(lawn.boundingSphere,null);
  function wall(z){
    const o=new T.Mesh(g,new T.MeshStandardMaterial());
    o.matrixWorld.makeTranslation(0,0,z);
    o.matrixWorldAutoUpdate=false;
    return o;
  }
  const far=wall(86),close=wall(5),hidden=wall(12),front=wall(-5);
  hidden.visible=false;
  scene.add(far,hidden,lawn,front,close);
  scene.updateMatrixWorld(true);
  pass.openStreet();
  const idle=cuts.arrival=pass.arrival;
  idle.count=2;idle.bytes=4096;
  const first=draws(cuts,scene,eye);
  const extra=first.filter(d=>d.group?.prepareOnly);
  assert.deepEqual(extra.map(d=>d.o.id),[lawn.id,close.id]);
  assert(extra.every(d=>d.group.count===0));
  const sent=[];
  const submit=terrainDraw((o,s,c,g,m,group)=>sent.push([o.id,group.count]));
  for(const d of extra)submit(d.o,scene,eye,d.g,d.m,d.group);
  assert.deepEqual(sent,[[lawn.id,0],[close.id,0]]);
  assert.equal(g.drawRange.count,Infinity);
  // The far wall shares already resident geometry but needs its own
  // material and object bindings, even on a tight upload budget.
  idle.count=1;idle.bytes=1;
  assert.deepEqual(draws(cuts,scene,eye).map(d=>d.o.id),[front.id,far.id]);
  eye.lookAt(0,0,12);
  const visible=draws(cuts,scene,eye);
  assert(visible.every(d=>!d.group));
  assert.deepEqual(visible.map(d=>d.o.id),draws(new T.StandardDrawingPipeline(),scene,eye).map(d=>d.o.id));
});

test('a visible part of a packed cut takes precedence over queued zero-range draws',()=>{
  const scene=new T.Scene(),root=road(scene),eye=new T.PerspectiveCamera(40,1,.03,30);
  const pass=new TerrainPass(scene,eye),cuts=new CutDraws();
  cuts.prepare(root);
  pass.openStreet();
  cuts.arrival=pass.arrival;
  cuts.arrival.count=24;cuts.arrival.bytes=4*1024*1024;
  const items=draws(cuts,scene,eye);
  const active=new Set(items.filter(d=>d.group?.count).map(d=>d.o));
  for(const d of items)if(d.group?.prepareOnly)assert(!active.has(d.o));
  assert.deepEqual(triangles(items),triangles(draws(new T.StandardDrawingPipeline(),scene,eye)));
});

test('after a quick Continue the view edge is prepared before nearer objects behind the camera',()=>{
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(70,1,.03,160);
  const pass=new TerrainPass(scene,eye),cuts=new CutDraws();
  const g=new T.PlaneGeometry(.2,.25),m=new T.MeshStandardMaterial();
  const rear=new T.Mesh(g,m),rim=new T.Mesh(g,m);
  rear.sheet=rim.sheet={};
  rear.position.set(0,0,5);
  rim.position.set(9,0,-10);
  scene.add(rear,rim);
  scene.updateMatrixWorld(true);
  pass.openStreet();
  const idle=cuts.arrival=pass.stream;
  idle.turning=true;idle.bytes=4096;idle.count=1;
  assert.equal(draws(new T.StandardDrawingPipeline(),scene,eye).length,0);
  const first=draws(cuts,scene,eye);
  assert.equal(first.length,1);
  assert.equal(first[0].o.id,rim.id);
  assert.equal(first[0].group.count,0);
  eye.lookAt(9,0,-10);
  assert.equal(draws(cuts,scene,eye)[0].group,null);
});

test('the first view leaves upload slots for unseen, replaced and shadow-only geometry',()=>{
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(65,1,.03,160),shadow=eye.clone();
  const renderer=new T.WebGPURenderer({canvas:{width:640,height:480}});
  const pass=new TerrainPass(scene,eye),cuts=new CutDraws();
  const [warm,changed,painted,other,empty,unseen]=Array.from({length:6},()=>{
    const mesh=new T.Mesh(new T.PlaneGeometry(.2,.2),new T.MeshStandardMaterial());
    mesh.sheet={};mesh.position.z=5;
    scene.add(mesh);
    return mesh;
  });
  scene.updateMatrixWorld(true);
  renderer.renderObject=()=>{};
  renderer.render=()=>{
    const draw=renderer.getRenderObjectFunction();
    for(const obj of [warm,changed,painted,other,empty]){
      draw(obj,scene,obj===other?shadow:eye,obj.geometry,obj.material,obj===empty?{count:0}:null);
    }
  };
  pass.updateBefore({renderer});
  changed.geometry=changed.geometry.clone();
  painted.material=painted.material.clone();
  pass.openStreet();
  const idle=cuts.arrival=pass.stream;
  idle.bytes=8192;idle.count=5;
  const entries=draws(cuts,scene,eye);
  assert.deepEqual(entries.map(d=>d.o.id),[changed,painted,other,empty,unseen].map(o=>o.id));
  assert(entries.every(d=>d.group?.prepareOnly&&d.group.count===0));
  eye.lookAt(0,0,5);
  assert.deepEqual(draws(cuts,scene,eye).map(d=>d.o.id),
    draws(new T.StandardDrawingPipeline(),scene,eye).map(d=>d.o.id));
});
