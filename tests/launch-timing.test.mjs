import test from 'node:test';
import assert from 'node:assert/strict';
import {launchTiming} from '../src/launch-timing.js';

test('file load, save, GPU and menu are counted once and user thinking time is excluded',async()=>{
  let now=380;
  const t=launchTiming(()=>now);
  t.mark('Open file');
  now+=2510;t.mark('Build world');
  t.object(7100,true);
  t.object(9000,false);
  now+=78880;t.mark('Restore cuts');
  now+=3180;t.mark('Draw first frames');
  now+=140;t.unlock();
  assert.equal(t.ready,85090);
  assert.equal(t.phases.reduce((n,p)=>n+p[1],0),t.ready);
  assert.equal(t.objects.ms,16100);
  assert.equal(t.objects.reused,1);
  assert.equal(t.sampling,false);
  now+=50000;t.begin();
  let finish;
  now+=11;t.frame({onSubmittedWorkDone:()=>new Promise(resolve=>{finish=resolve})});
  now+=9;finish();await Promise.resolve();
  assert.equal(t.first,20);
  for(let i=0;i<60;i++){now+=i===10?44:16;t.frame()}
  assert.equal(t.longest,44);
  t.begin();
  assert.equal(t.sampling,false);
  assert.equal(t.ready,85090);
});
test('a background or paused session never supplies a misleading frame gap',()=>{
  const t=launchTiming();
  t.unlock();t.begin();t.frame();t.interrupt();
  assert.equal(t.longest,undefined);
  assert.equal(t.sampling,false);
});
