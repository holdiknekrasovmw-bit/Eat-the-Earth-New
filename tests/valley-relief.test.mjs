import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {buildSync} from 'esbuild';
import {inlineGame,packTerrain} from '../build.cjs';
import {valleyRelief} from '../src/valley-relief.js';
import {landform,outerRim} from '../src/watershed.js';
import {readMask,maskLookup} from '../src/lanes.js';

test('the standalone game carries one lossless copy of the valley grid outside executable code',()=>{
  const encoded=packTerrain();
  const data=valleyRelief(encoded),land=landform();
  assert.deepEqual(data.h,land.h);
  assert.deepEqual(data.cross,land.cross);
  assert.deepEqual(data.ring,outerRim(land).ring);
  assert.equal(new Set(Object.values(data).map(a=>a.buffer)).size,3);
  for(const bad of ['',encoded.slice(0,-8),'AAAA'])assert.equal(valleyRelief(bad),null);
  const {outputFiles}=buildSync({
    entryPoints:[fileURLToPath(new URL('../src/prepare-valley.js',import.meta.url))],
    define:{__VALLEY_RELIEF__:JSON.stringify(encoded)},
    bundle:true,write:false,minify:true,target:'es2022',format:'iife',globalName:'valley',loader:{'.webp':'empty'}
  });
  const html=inlineGame(outputFiles[0].text);
  assert(html.includes('data-cake>'+encoded+'</script>'));
  assert.equal(html.indexOf(encoded),html.lastIndexOf(encoded));
  assert(!html.slice(html.indexOf('<script>')).includes(encoded));
});

test('transferring planting footprints preserves edges, alpha thresholds and empty space',()=>{
  const ctx={getImageData(x,z,width,height){
    const data=new Uint8ClampedArray(width*height*4);
    for(let i=0;i<width*height;i++)data[4*i+3]=99+i%3;
    return {data};
  }};
  const share={},local=readMask(ctx,64,3.5,4.7,100);
  const sender=readMask(ctx,64,3.5,4.7,100,share);
  const receiver=maskLookup(structuredClone(share));
  for(let i=-72;i<=72;i++)for(let j=-72;j<=72;j++){
    const x=i/8,z=j/8;
    assert.equal(sender(x,z),local(x,z));
    assert.equal(receiver(x,z),local(x,z));
  }
});
