import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {batch,food} from '../src/static.js';
import {body,sectionPlan} from '../src/cars-body.js';
import {mix,range,unique} from '../src/cars-form.js';

test('mirrored car panels retain their independent outward normals, winding and wheel arches',()=>{
  for(const model of ['hatch','wagon','pickup']){
    const c=sectionPlan(model,0x112233,'TEST'),shell=body(new T.Group(),c);
    const rows=unique(c.rows,range(9,.221,.481),c.truck?[.537,.589,.631,.692,.726]:[]);
    const n=c.stations.length;
    const panels=shell.children.filter(m=>m.geometry?.attributes.position.count===rows.length*n);
    assert.equal(panels.length,2);
    const [left,right]=panels.map(m=>m.geometry);
    assert.notEqual(left.index.array.buffer,right.index.array.buffer);
    for(const [side,g] of [[-1,left],[1,right]]){
      const {position,normal}=g.attributes;
      assert.deepEqual([...g.index.array.slice(0,6)],side<0?[0,1,n,1,n+1,n]:[0,n,1,1,n,n+1]);
      // Evaluate the original surface on both sides, including sections
      // where the contour follows a wheel instead of the bottom sill.
      for(let i=0;i<n;i++){
        const z=c.stations[i],d=Math.min(...c.axes.map(axle=>Math.abs(axle-z)));
        const low=d<=c.arch+.00001?c.sectionY(z,c.wh+Math.sqrt(Math.max(0,c.arch**2-d**2))):0;
        for(const j of [0,Math.floor(rows.length/2),rows.length-1]){
          const r=rows[j],h=mix(Math.max(r,low),mix(low,1,r),.015);
          const p=c.side(side,z,h);
          const dz=c.side(side,Math.min(c.F,z+.014),h).sub(c.side(side,Math.max(c.R,z-.014),h));
          const dh=c.side(side,z,Math.min(1,h+.009)).sub(c.side(side,z,Math.max(0,h-.009)));
          const out=dh.cross(dz).normalize().multiplyScalar(side);
          const k=3*(n*j+i);
          assert.deepEqual([...position.array.subarray(k,k+3)],p.toArray().map(Math.fround));
          assert.deepEqual([...normal.array.subarray(k,k+3)],out.toArray().map(Math.fround));
        }
      }
    }
  }
});

test('large street batches offset both triangle windings past the 16-bit boundary',()=>{
  const root=new T.Group(),m=new T.MeshStandardMaterial({color:0x236bed,vertexColors:true});
  const n=65535;
  for(const [i,count] of [n,3,3].entries()){
    const g=new T.BufferGeometry();
    const points=new Float32Array(count*3),normals=new Float32Array(count*3);
    points[3]=1;points[7]=1;normals[2]=2;
    g.setAttribute('position',new T.BufferAttribute(points,3));
    g.setAttribute('normal',new T.BufferAttribute(normals,3));
    g.setAttribute('color',new T.BufferAttribute(new Float32Array(count*3).fill(.5),3));
    g.setIndex([0,1,2]);
    const mesh=new T.Mesh(g,m);
    if(i===2)mesh.scale.x=-1;
    food(mesh,'detail');
    root.add(mesh);
  }
  batch(root);
  assert.equal(root.children.length,1);
  const [{geometry:g,regions}]=root.children;
  assert(g.index.array instanceof Uint32Array);
  assert.deepEqual([...g.index.array],[0,1,2,n,n+1,n+2,n+3,n+5,n+4]);
  assert.deepEqual(regions.map(r=>[r.start,r.end]),[[0,3],[3,6],[6,9]]);
  for(const k of [0,n,n+3]){
    assert.equal(g.attributes.normal.getZ(k),1);
    assert.equal(g.attributes.color.getZ(k),Math.fround(m.color.b*.5));
  }
});
