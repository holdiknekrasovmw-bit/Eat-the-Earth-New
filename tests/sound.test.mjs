import test from 'node:test';
import assert from 'node:assert/strict';
import {foleyBank} from '../src/foley.js';
import {takes} from '../src/story-takes.js';
import {music} from '../src/party-music.js';
import {filmLength} from '../src/film-timing.js';
import {lines,greetLeft,voiceAt} from '../src/party-lines.js';
import {prize} from '../src/champ-audio.js';
import {dialogue,scoreCuts} from '../src/story.js';

function context(){
  return {createBuffer(channels,n,rate){
    assert.equal(channels,1);
    assert.equal(rate,24000);
    const samples=new Float32Array(n);
    return {getChannelData(ch){assert.equal(ch,0);return samples}};
  }};
}

test('short effects decode once per audio context and start and end in silence',()=>{
  const ctx=context(),bank=foleyBank(ctx);
  assert.equal(foleyBank(ctx),bank);
  assert.notEqual(foleyBank(context()),bank);
  for(const id of ['shoe0','sleeve','fork','jaws','bowl','skin','icing','lift','soft','quiet','ring','chink']){
    assert(bank[id],id);
  }
  for(const [name,sound] of Object.entries(bank)){
    const x=sound.getChannelData(0);
    assert(x.length>1000&&x.length<12000,name);
    assert.equal(x[0],0,name);
    assert.equal(x.at(-1),0,name);
    let power=0,bias=0;
    for(const sample of x){
      assert(Math.abs(sample)<.96,name);
      power+=sample*sample;
      bias+=sample;
    }
    const rms=Math.sqrt(power/x.length);
    assert(rms>.02&&rms<.15,name);
    assert(Math.abs(bias/x.length)<.001,name);
  }
});

test('each spoken line fits its caption and leaves room for the porcelain taps',()=>{
  const speech={opening:lines.map(([id,t])=>[id,t]),
    ending:[['host',18.49],['earth',23.96],['waiter',37.92]]};
  const secondGuest=Buffer.from(takes.cheer,'base64');
  assert(secondGuest.length>24000);
  assert(voiceAt.hello+greetLeft+secondGuest.length/48000<=dialogue.opening[0][1]);
  for(const [part,slots] of Object.entries(speech)){
    assert.equal(dialogue[part].length,slots.length);
    for(const [i,[name,start]] of slots.entries()){
      const pcm=Buffer.from(part==='ending'?prize[name][0]:takes[name],'base64');
      const [show,hide]=dialogue[part][i];
      assert(pcm.length>24000&&pcm.length%2===0);
      const end=start+pcm.length/48000;
      assert(start>=show&&end<=hide,name);
      if(part==='ending')assert(end<37.2||start>=37.9&&end<40.65);
    }
  }
});


test('the stereo opening score fits the film and leaves the landing quiet',()=>{
  assert.equal(music.length,2);
  assert(music[0]!==music[1]);
  for(const plane of music){
    const pcm=Buffer.from(plane,'base64');
    const rate=24000;
    const total=pcm.length/2/rate;
    for(const [t,,gain,duration,offset] of scoreCuts){
      assert(offset>=0&&offset+duration<=total+1e-7&&gain>0);
      assert(t+duration<=filmLength+.00001);
      assert(t+duration<voiceAt.threat||t>voiceAt.birthday+1.7);
    }
    assert(Math.abs(scoreCuts.at(-1)[0]+scoreCuts.at(-1)[3]-filmLength)<1e-7);
    assert(scoreCuts.at(-1)[0]>=voiceAt.what+Buffer.from(takes.what,'base64').length/48000);
    assert.equal(pcm.readInt16LE(0),0);
    assert.equal(pcm.readInt16LE(pcm.length-2),0);
    function rms(from,to){
      const lo=Math.round(from*rate),hi=Math.round(to*rate);
      let total=0;
      for(let n=lo;n<hi;n++){
        const y=pcm.readInt16LE(n*2)/32768;
        assert(Math.abs(y)<.94);
        total+=y*y;
      }
      return Math.sqrt(total/(hi-lo));
    }
    assert(rms(0,total)>.01);
    assert(rms(12.97,13.84)<rms(7.5,10)*.16);
    assert(rms(34.32,35.18)>rms(12.97,13.84)*10);
  }
});
