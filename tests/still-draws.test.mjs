import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {Gaps,SharedBuffers,sharedLayout,windowVertices} from '../src/shared-buffers.js';
import {StillDraws} from '../src/still-draws.js';
import {close,decode,depthSpan,encode,levels} from '../src/contact-depth.js';

const sizes=[3,3,3,2],keys=['position','normal','color','uv'];

// Enough of a GPU to keep what is written to it.
function gpu(){
  const own=new Map(),writes=[];
  const device={
    createBuffer:({label,size})=>({label,bytes:new Uint8Array(size)}),
    queue:{writeBuffer(buffer,offset,array,start=0,count=array.length-start){
      const unit=array.BYTES_PER_ELEMENT,bytes=new Uint8Array(array.buffer,array.byteOffset+start*unit,count*unit);
      assert.equal(offset%4,0);assert.equal(bytes.length%4,0);
      buffer.bytes.set(bytes,offset);
      writes.push({label:buffer.label,offset,size:bytes.length});
    }}
  };
  return {device,writes,draw(){},has:a=>own.has(a),get(a){
    if(!own.has(a))own.set(a,{});
    return own.get(a);
  }};
}
function dressed(g,shade=.5){
  const n=g.attributes.position.count;
  g.clearGroups();
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(n*3).map((_,i)=>shade+i/997),3));
  return g;
}
function still(mesh){
  mesh.updateMatrix();mesh.updateMatrixWorld(true);
  mesh.matrixAutoUpdate=mesh.matrixWorldAutoUpdate=false;
  return mesh;
}
function world(){
  const scene=new T.Scene(),cake=new T.MeshStandardMaterial({vertexColors:true});
  const stone=new T.MeshStandardMaterial({vertexColors:true});
  const root=new T.Group();root.name='Excavations';scene.add(root);
  for(let i=0;i<40;i++){
    const patch=new T.Group();root.add(patch);
    const o=new T.Mesh(dressed(new T.PlaneGeometry(.2,.25).translate((i-20)*.31,0,-4),i/80),cake);
    o.sheet={};patch.add(o);
  }
  // An odd number of triangles, a turned box, a mirror image and one that moves.
  const odd=dressed(new T.CircleGeometry(.4,7));
  const lone=still(new T.Mesh(odd,stone));
  const box=new T.Mesh(dressed(new T.BoxGeometry(.7,.5,.3)),stone);
  box.position.set(.417,.231,-5.13);box.rotation.set(.3,.7,.1);still(box);
  const mirror=new T.Mesh(dressed(new T.BoxGeometry(.6,.4,.5)),stone);
  mirror.position.set(-1.137,.371,-5.31);mirror.scale.set(-1.3,.8,1.1);still(mirror);
  const loose=new T.Mesh(dressed(new T.BoxGeometry(.2,.2,.2)),stone);
  loose.position.set(.913,-.417,-3.7);
  lone.position.set(1.271,.553,-4.4);lone.updateMatrix();lone.updateMatrixWorld(true);
  scene.add(lone,box,mirror,loose);
  scene.updateMatrixWorld(true);
  const camera=new T.PerspectiveCamera(60,1.6,.1,100);
  camera.updateMatrixWorld(true);
  return {scene,root,cake,stone,lone,box,mirror,loose,camera};
}
test('old cuts can be uploaded progressively into the final shared buffers before the first turn',()=>{
  const {root,camera}=world(),backend=gpu(),pass=new StillDraws(backend);
  for(let i=root.children.length;i<600;i++){
    const patch=new T.Group();
    root.add(patch);
  }
  let turns=0;
  while(pass.primeCuts(root,24,camera)){turns++;assert.ok(turns<100)}
  assert.ok(turns>1);
  const writes=backend.writes.length;
  assert.equal(pass.buffers.parts.size,40);
  for(const p of root.children)for(const o of p.children)pass.place(o,o.geometry,o.material,0);
  assert.equal(writes,backend.writes.length);
  for(const p of root.children)for(const o of p.children)o.geometry.dispose();
  assert.equal(pass.buffers.parts.size,0);
});
function draws(pipeline,scene,camera){
  scene.updateMatrixWorld();
  pipeline.renderer={sortObjects:true};
  const items=[],list={begin(){},finish(){},push(o,g,m,order,z,group){items.push({o,g,m,order,group})}};
  pipeline.nextFrame();
  pipeline.begin(camera,{});
  pipeline.beginRenderList(list);
  pipeline.project(scene,camera,0,list,null);
  pipeline.finishRenderList(list);
  return items;
}
// Every face as the shader sees it: where it stands, turned, and wound.
function separate(o){
  const g=o.geometry,faces=[],e=o.matrixWorld,turn=new T.Matrix3().getNormalMatrix(e),v=new T.Vector3();
  const flip=e.determinant()<0;
  for(let i=0;i<g.index.count;i+=3){
    const face=[o.material.id];
    for(const k of flip?[0,2,1]:[0,1,2]){
      const n=g.index.array[i+k];
      face.push(...v.fromBufferAttribute(g.attributes.position,n).applyMatrix4(e).toArray());
      face.push(...v.fromBufferAttribute(g.attributes.normal,n).applyMatrix3(turn).toArray());
      face.push(...v.fromBufferAttribute(g.attributes.color,n).toArray());
      face.push(g.attributes.uv.getX(n),g.attributes.uv.getY(n));
    }
    faces.push(face);
  }
  return faces;
}
function shared(lot,id){
  const faces=[];
  for(const {page,base,first,end} of lot.runs){
    const index=new Uint16Array(page.index.bytes.buffer),data=page.buffers.map(b=>new Float32Array(b.bytes.buffer));
    for(let i=first;i<end;i+=3){
      if(index[i]===index[i+1]&&index[i]===index[i+2])continue;
      const face=[id];
      for(let j=i;j<i+3;j++)data.forEach((a,k)=>{
        const at=(base+index[j])*sizes[k];
        face.push(...a.subarray(at,at+sizes[k]));
      });
      faces.push(face);
    }
  }
  return faces;
}
const drawn=items=>items.flatMap(({o,group})=>group?.runs?shared(group,o.material.id):separate(o));
function match(found,wanted){
  assert.equal(found.length,wanted.length);
  const left=[...found];
  for(const face of wanted){
    const i=left.findIndex(f=>f.every((x,k)=>Math.abs(x-face[k])<1e-4));
    assert.notEqual(i,-1,'missing face '+face);
    left.splice(i,1);
  }
}
const inView=(scene,camera)=>{
  const m=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const view=new T.Frustum().setFromProjectionMatrix(m,camera.coordinateSystem,camera.reversedDepth);
  const list=[];
  scene.traverseVisible(o=>{if(o.isMesh&&view.intersectsObject(o))list.push(o)});
  return list;
};

