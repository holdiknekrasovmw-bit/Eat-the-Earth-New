import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {buildSync} from 'esbuild';
import {inlineGame} from '../build.cjs';
import capture from '../src/prelit.js';
import {webRelease} from '../src/web-release.js';

// Run the actual bootstrap as emitted, including the preload decisions,
// compressed game data and first script, with a simulated network.
function boot(t,phone=false,failures=0,deviceMemory=8,program=()=>''){
  const dir=mkdtempSync(join(tmpdir(),'earth-web-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const web=webRelease(dir,{opening:new Set(),ending:new Set(),tracks:new Set(),capture});
  const data='data:image/webp;base64,'+readFileSync(new URL('../src/terrain/continents.webp',import.meta.url)).toString('base64');
  const art=web.asset(data,data),core=web.asset('ready');
  const html=web.finish('<head></head><body><script>@CODE@</script></body>',
    'globalThis.loaded=['+art+','+core+'];'+program(web));
  const head=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const play=readFileSync(join(dir,html.match(/<script src="([^"]+)"/)[1]),'utf8');
  const controls=[],preloads=[],attempts=[],files=[];
  const context=vm.createContext({
    document:{
      head:{appendChild:node=>preloads.push(node.href)},
      body:{appendChild:node=>controls.push(node)},
      createElement:tag=>({tag,style:{},focus(){},remove(){controls.splice(controls.indexOf(this),1)}})
    },
    navigator:{deviceMemory,userAgent:phone?'iPhone':'Desktop'},matchMedia:()=>({matches:false}),
    Response,DecompressionStream,Blob,TextEncoder,TextDecoder,Uint8Array,atob,console:{warn(){}},setTimeout:f=>f(),
    fetch:async(url,{cache})=>{
      attempts.push(cache);
      files.push(url.split('/').at(-1).split('-')[0]);
      if(failures-->0)throw Error('offline');
      return new Response(readFileSync(join(dir,url)));
    }
  });
  vm.runInContext(head,context);
  const done=vm.runInContext(play,context);
  return {context,controls,preloads,attempts,files,done};
}

test('a phone yields the initial connection to the core before loading introductory audio',async t=>{
  const {context,files,done}=boot(t,true);
  const loading=context.__cakeLibrary.warm('opening');
  assert.equal(loading,context.__cakeLibrary.warm('opening'));
  assert.deepEqual(files,['core']);
  await Promise.all([done,loading]);
  assert.deepEqual(files,['core','opening']);
  assert.ok(context.__cakeLibrary.opening);
});

test('a truncated binary retries from the network without restarting the game',async t=>{
  const {context,done}=boot(t,true);
  await done;
  const attempts=[];
  context.fetch=async(url,{cache})=>{
    attempts.push(cache);
    return new Response(new Uint8Array(attempts.length===1?[7]:[7,8]));
  };
  const result=await context.__cakeLibrary.required('assets/physics.bin',2);
  assert.deepEqual([...result],[7,8]);
  assert.deepEqual(attempts,['force-cache','reload']);
});

test('hosted physics starts independently and only the chosen lighting volume downloads',async t=>{
  const {outputFiles}=buildSync({
    stdin:{contents:"import R from '@dimforge/rapier3d-compat'; globalThis.physics=R.init().then(()=>R.version())",
      resolveDir:import.meta.dirname},
    bundle:true,minify:true,write:false,format:'iife',target:'es2022'
  });
  const {context,files,done}=boot(t,true,0,4,web=>{
    const maps=[capture.reflection,capture.paint,capture.bounce[2],capture.bounce[3]];
    return inlineGame(outputFiles[0].text+';globalThis.maps='+JSON.stringify(maps),{},new Set(),web);
  });
  assert.deepEqual(files,['core']);
  await done;
  assert.match(await context.physics,/^\d+\.\d+\.\d+$/);
  assert.deepEqual(files,['core','physics']);
  const [reflection,paint,compact]=await Promise.all(context.maps.slice(0,3).map(read=>read()));
  assert.deepEqual(files,['core','physics','reflection','paint','bounce2']);
  assert(Buffer.from(capture.reflection,'base64').equals(reflection));
  assert(Buffer.from(capture.paint,'base64').equals(paint));
  assert(Buffer.from(capture.bounce[2],'base64').equals(compact));
});

test('web preload and actual texture agree on phone and desktop',async t=>{
  for(const phone of [true,false]){
    const {context,preloads,done}=boot(t,phone);
    await done;
    assert.equal(context.loaded[1],'ready');
    assert.deepEqual(preloads,[context.loaded[0]]);
    assert.match(preloads[0],phone?/^assets\/small-/:/^assets\/art-/);
  }
});

test('low-memory laptops get the same compact terrain before loading begins',async t=>{
  const {context,preloads,done}=boot(t,false,0,4);
  await done;
  assert.deepEqual(preloads,[context.loaded[0]]);
  assert.match(preloads[0],/^assets\/small-/);
});

test('failed web files retry once and wait for a single tap without reloading',async t=>{
  const {context,controls,attempts,done}=boot(t,true,2);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(attempts,['force-cache','reload']);
  assert.equal(context.loaded,undefined);
  assert.equal(controls[0].id,'gameFileRetry');
  context.__cakeLibrary.retryScript({src:'play.js'});
  controls[1].onerror(new Error('offline'));
  assert.equal(controls.length,1);
  controls[0].onclick();
  await done;
  assert.equal(attempts.length,3);
  assert.equal(controls.length,1);
  assert.equal(controls[0].src,'play.js');
  assert.equal(context.loaded[1],'ready');
});

test('two interrupted maps share one retry button and keep the game in the same document',async t=>{
  const {context,controls,done}=boot(t,true);
  await done;
  let offline=true;
  const request=id=>context.__cakeLibrary.recover(async()=>{
    if(offline)throw Error('map missing');
    return id;
  });
  const requests=Promise.all([request(1),request(2)]);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(controls.length,1);assert.equal(controls[0].id,'gameFileRetry');
  offline=false;
  controls[0].onclick();
  assert.deepEqual(await requests,[1,2]);
  assert.equal(controls.length,0);
});
