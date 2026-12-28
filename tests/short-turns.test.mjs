import {test} from 'node:test';
import assert from 'node:assert/strict';
import {atOnce,inTurns,shortTurns} from '../src/short-turns.js';
import {rest} from '../src/rest.js';
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// The parts of Three's renderer that a hidden draw goes through. A shader
// is ready once its promise has settled, and an object without one is
// left out of the picture.
function fixture({cost=0}={}){
  const drawn=[],asked=[],finish=new Map(),lights=[];
  const backend={isWebGPUBackend:true,device:{createRenderPipelineAsync(){}}};
  Object.setPrototypeOf(backend,{createRenderPipeline(object,promises){
    asked.push([object.pipeline.name,!!promises]);
    if(!promises){object.pipeline.ready=true;return}
    promises.push(new Promise(resolve=>finish.set(object.pipeline.name,()=>{object.pipeline.ready=true;resolve()})));
  }});
  let frames=0;
  const pipelines=Object.create({isReady:o=>!!o.pipeline.ready});
  const renderer=Object.create({_renderObjectDirect(o){
    if(cost){const end=performance.now()+cost;while(performance.now()<end);}
    if(!o.pipeline.built){o.pipeline.built=true;this.backend.createRenderPipeline({pipeline:o.pipeline},null)}
    if(this._pipelines.isReady({pipeline:o.pipeline,object:o}))drawn.push(o.name);
  }});
  Object.assign(renderer,{backend,_pipelines:pipelines,_nodes:{nodeFrame:{update(){frames++}}}});
  const things=(...names)=>names.map(name=>({name,pipeline:{name}}));
  const view=(list,camera={})=>()=>{for(const o of list)renderer._renderObjectDirect(o,'material',null,camera,null,null,null,'pass')};
  return {renderer,drawn,asked,finish,lights,things,view,get frames(){return frames}};
}
test('a hidden view is prepared in turns, each object once, without waiting for a shader',async()=>{
  const f=fixture({cost:3}),turns=shortTurns(f.renderer,()=>f.lights),list=f.things(...'abcdefgh');
  await turns.settle(f.view(list),{ms:5});
  assert.deepEqual(f.asked.map(a=>a[0]),[...'abcdefgh']);
  assert(f.asked.every(a=>a[1]));
  assert(f.frames>=3,'the work took several turns');
  assert.deepEqual(f.drawn,[]);
  // Outside a hidden view the renderer is exactly as it was.
  assert(!Object.hasOwn(f.renderer,'_renderObjectDirect'));
  assert(!Object.hasOwn(f.renderer._pipelines,'isReady'));
});
test('a different camera every turn cannot keep the opening in warmup forever',{timeout:2000},async()=>{
  const f=fixture(),turns=shortTurns(f.renderer,()=>[]),list=f.things('street','birthday','cabin');
  await turns.settle(()=>f.view(list,{})(),{ms:0,maxTurns:3});
  assert.equal(f.frames,3);
  assert.deepEqual(f.asked.map(([name])=>name),['street','birthday','cabin']);
  assert(!Object.hasOwn(f.renderer,'_renderObjectDirect'));
});
test('a view is complete only when nothing had to be left out',async()=>{
  const f=fixture(),turns=shortTurns(f.renderer,()=>f.lights),list=f.things('a','b');
  const view=f.view(list);
  await turns.settle(view);
  let done;
  const complete=turns.complete(view).then(v=>{done=v});
  f.finish.get('a')();await pause(5);
  assert.equal(done,undefined);
  f.finish.get('b')();await complete;
  assert.equal(done,true);
  assert.deepEqual(f.drawn.slice(-2),['a','b']);
});
test('Play ends the wait for a view it does not need',async()=>{
  const f=fixture(),turns=shortTurns(f.renderer,()=>f.lights),view=f.view(f.things('a'));
  let play=false,hurry;
  const enough={now:()=>play,signal:new Promise(resolve=>{hurry=resolve})};
  await turns.settle(view,{enough});
  const complete=turns.complete(view,{enough});
  await pause(2);play=true;hurry();
  assert.equal(await complete,false);
});
test('a choice that needs this view leaves the browser free to finish it',{timeout:4000},async()=>{
  const f=fixture(),turns=shortTurns(f.renderer,()=>f.lights),view=f.view(f.things('a'));
  // Host was pressed early: the signal has settled, but the title is needed.
  const enough={now:()=>false,signal:Promise.resolve()};
  await turns.settle(view,{enough});
  setTimeout(()=>f.finish.get('a')(),10);
  const before=f.frames;
  assert.equal(await turns.complete(view,{enough}),true);
  assert(f.frames-before<=3,'the view was not drawn over and over');
});
test('a shadow map that ran out of time is drawn again',async()=>{
  const f=fixture({cost:4}),lens={};
  f.lights.push({shadow:{camera:lens,needsUpdate:false}},{shadow:{camera:{},needsUpdate:false}});
  const turns=shortTurns(f.renderer,()=>f.lights),list=f.things('a','b','c');
  const flagged=[];
  const draw=f.view(list,lens);
  await turns.settle(()=>{
    flagged.push(f.lights.map(l=>l.shadow.needsUpdate));
    for(const l of f.lights)l.shadow.needsUpdate=false;
    draw();
  },{ms:2});
  assert.deepEqual(flagged[1],[true,false]);
  // Complete maps follow from every light in the last picture.
  assert(f.lights.every(l=>l.shadow.needsUpdate));
});
test('live frames draw everything visible at once and prepare the rest in turns',()=>{
  const f=fixture({cost:3}),turns=shortTurns(f.renderer,()=>f.lights);
  const [seen,...waiting]=f.things('seen','x','y','z');
  turns.follow(waiting);
  const frame=f.view([seen,...waiting]);
  assert.equal(turns.live(1),false);
  frame();
  // What the player can see is never left out. The rest may take its time.
  assert.deepEqual(f.asked,[['seen',false],['x',true]]);
  let n=0;
  while(turns.live(1)&&n++<9)frame();
  assert.deepEqual(f.asked.map(a=>a[0]),['seen','x','y','z']);
  turns.done();
  assert(!Object.hasOwn(f.renderer,'_renderObjectDirect'));
});
test('parallel WebGL finishes hidden links before the first live frame',async()=>{
  const f=fixture();
  Object.assign(f.renderer.backend,{isWebGPUBackend:false,isWebGLBackend:true,
    parallel:{COMPLETION_STATUS_KHR:37297}});
  const turns=shortTurns(f.renderer,()=>[]);
  const [cake,cabin]=f.things('cake','cabin');
  await turns.settle(f.view([cake,cabin]));
  let ready=false;
  const first=turns.complete(f.view([cake])).then(ok=>{ready=ok});
  f.finish.get('cake')();
  await pause(1);
  assert.equal(ready,false);
  f.finish.get('cabin')();
  await first;
  assert.equal(ready,true);
  assert.deepEqual(f.drawn,['cake']);
});
test('old WebGL yields between objects even with a synchronous linker',async()=>{
  const f=fixture({cost:2});
  Object.assign(f.renderer.backend,{isWebGPUBackend:false,isWebGLBackend:true});
  const turns=shortTurns(f.renderer,()=>[]);
  const frame=f.view(f.things('camera','hull','window'));
  await turns.settle(frame,{ms:1});
  assert.equal(f.frames,3);
  assert.deepEqual(f.asked,[['camera',false],['hull',false],['window',false]]);
  assert.equal(await turns.complete(frame),true);
  assert.deepEqual(f.drawn.slice(-3),['camera','hull','window']);
  assert(!Object.hasOwn(f.renderer.backend,'createRenderPipeline'));
});
test('an unknown renderer keeps its ordinary path',()=>{
  assert.equal(shortTurns({},()=>[]),null);
  const f=fixture();f.renderer.backend.isWebGPUBackend=false;
  assert.equal(shortTurns(f.renderer,()=>[]),null);
});
test('builders run straight through or give way between parts',async()=>{
  const log=[];
  function* parts(){for(let i=0;i<4;i++){log.push(i);const end=performance.now()+3;while(performance.now()<end);yield}return 'built'}
  assert.equal(atOnce(parts()),'built');
  const paused=[];
  let running=true;
  (async()=>{while(running){await rest();paused.push(log.length)}})();
  assert.equal(await inTurns(parts(),2),'built');
  running=false;
  assert.deepEqual(log,[0,1,2,3,0,1,2,3]);
  assert(paused.some(n=>n>4&&n<8),'other work ran between two parts');
});
test('a rest takes its place in line and never jumps the queue',async t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'scheduler');
  Object.defineProperty(globalThis,'scheduler',{configurable:true,
    value:{yield(){throw Error('returns ahead of the news that a shader is ready')}}});
  t.after(()=>old?Object.defineProperty(globalThis,'scheduler',old):delete globalThis.scheduler);
  const order=[];
  const first=rest().then(()=>order.push('first')),second=rest().then(()=>order.push('second'));
  Promise.resolve().then(()=>{}).then(()=>order.push('promises'));
  await Promise.all([first,second]);
  assert.deepEqual(order,['promises','first','second']);
});

test('instant skip needs the street and fork, while unseen samples can finish later',async()=>{
  const f=fixture(),promoted=[],steps=[];
  const [street,fork,roll,party]=f.things('street','fork','roll','party');
  for(const o of [street,fork,roll,party])o.pipeline.fragmentProgram=o.name;
  f.renderer.backend.get=name=>({module:{module:name}});
  const turns=shortTurns(f.renderer,()=>f.lights,{prefer:set=>promoted.push([...set].sort())});
  await turns.settle(f.view([street,fork,roll]),{background:new Set([roll])});
  await turns.settle(f.view([party]));
  let ready=false;
  const done=turns.complete(f.view([party]),{progress:n=>steps.push(n)}).then(()=>{ready=true});
  assert.deepEqual(promoted,[['fork','party','street']]);
  f.finish.get('party')();f.finish.get('street')();await pause(1);
  assert.equal(ready,false);
  f.finish.get('fork')();await done;
  assert(ready);assert(!roll.pipeline.ready);
  assert.deepEqual(steps,[1/3,2/3,1]);
  f.finish.get('roll')();turns.done();
});