test('Gaps never hand out the same space twice and always join up again',()=>{
  const gaps=new Gaps(5000),held=[];
  let seed=7;
  const random=()=>(seed=seed*48271%2147483647)/2147483647;
  for(let i=0;i<4000;i++){
    if(held.length&&random()<.5){
      const [{at,size}]=held.splice(Math.floor(random()*held.length),1);
      gaps.give(at,size);
    }else{
      const size=1+Math.floor(random()*160),at=gaps.take(size);
      if(at<0)continue;
      assert.ok(at+size<=5000);
      for(const h of held)assert.ok(at+size<=h.at||h.at+h.size<=at);
      held.push({at,size});
    }
  }
  for(const {at,size} of held)gaps.give(at,size);
  assert.deepEqual(gaps.list,[{at:0,size:5000}]);
});

test('One draw per material holds exactly the triangles of the separate meshes',()=>{
  const {scene,camera,loose}=world(),pipeline=new StillDraws(gpu());
  const items=draws(pipeline,scene,camera),lots=items.filter(i=>i.group?.runs);
  assert.equal(lots.length,2);
  assert.deepEqual(items.filter(i=>!i.group?.runs).map(i=>i.o),[loose]);
  const visible=inView(scene,camera);
  assert.ok(visible.length<44);
  match(drawn(items),visible.flatMap(separate));
  // The road's cuts lie next to each other, so they become one command.
  assert.equal(lots.find(i=>i.o.material===visible[0].material).group.runs.length,1);
});

