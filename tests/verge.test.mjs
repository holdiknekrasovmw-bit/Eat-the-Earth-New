import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V,rng} from '../src/lib.js';
import {scenery} from '../src/scenery.js';
import {PlantBuffer} from '../src/plant-buffer.js';
import {wildflowers,plantSeed} from '../src/wildflowers.js';
import {edibleGround} from '../src/ground.js';
import {bendGeometry} from '../src/valley-curve.js';
import {onEarth} from '../src/earth-space.js';
import {pack,unpack} from '../src/transfer.js';

test('the old planting sequence survives every replacement plant',()=>{
  const old=scenery({altitude:()=>0},8987),next=rng(8987),p=old.place();
  for(const n of [5,4,4,4,5,4,5,6]){
    p.clump(0,0,0,.08,.06,.08,0x56a226,n);
    const detail=plantSeed(next,n);
    for(let j=0;j<7*n;j++)detail();
    assert.equal(next(),old.rand());
  }
});

const x=-4.6,y=1.08,z=3.577;
function bed(){
  const s=new PlantBuffer(32),garden=wildflowers(s);
  garden.bush(x,y,z,.099,.102,.092,0x7da841,rng(4915));
  garden.flower(x,y,z,x+.017,z-.008,.102,.038,0xdb2c86,rng(3913));
  garden.sunflower(-7.31,y,1.61,.112,.31,.104,.45,0xffc123);
  garden.bush(-33.2,y,-14,.148,.22,.12,0x65a42a,rng(1713));
  garden.flower(-33.2,y,-14,-33.23,-14,.22,.048,0xf9eccc,rng(5687));
  const g=s.geometry();
  bendGeometry(g);
  return g;
}
test('every flower and folded leaf retains its normals and atlas after worker transfer',()=>{
  const source=pack(bed()),copy=unpack(structuredClone(source));
  assert.deepEqual(pack(copy),pack(bed()));
  const {normal,uv}=copy.attributes;
  for(let i=0;i<normal.count;i++){
    assert(Math.abs(V().fromBufferAttribute(normal,i).length()-1)<.00001);
    assert(uv.getX(i)>0&&uv.getX(i)<1&&uv.getY(i)>0&&uv.getY(i)<1);
  }
  const index=copy.index.array;
  for(let i=0;i<index.length;i+=3){
    const [a,b,c]=index.subarray(i,i+3);
    const area=(uv.getX(b)-uv.getX(a))*(uv.getY(c)-uv.getY(a))-
      (uv.getX(c)-uv.getX(a))*(uv.getY(b)-uv.getY(a));
    assert(Math.abs(area)>1e-8);
  }
});
test('a bite through the new flower head reveals cake and undo restores the original hit',()=>{
  const scene=new T.Scene(),geometry=bed();
  const mesh=new T.Mesh(geometry,new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true}));
  mesh.earthLayer='detail';scene.add(mesh);
  const field=edibleGround({scene,map:{halfX:60,halfZ:90,base:()=>0},world:{geo:{depth:(x,y)=>-y}},tags:[]});
  const ray=new T.Raycaster(onEarth(x+.017,1.46,z-.008),V(0,-1,0));
  const sample=()=>ray.intersectObjects([mesh,field.root])[0];
  const before=sample(),cell={...before.point,entry:before.normal,key:'matcha'};
  const cut=field.take(cell,745,V(1,0,0),{biteScale:2,body:1.8,form:'spoon'});
  assert(cut.bit.volume>0);
  const after=sample();
  assert(after.object.tile&&after.distance>before.distance+.021);
  cut.undo();cut.release();
  assert.equal(field.eaten,0);
  assert.equal(sample().object,mesh);
  assert.equal(sample().distance,before.distance);
});
