import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {terrainDraw,TerrainPass} from '../src/terrain-view.js';
import {terrainOrder} from '../src/terrain-order.js';
import {maskedSurface,prepareSurface} from '../src/ray-sections.js';

function field(){
  const g=new T.PlaneGeometry(340,440,128,160);
  g.rotateX(-Math.PI/2);
  const m=new T.Mesh(g,new T.MeshStandardMaterial());
  m.earthLayer='terrain';
  prepareSurface(g);
  return m;
}

function submit(mesh,camera){
  const groups=[];
  const draw=terrainDraw((o,s,c,g,m,group)=>groups.push(group));
  draw(mesh,mesh.parent,camera,mesh.geometry,mesh.material,null);
  return groups;
}

// Test against the homogeneous clip volume, independently of Three's
// Frustum and the game's bounding boxes. Intersecting triangles must
// retain their exact indices and order, including at a frustum edge.
function check(mesh,camera){
  const g=mesh.geometry,index=g.index.array,range={...g.drawRange};
  const groups=submit(mesh,camera),visible=new Uint8Array(index.length/3);
  let last=0,count=0;
  for(const group of groups){
    assert(group);
    assert(group.start>=last&&group.start%3===0&&group.count%3===0);
    last=group.start+group.count;count+=group.count;
    assert(last<=index.length);
    visible.fill(1,group.start/3,last/3);
  }
  assert.deepEqual(g.drawRange,range);
  const clip=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
  const p=g.attributes.position,v=new T.Vector4(),side=new Uint8Array(p.count);
  for(let i=0;i<p.count;i++){
    v.set(p.getX(i),p.getY(i),p.getZ(i),1).applyMatrix4(clip);
    const {x,y,z,w}=v;
    const near=camera.coordinateSystem===T.WebGLCoordinateSystem&&!camera.reversedDepth?-w:0;
    side[i]=(x<-w)|((x>w)<<1)|((y<-w)<<2)|((y>w)<<3)|((z<near)<<4)|((z>w)<<5);
  }
  for(let i=0;i<index.length;i+=3){
    if(visible[i/3]||index[i]===index[i+1])continue;
    assert(side[index[i]]&side[index[i+1]]&side[index[i+2]],'removed a potentially visible triangle');
  }
  return count;
}

test('spatial ordering preserves all original facets and cuts offscreen submissions for a strip of valley',()=>{
  const mesh=field(),camera=new T.OrthographicCamera(-14,14,230,-230,.1,500);
  camera.position.set(119,255,0);camera.up.set(0,0,-1);camera.lookAt(119,0,0);camera.updateMatrixWorld();
  const previous=check(mesh,camera),source=mesh.geometry.index.array;
  const order=terrainOrder();
  for(let j=0;j<160;j++)for(let i=0;i<128;i++)order.mark(i,j,(j*128+i)*6);
  const arranged=order.arrange(source);
  function faces(index){
    const ids=new Float64Array(index.length/3);
    for(let i=0;i<index.length;i+=3)ids[i/3]=index[i]*2**32+index[i+1]*65536+index[i+2];
    return ids.sort();
  }
  assert.deepEqual(faces(arranged),faces(source));
  mesh.geometry=mesh.geometry.clone();
  mesh.geometry.index.array=arranged;
  prepareSurface(mesh.geometry);
  assert(check(mesh,camera)<=previous/2);
});

test('empty planting runs, changing grid spacing and the riverbed keep their complete indices',()=>{
  const order=terrainOrder(),index=[];
  for(let j=0;j<47;j++)for(let i=0;i<(j<23?50:25);i++){
    order.mark(i,j,index.length);
    if((i+j)%4===2||i>=16&&i<32)continue;
    index.push(index.length,index.length+1,index.length+2);
  }
  const end=index.length;
  index.push(71,37,282);
  const out=order.arrange(Uint32Array.from(index),end);
  assert(out instanceof Uint32Array);
  assert.deepEqual([...out.subarray(end)],index.slice(end));
  assert.deepEqual(out.slice(0,end).sort(),Uint32Array.from(index.slice(0,end)));
});

test('terrain draws keep edge triangles in both lenses, with and without camera jitter',()=>{
  const mesh=field();
  for(const reversed of [false,true])for(const aspect of [.56,1.78]){
    const camera=new T.PerspectiveCamera(54,aspect,.036,180);
    camera.coordinateSystem=reversed?T.WebGPUCoordinateSystem:T.WebGLCoordinateSystem;
    camera._reversedDepth=reversed;camera.updateProjectionMatrix();
    camera.position.set(.25,6,2.4);camera.lookAt(0,0,-24);camera.updateMatrixWorld();
    for(const jitter of [0,-.00056,.00056]){
      camera.projectionMatrix.elements[9]=jitter;
      const n=check(mesh,camera);
      assert(n>0&&n<mesh.geometry.index.count*.8);
    }
  }
  const sun=new T.OrthographicCamera(-36,36,35,-35,1,206);
  sun.position.set(-64,66,53);sun.lookAt(0,3,0);sun.updateMatrixWorld();
  const n=check(mesh,sun);
  assert(n>0&&n<mesh.geometry.index.count*.8);
});

