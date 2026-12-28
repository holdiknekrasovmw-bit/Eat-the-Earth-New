import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {Batch,branch,C,rng,V} from '../src/grove-shapes.js';
import {Surface,indexedNormals} from '../src/lib.js';
import {batch,food} from '../src/static.js';
import {readMask} from '../src/lanes.js';
import {landform,outerRim} from '../src/watershed.js';
import {sectionPlan} from '../src/cars-body.js';
import {buildCar} from '../src/cars.js';
import {spreadLight} from '../src/indirect.js';

test('indexed normals retain the exact face accumulation order on seams and collapsed faces',()=>{
  const g=new T.SphereGeometry(4.72,73,51);
  const index=[...g.index.array,0,0,1,29,28,29];
  g.setIndex(index);
  const expected=g.clone();expected.computeVertexNormals();
  for(const existing of [true,false]){
    if(!existing)g.deleteAttribute('normal');
    indexedNormals(g);
    assert.deepEqual(g.attributes.normal.array,expected.attributes.normal.array);
  }
});

test('growing plant buffers preserve branch vertices, both windings and the 32-bit index boundary',()=>{
  const tree=new Batch(8),reference=new Surface();
  const target={
    get length(){return reference.pos.length/3},
    vertex(p,n,c,u,v){reference.vert(p.x,p.y,p.z,u,v,c,n.toArray())},
    tri(a,b,c){reference.tri(a,b,c)},
    quad(a,b,c,d){reference.tri(a,b,c);reference.tri(c,d,a)}
  };
  for(const mesh of [tree,target])branch(mesh,[V(.2,0,.1),V(-.1,1,.11),V(.16,2,.44)],[.17,.14,.12],12,C(0x653918),rng(172));
  const g=tree.geometry(),r=reference.geometry();
  for(const key of Object.keys(r.attributes))assert.deepEqual(g.attributes[key].array,r.attributes[key].array);
  assert.deepEqual(g.index.array,r.index.array);
  const p=V(1,2,3),n=V(0,1,0),c=C(0xff9900);
  while(tree.length<65536)tree.vertex(p,n,c);
  tree.quad(65532,65533,65534,65535,true);
  const {index}=tree.geometry();
  assert(index.array instanceof Uint32Array);
  assert.deepEqual([...index.array.slice(-12)],[65532,65533,65534,65534,65535,65532,65534,65533,65532,65532,65535,65534]);
});

test('street batching keeps the world transform, mirrored winding and ownership of each cut',()=>{
  const root=new T.Group(),source=new T.BoxGeometry(),paint=new T.MeshStandardMaterial();
  root.rotation.y=.481;root.position.set(4,.14,-21);
  const expected=[],normals=[],indices=[],tags=[];
  for(const side of [-1,1]){
    const o=new T.Mesh(source,paint);
    o.scale.set(side*1.2,.173,2.4);o.rotation.set(.13,-.6,1.1);o.position.set(side*3,4,-7);
    root.add(o);tags.push(food(o,'car'));o.updateWorldMatrix(true,false);
    const local=root.matrixWorld.clone().invert().multiply(o.matrixWorld);
    const normal=new T.Matrix3().getNormalMatrix(local);
    const offset=expected.length/3;
    for(let i=0;i<source.attributes.position.count;i++){
      V().fromBufferAttribute(source.attributes.position,i).applyMatrix4(local).toArray(expected,expected.length);
      V().fromBufferAttribute(source.attributes.normal,i).applyNormalMatrix(normal).toArray(normals,normals.length);
    }
    const ix=source.index.array;
    for(let j=0;j<ix.length;j+=3)indices.push(offset+ix[j],offset+ix[j+(side<0?2:1)],offset+ix[j+(side<0?1:2)]);
  }
  batch(root);
  assert.equal(root.children.length,1);
  const [{geometry:g,regions}]=root.children;
  assert.deepEqual(g.attributes.position.array,new Float32Array(expected));
  assert.deepEqual(g.attributes.normal.array,new Float32Array(normals));
  assert.deepEqual([...g.index.array],indices);
  const box=g.boundingBox.clone(),sphere=g.boundingSphere.clone();
  g.computeBoundingBox();g.computeBoundingSphere();
  assert.deepEqual(box,g.boundingBox);assert.deepEqual(sphere,g.boundingSphere);
  for(const [i,tag] of tags.entries()){
    assert.equal(tag.regions[0],regions[i]);
    assert.equal(regions[i].start,i*source.index.count);
    assert.equal(regions[i].end,(i+1)*source.index.count);
  }
});

test('plain and interleaved vertex colors and UVs share one batch without changing the paint',()=>{
  const root=new T.Group(),paint=new T.MeshStandardMaterial({vertexColors:true});
  const pos=[0,0,0, 1,0,0, 0,1,0],uv=[0,.25,.5,.75,.25,1];
  const color=[1,0,0, 0,1,0, 0,0,1];
  for(const plain of [true,false]){
    const g=new T.BufferGeometry();
    if(plain){
      g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      g.setAttribute('color',new T.Float32BufferAttribute(color,3));
    }else{
      const a=new T.InterleavedBuffer(new Float32Array(15),5);
      const p=new T.InterleavedBufferAttribute(a,3,0),u=new T.InterleavedBufferAttribute(a,2,3);
      for(let i=0;i<3;i++){
        p.setXYZ(i,...pos.slice(3*i,3*i+3));u.setXY(i,uv[i*2],uv[i*2+1]);
      }
      g.setAttribute('position',p);g.setAttribute('uv',u);
      g.setAttribute('color',new T.Uint8BufferAttribute(color.map(x=>x*255),3,true));
    }
    root.add(new T.Mesh(g,paint));
  }
  batch(root);
  const {attributes}=root.children[0].geometry;
  for(const [name,input] of Object.entries({position:pos,uv,color})){
    assert.deepEqual([...attributes[name].array],[...input,...input]);
  }
});

