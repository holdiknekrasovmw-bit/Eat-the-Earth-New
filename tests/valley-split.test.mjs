import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {buildSync} from 'esbuild';
import {geography,center} from '../src/earth-space.js';
import {elevations} from '../src/elevations.js';

test('the globe can build the rim while the valley keeps its grid',async()=>{
  const {outputFiles}=buildSync({
    entryPoints:[fileURLToPath(new URL('../src/valley-worker.js',import.meta.url))],
    bundle:true,write:false,minify:true,target:'es2022',format:'iife',loader:{'.webp':'empty'}
  });
  // Run both messages serially and detach exactly the worker's transfers.
  let reply;
  const worker=new Function('self',outputFiles[0].text+';return self.onmessage;');
  const endpoint={postMessage(data,transfer){reply=structuredClone(data,{transfer})}};
  await worker(endpoint)({data:{begin:true,share:true,deferRim:true}});
  const {edge}=reply;
  assert.equal(edge.ring,undefined);
  const fallback=geography(edge);
  const heights=await elevations();
  await worker(endpoint)({data:{...edge,heights}});
  assert.equal(reply.error,undefined);
  assert.deepEqual(reply.ring,fallback.rim.ring);
  assert.equal(reply.heights.shore.buffer,reply.heights.levels.buffer);
  assert.equal(heights.levels.byteLength,0);
  assert.equal(reply.patches.length,9);
  // All strips, including date-line duplicates and half-density joins,
  // must retain outward winding for the fork and backface culling.
  for(const {index,position:p} of reply.patches){
    for(let k=0;k<index.length;k+=3){
      const a=index[k]*3,b=index[k+1]*3,c=index[k+2]*3;
      const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
      const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
      const dot=(y*w-z*v)*p[a]+(z*u-x*w)*(p[a+1]-center.y)+(x*v-y*u)*p[a+2];
      assert(dot>0);
    }
  }
});
