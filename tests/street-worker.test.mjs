import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {Worker} from 'node:worker_threads';
import {Group} from 'three/webgpu';
import {Streetscape} from '../src/plan.js';
import {park,unpackParking} from '../src/parking.js';
import {pack,extents} from '../src/transfer.js';

test('parallel parking preserves all batches, wheel picks, finishes and collider order',async()=>{
  const url=new URL('../src/street-worker.js',import.meta.url);
  const worker=new Worker(`
    const {parentPort}=require('node:worker_threads');
    globalThis.self=parentPort;
    import(${JSON.stringify(url.href)});
  `,{eval:true});
  const saved=globalThis.document;
  try{
    const [data]=await once(worker,'message');
    const ctx=new Proxy({createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})});
    globalThis.document={createElement:()=>({getContext:()=>ctx})};
    const map=new Streetscape(),controlMap=new Streetscape();
    const ready=park(new Group(),map,unpackParking(data));
    const local=park(new Group(),controlMap);
    assert.deepEqual(map.blocks,controlMap.blocks);
    assert.equal(ready.children.length,4);
    for(const [i,car] of ready.children.entries()){
      const ref=local.children[i];
      assert.deepEqual(car.foodTag.frame,ref.foodTag.frame);
      assert.equal(car.foodTag.plate,ref.foodTag.plate);
      assert.equal(car.foodTag.blocks[0],map.blocks[i]);
      assert.equal(car.children.length,ref.children.length);
      for(const [j,m] of car.children.entries()){
        const r=ref.children[j];
        assert.equal(m.name,r.name);
        for(const k of ['castShadow','receiveShadow','renderOrder'])assert.equal(m[k],r[k]);
        for(const k of ['type','name','side','shadowSide','ior','opacity','metalness','roughness','clearcoat','transparent']){
          assert.equal(m.material[k],r.material[k],k);
        }
        assert.equal(m.material.map?.image.width,r.material.map?.image.width);
        assert.deepEqual(extents(m.geometry),extents(r.geometry));
        const packed=pack(m.geometry);
        for(const [key,a] of Object.entries(pack(r.geometry))){
          const b=packed[key];
          assert(Buffer.from(a.buffer,a.byteOffset,a.byteLength).equals(Buffer.from(b.buffer,b.byteOffset,b.byteLength)),key);
        }
        const ranges=o=>o.regions.map(({slot,start,end})=>[slot,start,end]);
        assert.deepEqual(ranges(m),ranges(r));
        assert(m.regions.every(region=>region.mesh===m&&region.tag===car.foodTag&&car.foodTag.regions.includes(region)));
      }
    }
  }finally{
    await worker.terminate();
    if(saved===undefined)delete globalThis.document;
    else globalThis.document=saved;
  }
});