test('cropped planting masks return the original texel across borders and alpha thresholds',()=>{
  const size=128,scale=size/216,extent=49,alpha=new Uint8ClampedArray(size*size*4);
  for(let y=35;y<93;y++)for(let x=35;x<93;x++)alpha[(x+size*y)*4+3]=(x+3*y)%3+99;
  const ctx={getImageData(left,top,w,h){
    assert(w<size*.55&&h<size*.55);
    const data=new Uint8ClampedArray(4*w*h);
    for(let y=0;y<h;y++){
      const from=4*(left+size*(top+y));
      data.set(alpha.subarray(from,from+4*w),4*w*y);
    }
    return {data};
  }};
  const at=readMask(ctx,size,scale,extent,100);
  for(let z=-107;z<=107;z+=.89)for(let x=-107;x<=107;x+=.91){
    const i=Math.floor(x*scale+size/2),j=Math.floor(z*scale+size/2);
    assert.equal(at(x,z),alpha[(i+j*size)*4+3]>100);
  }
});

test('the transferred rim samples the same highlands, bridge and outer slopes',()=>{
  const land=landform(),rim=outerRim(land);
  const copy=structuredClone(rim.ring),restored=outerRim(land,copy);
  assert.equal(restored.ring,copy);
  assert.deepEqual(restored.radii,rim.radii);
  // Sampled before restricting each height query to the overlapping peaks.
  for(const [x,z,y] of [[-72,16,8.44376373],[-19,-84,34.92410278],[6.75,-3.5,1.34447587],
      [40,55,3.84391379],[-182,-28,13.73235192],[139.4,-88.2,15.70871348]]){
    assert(Math.abs(restored.lookup(x,z)-y)<1e-6);
    assert.equal(restored.lookup(x,z),rim.lookup(x,z));
  }
});

test('cached car sections stay immutable when a panel normal consumes the returned position',()=>{
  for(const [type,x,y,z] of [['hatch',-.61485573,1.02135757,1.45731081],['wagon',-.65134287,1.07616101,1.74465053],
      ['pickup',-.75829185,1.21619703,2.01267888]]){
    const car=sectionPlan(type,0xda1919,'test');
    const a=car.hood(-.823,.613);
    assert(a.distanceTo(V(x,y,z))<1e-7);
    const original=a.clone();
    a.sub(car.hood(-.823,.622)).normalize();
    assert.deepEqual(car.hood(-.823,.613),original);
  }
});

test('reused wagon panels keep separate paint, plates and independently cuttable wheels',t=>{
  const old=globalThis.document;
  const plates=[];
  globalThis.document={createElement:()=>({getContext:()=>new Proxy({
    createRadialGradient:()=>({addColorStop(){}}),
    fillText(text){if(text==='BAY 719'||text==='MLY 040')plates.push(text)}
  },{get:(o,k)=>o[k]??(()=>{})})})};
  t.after(()=>{if(old===undefined)delete globalThis.document;else globalThis.document=old});
  function wagon(color,plate,cache){
    const group=new T.Group();
    buildCar(group,{type:'wagon',color,plate},cache);
    const tag=food(group,'car');
    batch(group);
    return tag.regions;
  }
  const cache={};
  const a=wagon(0x15516c,'BAY 719',cache),b=wagon(0xf3eadc,'MLY 040',cache);
  const reference=wagon(0xf3eadc,'MLY 040');
  assert.deepEqual(plates,['BAY 719','MLY 040','MLY 040']);
  assert.equal(a.length,b.length);
  assert.equal(reference.length,b.length);
  for(const wheel of [1,2,3,4])assert(b.some(r=>r.slot===wheel));
  for(const [i,r] of b.entries()){
    const {mesh,slot,start,end}=reference[i];
    assert.deepEqual([r.slot,r.start,r.end],[slot,start,end]);
    const g=r.mesh.geometry;
    assert.notEqual(g.index.array.buffer,a[i].mesh.geometry.index.array.buffer);
    assert.deepEqual(g.index.array,mesh.geometry.index.array);
    for(const [key,attr] of Object.entries(mesh.geometry.attributes)){
      assert.deepEqual(g.attributes[key].array,attr.array);
    }
  }
});

test('packed light diffusion matches all six scalar sweeps at full, empty and mixed radiance',()=>{
  const nx=11,plane=nx*7,n=plane*8,rand=rng(9935);
  for(const intensity of [0,255,null]){
    const solid=Uint8Array.from({length:n},()=>rand()>.8?255:0);
    const sky=Float32Array.from(solid,()=>rand()*16);
    const field=Uint8Array.from({length:4*n},()=>intensity??rand.int(0,255));
    const expected=field.slice();
    const end=n-plane-nx-1;
    for(let pass=0;pass<6;pass++){
      const inc=pass%2?-1:1;
      for(let t=inc>0?nx+1:end-1;t>=nx+1&&t<end;t+=inc){
        if(solid[t]||t%nx===0||t%nx===nx-1)continue;
        for(let i=t*4;i<t*4+3;i++){
          const sum=expected[i-4]+expected[i+4]+expected[i-4*nx]+expected[i+4*nx];
          expected[i]=Math.round(sum*.158+expected[t<plane?i:i-4*plane]*.194+expected[i+4*plane]*.145);
        }
      }
    }
    for(let t=0;t<n;t++)expected[t*4+3]=Math.round(sky[t]*255/16);
    spreadLight(field,solid,sky,nx,plane);
    assert.deepEqual(field,expected);
  }
});
