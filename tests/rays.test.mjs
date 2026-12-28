import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {prepareSurface,maskedSurface,surfaceRaycast,nearTriangles,preparedSections} from '../src/ray-sections.js';

function sameHits(surface,ray,cast){
  const expected=[],actual=[];
  const range={...surface.geometry.drawRange};
  surface.raycast(ray,expected);
  cast(surface,ray,actual);
  const result=a=>a.map(h=>[h.faceIndex,h.distance,...h.point.toArray(),...h.face.normal.toArray(),
    h.uv?.toArray(),h.normal?.toArray(),h.face.materialIndex]);
  assert.deepEqual(result(actual),result(expected));
  assert.deepEqual(surface.geometry.drawRange,range);
  return actual;
}

test('hierarchical ray checks match all hits on a transformed surface, in triangle order',()=>{
  const shape=new T.SphereGeometry(1400,86,54);
  const surface=new T.Mesh(shape,new T.MeshBasicMaterial({side:T.DoubleSide}));
  surface.position.set(182331,100009,1600000);
  surface.scale.set(1.6,.83,1.11);
  surface.rotation.set(.51,.45,.81);
  surface.updateMatrixWorld();
  const cast=surfaceRaycast(),ray=new T.Raycaster();
  prepareSurface(shape);
  for(let i=0;i<128;i++){
    const d=new T.Vector3(Math.sin(i)*.87,Math.cos(1+i*.35),Math.sin(.1+i*.1)).normalize();
    const start=surface.position.clone().addScaledVector(d,4800);
    if(i%3===0)start.x+=i*42;
    shape.setDrawRange(i%2?0:303,i%7?Infinity:9150);
    ray.set(start,d.negate());
    sameHits(surface,ray,cast);
  }
});

test('ray filtering preserves shared edges, clip limits and both windings on small pieces',()=>{
  const cast=surfaceRaycast(),ray=new T.Raycaster();
  const g=new T.PlaneGeometry(8,8,16,16),m=new T.Mesh(g,new T.MeshBasicMaterial());
  for(const side of [T.FrontSide,T.BackSide,T.DoubleSide]){
    m.material.side=side;
    for(const dir of [[0,0,1],[0,0,-1],[1,1,1],[-1,.25,.5],[.5,-1,-.25]]){
      const d=new T.Vector3(...dir).normalize();
      for(const x of [0,.25,.5,4]){
        ray.set(new T.Vector3(x,x,0).addScaledVector(d,-8),d);
        for(const [near,far] of [[0,8],[8,9],[0,7.99],[8.01,9]]){
          ray.near=near;ray.far=far;
          sameHits(m,ray,cast);
        }
      }
    }
  }
});

test('a moving morph target uses its current vertices even outside the original surface',()=>{
  const g=new T.PlaneGeometry(2,2,40,40);
  g.morphAttributes.position=[g.attributes.position.clone()];
  const target=g.morphAttributes.position[0];
  for(let i=0;i<target.count;i++)target.setX(i,target.getX(i)+4);
  const m=new T.Mesh(g,new T.MeshBasicMaterial());
  const cast=surfaceRaycast(),ray=new T.Raycaster(new T.Vector3(4.17,.13,1),new T.Vector3(0,0,-1));
  prepareSurface(g);
  assert.equal(sameHits(m,ray,cast).length,0);
  m.morphTargetInfluences[0]=1;
  assert.equal(sameHits(m,ray,cast).length,1);
});

test('a streamed or dynamic slice no longer uses the bounds of its original surface',()=>{
  const cast=surfaceRaycast(),ray=new T.Raycaster(new T.Vector3(4.17,.13,1),new T.Vector3(0,0,-1));
  for(const usage of [T.StreamDrawUsage,T.DynamicDrawUsage]){
    const g=new T.PlaneGeometry(2,2,40,40);
    const m=new T.Mesh(g,new T.MeshBasicMaterial());
    prepareSurface(g);
    assert(preparedSections(g));
    g.attributes.position.setUsage(usage);
    g.translate(4,0,0);
    assert.equal(preparedSections(g),undefined);
    assert.equal(sameHits(m,ray,cast).length,1);
  }
});

test('pressure queries preserve fine bounds at the last full block, partial tail and draw range',()=>{
  const g=new T.BufferGeometry(),n=4167,p=new Float64Array(n*9);
  for(let i=0;i<n;i++){
    const x=i+1e-8;
    p.set([x,0,0,x,1,0,x,0,1],i*9);
  }
  g.setAttribute('position',new T.BufferAttribute(p,3));
  const indices=Uint16Array.from({length:n*3},(_,i)=>i);
  g.setIndex(new T.BufferAttribute(indices,1));
  prepareSurface(g);
  const mask=new T.BufferGeometry();
  mask.attributes={...g.attributes};
  mask.setIndex(g.index.clone());
  maskedSurface(mask,g);
  mask.index.array.fill(0,4096*3);
  mask.setDrawRange(4089*3,76*3);
  const visit=(x,radius)=>{
    const sphere=new T.Sphere(new T.Vector3(x,.2,.2),radius),hits=[];
    nearTriangles(mask,sphere,4090*3,4166*3,(a,b)=>hits.push([a/3,b/3]));
    return hits;
  };
  assert.deepEqual(visit(4095.5,1),[[4090,4096],[4096,4160]]);
  assert.deepEqual(visit(4160+1e-8,1e-10),[[4160,4165]]);
  mask.index.array.set(indices);
  assert.deepEqual(visit(4160+1e-8,1e-10),[[4160,4165]]);
  assert.deepEqual(visit(4200,1),[]);
});

test('the first ray after a cut still finds faces added back by Undo',()=>{
  const geo=new T.PlaneGeometry(100,100,128,64);
  const cut=new T.BufferGeometry();
  cut.attributes={...geo.attributes};
  cut.setIndex(geo.index.clone());
  const surface=new T.Mesh(cut,new T.MeshBasicMaterial({side:T.DoubleSide}));
  const index=cut.index.array,base=geo.index.array;
  // The central strip is already gone when the first ray arrives.
  const lo=23*128*6,hi=41*128*6;
  index.fill(0,lo,hi);
  maskedSurface(cut,geo);
  const cast=surfaceRaycast(),ray=new T.Raycaster(new T.Vector3(17.1,3.2,11),new T.Vector3(0,0,-1));
  assert.equal(sameHits(surface,ray,cast).length,0);
  index.set(base.subarray(lo,hi),lo);
  assert.equal(sameHits(surface,ray,cast).length,1);
  index.fill(0,lo,hi);
  assert.equal(sameHits(surface,ray,cast).length,0);
  index.set(base);
  const range={...cut.drawRange};
  surface.raycast=()=>{throw Error('test interrupt')};
  assert.throws(()=>cast(surface,ray,[]),/test interrupt/);
  assert.deepEqual(cut.drawRange,range);
});
