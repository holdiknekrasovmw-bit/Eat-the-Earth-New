import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {batch,food,setBounds} from '../src/static.js';
import {fixStreetTransforms} from '../src/street-draws.js';
import {terrainDraw} from '../src/terrain-view.js';
import {prepareSurface} from '../src/ray-sections.js';
import {maskPaint} from '../src/carve.js';

function view(x){
  const c=new T.OrthographicCamera(-2,2,2,-2,.01,80);
  c.position.x=x;c.updateMatrixWorld();
  return new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse));
}
function fence(){
  const g=new T.BoxGeometry(.15,1,51);setBounds(g);
  const o=new T.Mesh(g,new T.MeshLambertMaterial());
  o.position.set(8,0,-30);
  return o;
}

test('street bounds follow the fitted, mirrored lot and preserve the original draw at the lens edge',()=>{
  const street=new T.Group(),lot=new T.Group(),o=fence();
  lot.scale.x=-1;lot.position.x=1;street.add(lot);lot.add(o);
  o.visible=false;
  fixStreetTransforms(street);
  o.visible=true;
  assert.equal(o.matrixAutoUpdate,false);
  assert(view(0).intersectsObject(o));
  assert.equal(o.intersectsFrustum(view(0)),false);
  assert(o.intersectsFrustum(view(-7)));
  assert(o.intersectsFrustum(view(-4.9)));
  // A patch can be added to a static mesh after the first bite.
  const patch=new T.Mesh();o.add(patch);
  patch.position.x=2;street.updateMatrixWorld(true);
  assert.equal(patch.matrixWorld.elements[12],-9);
  patch.position.x=4;street.updateMatrixWorld(true);
  assert.equal(patch.matrixWorld.elements[12],-11);
  assert(o.intersectsFrustum({intersectsObject:mesh=>mesh===o}));
  o.material.positionNode={};
  assert(o.intersectsFrustum(view(0)));
  o.material.positionNode=null;
  o.geometry.attributes.position.needsUpdate=true;
  assert(o.intersectsFrustum(view(0)));
  o.geometry=new T.BoxGeometry(20,1,1);
  assert(o.intersectsFrustum(view(0)));
});

test('animated joints, instanced blades, loose wires and vertex wind keep ordinary bounds',()=>{
  const street=new T.Group(),butterfly=new T.Group(),wing=fence();
  food(butterfly,'butterfly',{live:true});butterfly.add(wing);
  const wire=fence(),blades=new T.InstancedMesh(wing.geometry,wing.material,1),wind=fence();
  wire.geometry.attributes.position.setUsage(T.DynamicDrawUsage);
  wind.material.positionNode={};
  street.add(butterfly,wire,blades,wind);fixStreetTransforms(street);
  for(const m of [wing,wire,blades,wind])assert.equal(m.intersectsFrustum,T.Mesh.prototype.intersectsFrustum);
  for(const m of [wing,wire,blades])assert(m.matrixAutoUpdate&&m.matrixWorldAutoUpdate);
  butterfly.position.x=5;wing.position.x=3;
  street.updateMatrixWorld(true);
  assert.equal(wing.matrixWorld.elements[12],8);
});

test('disjoint street props can miss a narrow view without losing either end of the batch after Undo',()=>{
  const street=new T.Group(),tags=[];
  for(const x of [-8,8]){
    const post=new T.Mesh(new T.PlaneGeometry(1,1,32,32),new T.MeshLambertMaterial());
    post.position.set(x,0,-15);street.add(post);tags.push(food(post,'post'));
  }
  batch(street);fixStreetTransforms(street);
  assert.equal(street.children.length,1);
  const m=street.children[0],g=m.geometry,original=g.index.array.slice();
  assert(m.intersectsFrustum(view(0))); // No picking index yet.
  prepareSurface(g);
  assert.equal(m.intersectsFrustum(view(0)),false);
  maskPaint(tags[0],true);
  assert(m.intersectsFrustum(view(8)));
  maskPaint(tags[0],false);
  assert(m.intersectsFrustum(view(-8)));
  assert.equal(m.intersectsFrustum(view(0)),false);
  assert.deepEqual(g.index.array,original);
});

test('a street draw submits only the visible end, independently for each lens and after Undo',()=>{
  const street=new T.Group(),tags=[];
  for(const x of [-8,8]){
    const post=new T.Mesh(new T.PlaneGeometry(1,1,32,32),new T.MeshLambertMaterial());
    post.position.set(x,0,-15);street.add(post);tags.push(food(post,'post'));
  }
  batch(street);street.scale.x=-1;
  const m=street.children[0],g=m.geometry;
  const camera=new T.OrthographicCamera(-2,2,2,-2,.01,80);
  const draw=terrainDraw((o,s,c,g,m,group)=>group);
  const left={start:6144,count:6144},right={start:0,count:6144};
  function frame(x,group=null){
    camera.position.x=x;camera.updateMatrixWorld();
    return draw(m,street,camera,g,m.material,group);
  }
  m.userData.sway=true;m.material.positionNode={};
  fixStreetTransforms(street);
  assert.equal(frame(-8),null);
  prepareSurface(g);
  assert.deepEqual(frame(-8),left);
  assert.deepEqual(frame(8),right);
  maskPaint(tags[0],true);
  assert.deepEqual(frame(-8),left);
  maskPaint(tags[0],false);
  assert.deepEqual(frame(8),right);
  assert.deepEqual(g.drawRange,{start:0,count:Infinity});
  assert.equal(frame(8,left),left);
  camera.right=24;camera.updateProjectionMatrix();
  assert.equal(frame(-8),null);
  camera.right=2;camera.updateProjectionMatrix();
  assert.deepEqual(frame(-8),left);
  m.material.positionNode={};
  assert.equal(frame(8),null);
});