test('replacing a transformed filling retires its empty draw on the next frame',()=>{
  const {scene,camera,cake,mirror}=world(),pipeline=new StillDraws(gpu());
  cake.filling=true;mirror.material=cake;
  let released=0;
  for(let i=0;i<50;i++){
    draws(pipeline,scene,camera);
    const {mesh,list}=mirror.still.shelf;
    mesh.addEventListener('dispose',()=>released++);
    mirror.geometry.dispose();
    assert.equal(released,i);
    pipeline.nextFrame();
    assert.equal(released,i+1);
    assert.equal(list.length,0);
    mirror.geometry=mirror.geometry.clone();
  }
});

test('batching never changes the coordinates sampled by exposed cake',()=>{
  const {scene,camera,root,cake,loose,mirror}=world(),pipeline=new StillDraws(gpu());
  cake.filling=true;
  const twin=loose.clone();
  twin.geometry=loose.geometry.clone();
  scene.add(twin);
  for(const o of [loose,mirror,twin])o.material=cake;
  for(let i=0;i<30;i++)draws(pipeline,scene,camera);
  const ground=root.children[20].children[0];
  assert.ok(ground.still?.page&&!ground.still.shelf.local);
  assert.equal(loose.still.shelf,twin.still.shelf);
  assert.notEqual(loose.still.shelf,mirror.still.shelf);
  for(const o of [loose,mirror,twin]){
    const {page,base,at,shelf,mirrored}=o.still;
    assert.ok(shelf.mesh.matrixWorld.equals(o.matrixWorld));
    assert.equal(mirrored,false);
    for(const [i,k] of keys.entries()){
      const source=o.geometry.attributes[k].array;
      const data=new Float32Array(page.buffers[i].bytes.buffer,(base+at)*sizes[i]*4,source.length);
      assert.deepEqual(data,source,k);
    }
  }
});

test('A mirror image keeps its outside on the outside',()=>{
  const {scene,camera,mirror}=world(),pipeline=new StillDraws(gpu());
  draws(pipeline,scene,camera);
  const {page,base,first,count}=mirror.still;
  const index=new Uint16Array(page.index.bytes.buffer),[p,n]=page.buffers.map(b=>new Float32Array(b.bytes.buffer));
  const at=(a,i)=>new T.Vector3().fromArray(a,(base+index[i])*3);
  for(let i=first;i<first+count;i+=3){
    const a=at(p,i),face=at(p,i+1).sub(a).cross(at(p,i+2).sub(a));
    assert.ok(face.dot(at(n,i))>0);
  }
});

test('Only the bytes that changed are sent again',()=>{
  const {scene,root,camera}=world(),backend=gpu(),pipeline=new StillDraws(backend);
  draws(pipeline,scene,camera);
  backend.writes.length=0;
  draws(pipeline,scene,camera);
  assert.equal(backend.writes.length,0);
  const o=root.children[20].children[0],{color}=o.geometry.attributes;
  color.array.fill(.123);color.needsUpdate=true;
  const items=draws(pipeline,scene,camera);
  assert.deepEqual(backend.writes.map(w=>[w.label,w.size]),[['Still color',color.array.byteLength]]);
  match(drawn(items),inView(scene,camera).flatMap(separate));
  // Other triangles in a geometry of its own, as after a deeper bite.
  o.geometry.dispose();
  o.geometry=dressed(new T.PlaneGeometry(.2,.25,3,3).translate(0,0,-4),.7);
  match(drawn(draws(pipeline,scene,camera)),inView(scene,camera).flatMap(separate));
});

