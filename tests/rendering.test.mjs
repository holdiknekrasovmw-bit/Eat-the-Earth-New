import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {temporalCamera} from '../src/temporal.js';
import {detailMaterial,dressSurfaces,surfaceMaps} from '../src/surfaces.js';

function view(){
  const camera=new T.PerspectiveCamera(55,16/9,.035,1320);
  const history=temporalCamera(camera);
  function frame(hold=false,revision=0,w=1280){
    const p=camera.projectionMatrix.clone(),i=camera.projectionMatrixInverse.clone();
    let weight,transform,jitter;
    history.sample(w,720,hold,revision,(matrix,a)=>{
      transform=matrix.clone();weight=a;
      jitter=p.equals(camera.projectionMatrix)===false;
      const id=camera.projectionMatrixInverse.clone().multiply(camera.projectionMatrix);
      for(const [at,n] of id.elements.entries())assert(Math.abs(n-Number(at%5===0))<1e-10);
    });
    assert.deepEqual(camera.projectionMatrix,p);
    assert.deepEqual(camera.projectionMatrixInverse,i);
    return {transform,weight,jitter};
  }
  return {camera,history,frame};
}

test('projection jitter is draw-local and the first WebGPU projection survives initialization',()=>{
  const {camera,history,frame}=view();
  history.sample(1280,720,false,0,(_m,alpha)=>{
    assert.equal(alpha,0);
    camera.coordinateSystem=T.WebGPUCoordinateSystem;
    camera.updateProjectionMatrix();
  });
  const expected=camera.projectionMatrix.clone();
  camera.updateProjectionMatrix();
  assert.deepEqual(expected,camera.projectionMatrix);
  assert.equal(frame().weight,0);
  assert.equal(frame().jitter,true);
  const inverse=camera.projectionMatrixInverse.clone();
  assert.throws(()=>history.sample(1280,720,false,0,()=>{throw Error('interrupted frame')}));
  assert.deepEqual(camera.projectionMatrix,expected);
  assert.deepEqual(camera.projectionMatrixInverse,inverse);
  assert.equal(frame().weight,0);
});

test('camera history follows a small turn, and discards jumps, contact, edits and resizing',()=>{
  const {camera,frame}=view();
  assert.equal(frame().jitter,false);
  camera.rotateY(.017);
  const moving=frame();
  assert(moving.weight>0&&moving.jitter);
  assert(Math.abs(moving.transform.elements[12])>.001);
  camera.rotateY(.29);
  assert.equal(frame().weight,0);
  assert(frame().weight>0);
  camera.position.x+=4;
  assert.equal(frame().weight,0);
  assert.equal(frame(true).jitter,false);
  assert.equal(frame(true).weight,0);
  assert.equal(frame().weight,0);
  assert(frame().weight>0);
  assert.equal(frame(false,1).weight,0);
  assert.equal(frame(false,1,640).weight,0);
  camera.bodySize=250;
  assert.equal(frame(false,1,640).weight,0);
});

test('mapped surfaces reuse linear filtered detail and preserve moving tree topology',()=>{
  const m=new T.MeshPhysicalMaterial({name:'Clear coat'});
  const map=surfaceMaps('glaze');
  assert.equal(detailMaterial(m,'glaze'),m);
  assert.equal(m.normalMap,map.normal);
  assert.equal(m.roughnessMap,map.roughness);
  assert.equal(surfaceMaps('glaze'),map);
  for(const t of [map.roughness,map.normal]){
    assert.equal(t.colorSpace,T.NoColorSpace);
    assert(t.generateMipmaps&&t.wrapS===T.RepeatWrapping);
    assert(new Set(t.image.data).size>2);
  }
  const tree=new T.Mesh(new T.BoxGeometry(),new T.MeshLambertNodeMaterial({name:'Brushed maple bark'}));
  const positions=tree.geometry.attributes.position,indices=tree.geometry.index;
  const deformation=tree.material.positionNode=new T.UniformNode(new T.Vector3());
  dressSurfaces(tree);
  const wind=tree.material,still=wind.userData.staticSkin;
  assert(wind.isMeshStandardNodeMaterial&&still.isMeshStandardMaterial);
  assert.equal(wind.positionNode,deformation);assert(!still.positionNode);
  assert.equal(still.normalMap,wind.normalMap);assert.equal(still.roughnessMap,wind.roughnessMap);
  assert.equal(tree.geometry.attributes.position,positions);assert.equal(tree.geometry.index,indices);
  assert.equal(wind.userData.trunk,true);
});
