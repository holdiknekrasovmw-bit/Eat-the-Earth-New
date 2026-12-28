import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {buildSync} from 'esbuild';
import {inlineGame,packPCM} from '../build.cjs';
import {decodeBytes} from '../src/decode-bytes.js';
import {takes} from '../src/story-takes.js';
import {music} from '../src/party-music.js';
import {scoreCuts} from '../src/story.js';
import {encoded as bank} from '../src/foley.js';

test('standalone HTML retains exact asset strings and one executable script',()=>{
  // Use the forms emitted for URLs, audio arrays, keyed dialogue and
  // the physics library's argument. Include both base64 padding lengths.
  const raw=Buffer.alloc(16384,255).toString('base64');
  const track=Buffer.alloc(8192,253).toString('base64');
  const url='data:image/webp;base64,'+raw;
  const html=inlineGame(`(()=>{
    const image="${url}",a=["${track}"],b={voice:"${raw}"};
    const clip=x=>x;
    globalThis.read=()=>[image,a[0],b.voice,clip("${track}"),"é</script>"];
  })();`);
  const nodes=Array.from(html.matchAll(/<script type="application\/octet-stream" data-cake>([^<]+)<\/script>/g),
    ([,textContent])=>({textContent,remove(){this.removed=true}}));
  assert.equal(nodes.length,4);
  assert.equal(html.split('<script>').length,2);
  const code=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));
  assert(!code.includes('</script>')&&!code.includes(raw)&&!code.includes(track));
  const context={document:{querySelectorAll(selector){
    assert.equal(selector,'script[data-cake]');
    return nodes;
  }}};
  vm.runInNewContext(code,context);
  assert(nodes.every(n=>n.removed));
  for(const node of nodes)node.textContent='';
  for(let i=0;i<2;i++)assert.deepEqual([...context.read()],[url,track,raw,track,'é</script>']);
});

function runBundle(html){
  const nodes=Array.from(html.matchAll(/data-cake>([\s\S]*?)<\/script>/g),
    ([,textContent])=>({textContent,remove(){}}));
  const context={Blob,Response,DecompressionStream,Uint8Array,atob,TextEncoder,TextDecoder,
    document:{querySelectorAll:()=>nodes}};
  const script=html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));
  vm.runInNewContext(script,context);
  return context;
}

test('the standalone physics stream instantiates the bundled Rapier module',async()=>{
  const {outputFiles}=buildSync({
    stdin:{contents:"import R from '@dimforge/rapier3d-compat'; globalThis.done=R.init().then(()=>R.version())",
      resolveDir:import.meta.dirname},
    bundle:true,minify:true,write:false,format:'iife',target:'es2022'
  });
  const html=inlineGame(outputFiles[0].text);
  assert(html.includes('application/wasm'));
  assert(!html.includes('AGFzbQEAAAAB'));
  assert.match(await runBundle(html).done,/^\d+\.\d+\.\d+$/);
});

test('each worker keeps one immutable copy outside executable code',async()=>{
  const source='self.onmessage=()=>postMessage(4<5?"🌳":"");';
  const html=inlineGame('globalThis.read=()=>__cakeWorkers.valley',{valley:source});
  assert.equal(html.split(source).length,2);
  assert(!html.slice(html.indexOf('<script>')).includes(source));
  const {read}=runBundle(html);
  assert.equal(read(),read());
  assert.equal(await new Blob([read()]).text(),source);
  assert.throws(()=>inlineGame('__cakeWorkers.x',{x:'"</script>"'}),/Unsafe/);
});

test('the dialogue and stereo recording retain every signed PCM sample',()=>{
  let before=0,after=0;
  const edge=Buffer.alloc(270);
  for(const [i,n] of [-32768,32767,0,-1,1].entries())edge.writeInt16LE(n,126+i*2);
  for(const source of [...Object.values(takes),...music,bank,edge.toString('base64')]){
    const packed=packPCM(source);
    assert(Buffer.from(source,'base64').equals(decodeBytes(packed)));
    before+=source.length;after+=packed.length;
  }
  assert(after<before*.65);
});

test('the opening downloads only played sections of both channels at their original timestamps',()=>{
  for(const plane of music){
    const original=Buffer.from(plane,'base64');
    const restored=Buffer.from(decodeBytes(packPCM(plane,scoreCuts)));
    assert.equal(restored.length,original.length);
    for(const [,,,length,offset] of scoreCuts){
      const start=Math.round(offset*24000)*2,end=Math.round((offset+length)*24000)*2;
      assert(restored.subarray(start,end).equals(original.subarray(start,end)));
    }
    assert(restored.subarray(12*48000,19*48000).every(x=>x===0));
  }
});
