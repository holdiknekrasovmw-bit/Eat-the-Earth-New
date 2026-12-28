import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {Worker} from 'node:worker_threads';
import {buildSync} from 'esbuild';
import * as T from 'three/webgpu';
import {geography,fieldUnit,onEarth,outward} from '../src/earth-space.js';
import {elevations} from '../src/elevations.js';
import {addContinent,continents} from '../src/continents.js';
import {bendGeometry,placeLandscape} from '../src/valley-curve.js';
import {pack,unpack,bounded,extents} from '../src/transfer.js';
import {Surface,V} from '../src/lib.js';

// Exercise the actual bundled worker with Node's transferable buffers.
// These two stages never use the field canvas or need a graphics device.
function workerJob(t,source){
  const worker=new Worker(`
    const {parentPort}=require('node:worker_threads');
    globalThis.self={postMessage:(data,transfer)=>parentPort.postMessage(data,transfer)};
    ${source}
    parentPort.on('message',data=>self.onmessage({data}));
  `,{eval:true});
  t.after(()=>worker.terminate());
  return async(data,transfer=[])=>{
    const result=once(worker,'message');
    worker.postMessage(data,transfer);
    const [reply]=await result;
    assert.equal(reply.error,undefined);
    return reply;
  };
}

test('the worker and local build produce identical globe patches and walking heights',async t=>{
  const {outputFiles,metafile}=buildSync({
    entryPoints:[fileURLToPath(new URL('../src/valley-worker.js',import.meta.url))],
    bundle:true,write:false,metafile:true,minify:true,target:'es2022',format:'iife',loader:{'.webp':'empty'}
  });
  assert(!Object.keys(metafile.inputs).some(file=>file.endsWith('terrain/heights.js')));
  const source=outputFiles[0].text;
  const terrain=workerJob(t,source),globe=workerJob(t,source);
  const [{edge},heights]=await Promise.all([terrain({begin:true,share:true}),elevations()]);
  const expected=geography();
  expected.heights=structuredClone(heights);
  assert.deepEqual(edge.h,expected.land.h);
  assert.deepEqual(edge.cross,expected.land.cross);
  assert.deepEqual(edge.ring,expected.rim.ring);
  const decoded=geography(edge);
  assert.equal(decoded.rim.ring,edge.ring);
  assert.deepEqual(decoded.rim.radii,expected.rim.radii);
  const reply=await globe({...edge,heights},[edge.h.buffer,edge.cross.buffer,edge.ring.buffer,heights.levels.buffer]);
  assert.equal(heights.levels.byteLength,0);
  assert.equal(reply.heights.shore.buffer,reply.heights.levels.buffer);
  assert.deepEqual(reply.heights,expected.heights);
  const local=new T.Group(),fromWorker=new T.Group(),material=new T.MeshStandardMaterial();
  continents(local,expected,material);
  for(const patch of reply.patches)addContinent(fromWorker,bounded(unpack(patch),patch.bounds),material);
  assert.equal(fromWorker.children.length,9);
  const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
  for(const [i,m] of local.children.entries()){
    const w=fromWorker.children[i];
    for(const key of ['material','name','castShadow','receiveShadow','earthLayer'])assert.equal(w[key],m[key]);
    assert.equal(w.layers.mask,m.layers.mask);
    m.geometry.computeBoundingBox();m.geometry.computeBoundingSphere();
    assert.deepEqual(extents(w.geometry),extents(m.geometry));
    const received=pack(w.geometry);
    for(const [key,a] of Object.entries(pack(m.geometry))){
      assert.equal(received[key].constructor,a.constructor);
      assert(bytes(a).equals(bytes(received[key])),key+' differs in patch '+i);
    }
  }
});

test('curving before transfer preserves painted triangles and the landmark frame',()=>{
  const surface=new Surface();
  surface.vert(35.6,1.1,-31.05,.2,.3);
  surface.vert(35.8,1.5,-31.05,.9,.2);
  surface.vert(35.6,1.7,-31.15,.2,.8);
  surface.tri(0,1,2);
  const original=surface.geometry(),geometry=original.clone();
  bendGeometry(geometry);
  const packed=pack(geometry);
  const received=unpack(structuredClone(packed,{transfer:Object.values(packed).map(a=>a.buffer)}));
  const material=new T.MeshBasicMaterial(),landscape=new T.Group();
  const building=new T.Mesh(received,material),ground=new T.Mesh(original);
  const tag={frame:new T.Matrix4().makeTranslation(35.6,1.1,-31.05)};
  building.regions=[{tag,slot:0,start:0,end:3,mesh:building}];
  landscape.add(ground,building);
  placeLandscape(landscape,ground.material);
  assert.equal(ground.earthLayer,'terrain');
  assert.equal(building.earthLayer,'detail');
  assert(building.layers.isEnabled(1));
  assert.deepEqual(building.landmarks.map(r=>[r.slot,r.start,r.end]),[[0,0,3]]);
  assert.equal(building.regions,undefined);
  assert.deepEqual(V().setFromMatrixPosition(tag.frame),onEarth(35.6,1.1,-31.05));
  assert(Math.abs(tag.frame.getMaxScaleOnAxis()-fieldUnit)<1e-10);
  assert.deepEqual(received.index.array,original.index.array);
  for(const key of ['color','uv'])assert.deepEqual(received.attributes[key].array,original.attributes[key].array);
  for(let i=0;i<3;i++){
    const p=onEarth(...V().fromBufferAttribute(original.attributes.position,i).toArray());
    const n=V().fromBufferAttribute(original.attributes.normal,i)
      .applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0,1,0),outward(p)));
    for(const [key,v] of [['position',p],['normal',n]]){
      assert.deepEqual(V().fromBufferAttribute(received.attributes[key],i).toArray(),v.toArray().map(Math.fround));
    }
  }
});
