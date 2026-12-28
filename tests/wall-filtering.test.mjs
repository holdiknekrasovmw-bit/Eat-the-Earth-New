import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {lights,positionWorld,vec3} from 'three/tsl';
import {clap} from '../src/homes-forms.js';
import {sunlight} from '../src/day.js';
import {surfaceMaps,dressSurfaces} from '../src/surfaces.js';
import {markings} from '../src/road-markings.js';
import {food,batch} from '../src/static.js';
import {carve,maskPaint} from '../src/carve.js';
import {plan} from '../src/portions.js';

test('the original stepped siding survives batching and still lifts with its filtered paint',()=>{
  const root=new T.Group(),tag=food(root,'house',{style:0});
  const wall=clap(root,8,.5,3.556,0xaabbcc),g=wall.geometry;
  assert.equal(g.index.count,12*18);
  assert.equal(g.attributes.position.count,12*8);
  const expected=[];
  for(let row=0;row<12;row++){
    const y=.5+.25*row;
    for(const [dy,z] of [[0,.001],[.011,.019],[.223,.005],[.25,.001]]){
      expected.push(-4,y+dy,z,4,y+dy,z);
    }
  }
  assert.deepEqual(g.attributes.position.array,Float32Array.from(expected));
  const map=wall.material.map,normal=wall.material.normalMap;
  batch(root);root.updateMatrixWorld(true);dressSurfaces(root);
  plan(tag);carve(tag);
  const [part]=tag.parts;
  const cut=part.root.children.find(o=>o.material.map===map);
  assert(cut&&cut.material.normalMap===normal);
  assert.deepEqual(cut.geometry.attributes.uv.array,g.attributes.uv.array);
  maskPaint(tag,true);maskPaint(tag,false);
  assert.deepEqual([...root.children[0].geometry.index.array],[...g.index.array]);
  for(const t of [map,normal,...['brick','slate'].flatMap(k=>Object.values(surfaceMaps(k)))]){
    assert(t.generateMipmaps&&t.wrapT===T.RepeatWrapping);
    assert.equal(t.minFilter,T.LinearMipmapLinearFilter);
    assert.equal(t.anisotropy,4);
  }
});

// Sample a horizontal row of the actual linear maps at multiple mip
// levels. A fractional camera movement should not flash an entire wall
// dark whenever every fourth pixel happens to land on the 11 mm lip.
test('clapboard filtering keeps the near highlight and stabilizes a receding wall',()=>{
  const m=clap(new T.Group(),8,.5,3.556,0xffffff).material;
  function sample(t,channel,count){
    const {data,width:n}=t.image;
    const rows=new Float64Array(count);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      rows[Math.floor(y*count/n)]+=data[(y*n+x)*4+channel]*count/(255*n*n);
    }
    return v=>{
      const i=v*count-.5,k=Math.floor(i),f=i-k;
      return rows[(k+count)%count]*(1-f)+rows[(k+1)%count]*f;
    };
  }
  function profile(count){
    const red=sample(m.map,0,count),y=sample(m.normalMap,1,count),z=sample(m.normalMap,2,count);
    return v=>{
      const a=2*y(v)-1,b=2*z(v)-1;
      const light=(a*sunlight.y+b*sunlight.z)/Math.hypot(a,b);
      return red(v)*1.05*(.3+Math.max(0,light));
    };
  }
  const close=profile(128);
  assert(close(.36)-close(.018)>.5);
  for(const count of [2,4,8,16]){
    const shade=profile(count);
    const readings=Array.from({length:32},(_,i)=>{
      let sum=0;
      for(let j=0;j<count;j++)sum+=shade((j+i/32)/count);
      return sum/count;
    });
    assert(Math.max(...readings)-Math.min(...readings)<.01);
    assert(readings.every(r=>r>.79&&r<.84));
  }
});

test('road paint filters both edges and the dash phase using a single packed sample',()=>{
  const renderer=new T.WebGPURenderer({canvas:{width:1,height:1}});
  renderer._bindings={getSharedBindGroup:g=>g};
  renderer.backend.capabilities.getUniformBufferLimit=()=>65536;
  renderer.hasCompatibility=()=>true;renderer.hasFeature=()=>false;
  const tex=new T.DataTexture(new Uint8Array(16),2,2);
  tex.magFilter=tex.minFilter=T.LinearFilter;
  const mat=new T.MeshBasicNodeMaterial(),base=vec3(.45);
  mat.colorNode=markings(base,positionWorld,tex,vec3(.15),vec3(.65),base.r,base.g);
  const b=new T.WGSLNodeBuilder(new T.Mesh(new T.PlaneGeometry(),mat),renderer);
  b.scene=new T.Scene();b.camera=new T.PerspectiveCamera();
  b.camera.coordinateSystem=T.WebGPUCoordinateSystem;b.lightsNode=lights([]);b.build();
  assert.equal(b.fragmentShader.match(/textureSample\w*\(/g).length,1);
  for(const d of ['dpdx','dpdy'])assert.equal(b.fragmentShader.split(d+'(').length-1,2);
});
