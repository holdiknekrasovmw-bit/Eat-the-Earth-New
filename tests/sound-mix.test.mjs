import test from 'node:test';
import assert from 'node:assert/strict';
import {soundMix,listenForClicks} from '../src/sound-mix.js';

function rig(t,state='running'){
  const started=[],stopped=[],doc=new EventTarget();
  doc.hidden=false;
  class Audio extends EventTarget{
    state=state;
    currentTime=0;
    resume(){return Promise.resolve()}
    createGain(){
      return {gain:{setTargetAtTime(value){this.value=value}},connect(){}};
    }
    createBuffer(_,size){
      const samples=new Float32Array(size);
      return {getChannelData:()=>samples};
    }
    createBufferSource(){
      return {connect:next=>next,start(){started.push(this)},stop(){stopped.push(this)}};
    }
    async decodeAudioData(){return {duration:36}}
  }
  const original=globalThis.AudioContext;
  globalThis.AudioContext=Audio;
  t.after(()=>{
    if(!original)delete globalThis.AudioContext;
    else globalThis.AudioContext=original;
  });
  let finish,loads=0;
  const song=new Promise(r=>{finish=()=>r('AA==')});
  const mix=soundMix(()=>{loads++;return song},doc);
  listenForClicks(mix,doc);
  mix.wake(true);
  const settle=()=>new Promise(r=>setImmediate(r));
  return {doc,mix,started,stopped,finish,settle,get loads(){return loads}};
}

test('an early Play never starts a late title decode over the film',async t=>{
  const r=rig(t),{mix,doc,started,stopped}=r;
  mix.title(true);await r.settle();assert.equal(r.loads,1);
  mix.title(false);r.finish();await r.settle();
  assert.equal(started.length,0);
  mix.title(true);mix.title(true);mix.wake();
  assert.equal(started.length,1);assert(started[0].loop);
  doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));
  assert.deepEqual(stopped,started);
  mix.toggle();
  doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));
  mix.press();assert.equal(started.length,1);
  mix.toggle();assert.equal(started.length,2);
  mix.title(false);assert.deepEqual(stopped,started);
  assert.equal(r.loads,1);
});

test('a locked audio device drops stale clicks and reuses two quiet tap buffers',t=>{
  const {mix,started}=rig(t,'suspended');
  mix.press();mix.press(true);
  assert.equal(started.length,0);
  mix.context.state='running';mix.context.dispatchEvent(new Event('statechange'));
  assert.equal(started.length,1);
  mix.press();mix.press(true);
  assert.notEqual(started[0].buffer,started[1].buffer);
  assert.equal(started[0].buffer,started[2].buffer);
  for(const note of started){
    const pcm=note.buffer.getChannelData(0);
    const peak=Math.max(...pcm.map(Math.abs));
    assert(peak>.015&&peak<.04);
    assert.equal(Math.abs(pcm[0])+Math.abs(pcm.at(-1)),0);
  }
});

test('right clicks and touch taps fire once, pointer drags and cancels stay silent',t=>{
  const {doc,started}=rig(t);
  function dispatch(type,properties){
    doc.dispatchEvent(Object.assign(new Event(type),properties));
  }
  dispatch('pointerdown',{button:2,pointerType:'mouse'});
  dispatch('contextmenu',{button:2});dispatch('auxclick',{button:2});
  assert.equal(started.length,1);
  const finger={isPrimary:true,pointerType:'touch',pointerId:4,clientX:100,clientY:20};
  dispatch('pointerdown',finger);dispatch('pointerup',{...finger,clientX:128});
  dispatch('pointerdown',finger);dispatch('pointercancel',finger);dispatch('pointerup',finger);
  assert.equal(started.length,1);
  dispatch('pointerdown',finger);dispatch('pointerup',finger);dispatch('click',{...finger,detail:1});
  assert.equal(started.length,2);
});