test('long rows beyond the far corner come back at the first lens shift that exposes them',()=>{
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([21,-1,-1,21,1,-1,21,0,-80],3));
  g.setIndex(new T.BufferAttribute(Uint16Array.from({length:4096*3},(_,i)=>i%3),1));
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial());
  mesh.earthLayer='terrain';
  prepareSurface(g);
  const camera=new T.PerspectiveCamera(2*Math.atan(.5)*180/Math.PI,2,.04,20);
  camera.coordinateSystem=T.WebGPUCoordinateSystem;
  camera._reversedDepth=true;camera.updateProjectionMatrix();
  // The widest point of this frustum reaches x=20. The near end of
  // each row passes the far plane test, the other passes the side test.
  assert.deepEqual(submit(mesh,camera),[{start:0,count:3}]);
  camera.projectionMatrix.elements[8]=.1;
  assert.deepEqual(submit(mesh,camera),[{start:0,count:g.index.count}]);
});

test('disjoint runs use the same mesh for subsequent lenses and fully clipped draws',()=>{
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([
    -1,-1,-6,1,-1,-6,0,1,-6,
    -1,-1, 6,1,-1, 6,0,1, 6
  ],3));
  const a=4096*3,b=16384*3,idx=new Uint16Array(20480*3);
  for(let i=0;i<idx.length;i++)idx[i]=i%3+(i>=a&&i<b?3:0);
  g.setIndex(new T.BufferAttribute(idx,1));
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial());
  mesh.earthLayer='terrain';
  prepareSurface(g);
  const camera=new T.PerspectiveCamera(54,1,.04,80);
  const groups=[],draw=terrainDraw((o,s,c,g,m,group)=>groups.push(group));
  function view(x,z){
    camera.lookAt(x,0,z);camera.updateMatrixWorld();
    groups.length=0;
    draw(mesh,null,camera,g,mesh.material,null);
    assert.equal(mesh.frustumCulled,true);
    assert.deepEqual(g.drawRange,{start:0,count:Infinity});
    return groups;
  }
  assert.deepEqual(view(0,-1),[{start:0,count:a},{start:b,count:idx.length-b}]);
  assert.deepEqual(view(1,0),[{start:0,count:3}]);
  assert.deepEqual(view(0,1),[{start:a,count:b-a}]);
  assert.deepEqual(view(0,-1),[{start:0,count:a},{start:b,count:idx.length-b}]);
});

test('a masked surface draws the same original runs on undo without changing picking ranges',()=>{
  const mesh=field(),g=mesh.geometry;
  const camera=new T.PerspectiveCamera(58,1.4,.04,1600);
  camera.position.set(3,8,-49);camera.lookAt(0,0,-90);camera.updateMatrixWorld();
  const original=submit(mesh,camera);
  const mask=new T.BufferGeometry();
  mask.attributes={...g.attributes};mask.setIndex(g.index.clone());
  maskedSurface(mask,g);mesh.geometry=mask;
  mask.index.array.fill(0,0,3*8192);
  check(mesh,camera);assert.deepEqual(submit(mesh,camera),original);
  mask.index.array.set(g.index.array);
  check(mesh,camera);assert.deepEqual(submit(mesh,camera),original);
  for(const change of [
    ()=>{mask.setDrawRange(3,1215)},
    ()=>{mask.setDrawRange(0,Infinity);mesh.sheet={}},
    ()=>{mesh.sheet=null;mesh.position.x=2;mesh.updateMatrixWorld()},
    ()=>{mesh.position.x=0;mesh.updateMatrixWorld();mesh.material.positionNode={}}
  ]){
    change();assert.deepEqual(submit(mesh,camera),[null]);
  }
});

test('the terrain pass keeps custom render callbacks and restores its own on interruption',()=>{
  const renderer=new T.WebGPURenderer({canvas:{width:640,height:360},antialias:true});
  const pass=new TerrainPass(new T.Scene(),new T.PerspectiveCamera());
  const prior=()=>{};
  renderer.render=()=>assert.equal(renderer.getRenderObjectFunction(),prior);
  renderer.setRenderObjectFunction(prior);
  pass.updateBefore({renderer});
  assert.equal(renderer.getRenderObjectFunction(),prior);
  renderer.setRenderObjectFunction(null);
  renderer.render=()=>{
    assert.equal(typeof renderer.getRenderObjectFunction(),'function');
    throw Error('aborted draw');
  };
  assert.throws(()=>pass.updateBefore({renderer}),/aborted draw/);
  assert.equal(renderer.getRenderObjectFunction(),null);
});
