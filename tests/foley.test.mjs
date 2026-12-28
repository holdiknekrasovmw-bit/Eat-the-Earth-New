import test from 'node:test';
import assert from 'node:assert/strict';
import {sounds} from '../src/neighbor-sound.js';
import {motion} from '../src/neighbor-motion.js';
import {pickupAt,pickupSeconds,sampleSpot} from '../src/neighbor-sample.js';

// Observe the animation markers without creating a hardware audio context.
function observe(id){
  const actor={look:{id},tool:{fork:{item:{id:'dessert'}}},limbs:[]};
  const spot=sampleSpot(id),events=[],{audio,frame}=sounds();
  let point,time,muted=false;
  Object.defineProperties(audio,{context:{value:{}},muted:{get:()=>muted}});
  for(const name of ['touch','pierce','cut','tear','chew','withdraw','swallow']){
    audio[name]=()=>events.push({name,time,point});
  }
  function play(t,quiet=false){
    time=t;muted=quiet;
    const u=Math.min(t/pickupSeconds,1);
    point=pickupAt(spot,u);
    const chew=Math.min(1,.144*u+Math.max(0,t-pickupSeconds)/motion[id].action);
    frame(actor,chew,false,point);
  }
  return {play,events};
}

test('a mailbox bite sounds once per contact, independently of frame rate and duplicate draws',()=>{
  for(const id of Object.keys(motion))for(const fps of [15,30,60,120]){
    const {play,events}=observe(id);
    for(let i=0;i<5*fps;i++){
      play(i/fps);
      play(i/fps);
    }
    assert.deepEqual(events.map(e=>e.name),['touch','pierce','cut','tear','chew','withdraw','swallow']);
    const {time,point}=events[0],{n,point:center}=point.spot;
    const preceding=pickupAt(point.spot,(time-1/fps)/pickupSeconds);
    assert(preceding.target.sub(center).dot(n)>0);
    assert(point.target.sub(center).dot(n)<=0);
    assert(events[2].point.cut);
  }
});

test('muting, unmuting and seeking never queue missed chewing sounds',()=>{
  const {play,events}=observe('dot');
  for(let i=0;i<=300;i++)play(i/60,true);
  play(5);play(0);play(4.6);play(4.61);
  assert.equal(events.length,0);
});