test('Freed space rests until the next frame, then serves again',()=>{
  const {root,cake}=world(),buffers=new SharedBuffers(gpu()),shelf={vertices:0,windows:null};
  const [a,b,c]=root.children.map(p=>p.children[0]);
  const first=buffers.add(a,false,false,shelf),{at}=first;
  a.geometry.dispose();
  assert.equal(a.still,undefined);
  assert.notEqual(buffers.add(b,false,false,shelf).at,at);
  buffers.tidy();
  assert.equal(buffers.add(c,false,false,shelf).at,at);
  assert.equal(shelf.vertices,8);
  assert.ok(cake);
});

test('A material that grows large gets windows of its own, none past the last index',()=>{
  const buffers=new SharedBuffers(gpu()),shelf={vertices:0,windows:null},m=new T.MeshStandardMaterial();
  const parts=[];
  for(let i=0;i<30;i++)parts.push(buffers.add(new T.Mesh(dressed(new T.PlaneGeometry(1,1,63,63)),m),false,false,shelf));
  assert.ok(shelf.windows.length>1);
  for(const p of parts){
    assert.ok(shelf.windows.includes(p.window));
    assert.ok(p.at+p.vertices<windowVertices);
  }
  const taken=parts.map(p=>[p.page.id*2**30+p.base+p.at,p.vertices]).sort((x,y)=>x[0]-y[0]);
  for(let i=1;i<taken.length;i++)assert.ok(taken[i-1][0]+taken[i-1][1]<=taken[i][0]);
});

test('A piece joins once it rests and leaves the moment it moves',()=>{
  const {scene,camera,loose}=world(),pipeline=new StillDraws(gpu());
  const alone=()=>draws(pipeline,scene,camera).some(i=>i.o===loose);
  let frames=0;
  while(alone()&&frames<60)frames++;
  assert.ok(frames>=20&&frames<30);
  match(drawn(draws(pipeline,scene,camera)),inView(scene,camera).flatMap(separate));
  loose.position.x+=.04;
  assert.equal(alone(),true);
  match(drawn(draws(pipeline,scene,camera)),inView(scene,camera).flatMap(separate));
});

test('Anything out of the ordinary keeps a draw of its own',()=>{
  const plane=()=>dressed(new T.PlaneGeometry(1,1));
  assert.equal(sharedLayout(plane()),true);
  const wide=plane();wide.setIndex(new T.BufferAttribute(new Uint32Array(wide.index.array),1));
  const extra=plane();extra.setAttribute('ao',new T.BufferAttribute(new Float32Array(4),1));
  const busy=plane();busy.attributes.position.setUsage(T.DynamicDrawUsage);
  const bare=new T.PlaneGeometry(1,1);
  for(const g of [wide,extra,busy,bare])assert.equal(sharedLayout(g),false);
});

test('Two bytes of depth reach every point that can shade another',()=>{
  for(const size of [1,12,139]){
    const reach=1+.22*(size-1),near=Math.max(.036,.0044*size);
    const o={near,focal:668,radius:.617*reach,thickness:.753*reach,steps:6},span=depthSpan(o);
    // The farthest point whose search still leaves the exact pixels.
    const last=o.radius*(8/6)**2*o.focal/close+o.thickness;
    assert.ok(encode(near/last,span)<levels);
    let worst=0;
    for(let z=near;z<last;z*=1.0007)worst=Math.max(worst,Math.abs(decode(encode(near/z,span),span)/(near/z)-1));
    assert.ok(worst<=span*Math.LN2/levels/2*1.001);
    assert.ok(worst<2e-4);
  }
});
