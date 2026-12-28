import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {sleeveNormals} from '../src/grip.js';
import {scan} from '../src/crust.js';
import {prepareSurface} from '../src/ray-sections.js';

test('cuff lighting matches Three for bent, flat and collapsed fabric',()=>{
  const g=new T.CylinderGeometry(24,48,70,96,54,true);
  const p=g.attributes.position;
  for(const bend of [0,.57,2,10]){
    for(let i=0;i<p.count;i++){
      const z=p.getZ(i);
      p.setY(i,bend===10?0:p.getY(i)+bend*Math.sin(z*.4));
    }
    const expected=g.clone();
    expected.computeVertexNormals();
    const old=g.attributes.normal.version;
    sleeveNormals(g);
    assert.deepEqual(g.attributes.normal.array,expected.attributes.normal.array);
    assert.equal(g.attributes.normal.version,old+1);
  }
});

test('terrain scans preserve triangle order at bounds, across cuts and outside the surface',()=>{
  const g=new T.PlaneGeometry(90,90,72,72).rotateX(-Math.PI/2);
  const list=(field,box)=>{
    const hits=[];
    scan(field,box,(i,a,j,k,l)=>hits.push(i,j,k,l));
    return hits;
  };
  const cases=[-60,-45,-44,0,17.5,44.999,45,50].flatMap(x=>
    [.001,1.75,22,100].map(size=>new T.Box3(
      new T.Vector3(x-size,-Infinity,-size),new T.Vector3(x,Infinity,size))));
  const ordinary=cases.map(b=>list({world:g},b));
  prepareSurface(g);
  const field={world:g,hidden:new Uint8Array(g.index.count/3).fill(1,10,300)};
  assert.deepEqual(cases.map(b=>list(field,b)),ordinary);
  assert.equal(field.chunks,undefined);
});
