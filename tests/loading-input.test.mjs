import test from 'node:test';
import assert from 'node:assert/strict';
import {lockLoadingInput,dismissOpening,watchStartup,finishUploads} from '../src/loading-input.js';

function setup(){
  const target=new EventTarget();
  const release=lockLoadingInput(target),seen=[];
  function send(type,props={}){
    const e=Object.assign(new Event(type,{cancelable:true}),props);
    target.dispatchEvent(e);
    return e;
  }
  for(const name of ['keydown','keyup','pointerdown','pointerup','pointermove','pointercancel',
    'mousemove','wheel','click','beforeinput','paste','submit','change','resize','blur']){
    target.addEventListener(name,e=>seen.push(e.code||e.type));
  }
  return {send,seen,release,target};
}

test('startup ignores every play shortcut, toolbar activation and form action',()=>{
  const {send,seen,release}=setup();
  for(const code of ['KeyF','KeyP','KeyG','KeyB','KeyU','KeyQ','KeyM','KeyZ','KeyH','KeyC',
    'KeyW','Digit2','Numpad3','ArrowLeft','Escape','Enter','Tab','Space']){
    send('keydown',{code});send('keyup',{code});
  }
  assert(send('click',{detail:0}).defaultPrevented);
  assert(send('submit').defaultPrevented);
  assert(send('beforeinput').defaultPrevented);
  for(const name of ['paste','change','mousemove','wheel','resize'])send(name);
  assert.deepEqual(seen,['resize']);
  release();
  send('keydown',{code:'KeyF'});send('click',{detail:0});send('wheel');
  assert.deepEqual(seen,['resize','KeyF','click','wheel']);
});

test('a held movement key or tool shortcut cannot leak through the title or into play',()=>{
  const {send,seen,release}=setup();
  for(const code of ['KeyW','KeyF','Space'])send('keydown',{code});
  release();
  for(const code of ['KeyW','KeyF','Space'])send('keydown',{code,repeat:true});
  send('keydown',{code:'KeyB'});
  send('keyup',{code:'KeyW'});send('keyup',{code:'Space'});
  // A browser can lose a keyup while focus moves to another application.
  send('keydown',{code:'KeyF',repeat:false});
  send('keydown',{code:'KeyW'});
  assert.deepEqual(seen,['KeyB','KeyF','KeyW']);
});

test('touches held across readiness cannot eat, drag, or click the newly revealed button',async()=>{
  const {send,seen,release}=setup();
  for(const pointerId of [1,2])send('pointerdown',{pointerId,pointerType:'touch',button:0});
  release();
  send('pointercancel',{pointerId:2});
  send('pointermove',{pointerId:1});
  send('pointerup',{pointerId:1});
  assert(send('click',{pointerId:1,detail:1}).defaultPrevented);
  assert.deepEqual(seen,[]);
  await new Promise(resolve=>setTimeout(resolve,1));
  send('pointerdown',{pointerId:1,button:0});send('pointerup',{pointerId:1});send('click',{detail:1});
  assert.deepEqual(seen,['pointerdown','pointerup','click']);
});

test('browser zoom, reload and find retain their defaults, with normal input after blur',()=>{
  const {send,seen,release}=setup();
  for(const props of [{code:'KeyF',ctrlKey:true},{code:'KeyR',metaKey:true},{code:'Tab',ctrlKey:true},{code:'F5'}]){
    assert(!send('keydown',props).defaultPrevented);
  }
  assert(!send('wheel',{ctrlKey:true}).defaultPrevented);
  send('blur');release();
  send('keydown',{code:'KeyF'});
  assert.deepEqual(seen,['blur','KeyF']);
});

test('input stays locked until the actual overlay transition ends, even on cancellation',async()=>{
  for(const cancel of [false,true]){
    const {send,seen,release}=setup();
    let end;
    const promise=new Promise((resolve,reject)=>{end=cancel?()=>reject(new Error('transition interrupted')):resolve});
    let removed=false;
    const opening={
      classList:{add:name=>assert.equal(name,'out')},
      getAnimations:()=>[{transitionProperty:'opacity',finished:promise}],
      remove:()=>{removed=true}
    };
    const ready=dismissOpening(opening,false).then(release);
    send('keydown',{code:'KeyF'});send('keyup',{code:'KeyF'});
    assert.equal(removed,false);assert.deepEqual(seen,[]);
    end();
    await ready;
    assert(removed);send('keydown',{code:'KeyF'});assert.deepEqual(seen,['KeyF']);
  }
  let removed=false;
  await dismissOpening({remove:()=>{removed=true}},true);
  assert(removed);
});

test('mobile startup can present an ordered frame when the completion callback never arrives',{timeout:1500},async()=>{
  await finishUploads({onSubmittedWorkDone:()=>new Promise(()=>{})},true,5);
  await assert.rejects(finishUploads({onSubmittedWorkDone:()=>Promise.reject(Error('GPU lost'))},true),/GPU lost/);
  let done=false,release;
  const desktop=finishUploads({onSubmittedWorkDone:()=>new Promise(r=>{release=r})},false,1).then(()=>done=true);
  await new Promise(r=>setTimeout(r,10));assert(!done);
  release();await desktop;assert(done);
});

test('a manual startup retry disappears on progress and never appears in a hidden tab',t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const doc=new EventTarget(),shown=[];
  function visibility(hidden){doc.hidden=hidden;doc.dispatchEvent(new Event('visibilitychange'))}
  const monitor=watchStartup(flag=>shown.push(flag),doc);
  t.mock.timers.tick(11900);monitor.pulse();t.mock.timers.tick(11900);
  assert.deepEqual(shown,[]);
  visibility(true);t.mock.timers.tick(30000);assert.deepEqual(shown,[]);
  visibility(false);t.mock.timers.tick(12000);assert.deepEqual(shown,[true]);
  monitor.pulse();assert.deepEqual(shown,[true,false]);
  t.mock.timers.tick(12000);monitor.stop();monitor.pulse();visibility(false);t.mock.timers.tick(30000);
  assert.deepEqual(shown,[true,false,true,false]);
});
