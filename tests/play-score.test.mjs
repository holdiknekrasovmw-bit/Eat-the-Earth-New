import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {travelMusic,musicZone} from '../src/play-score.js';
import {scoreAudio} from '../src/score-audio.js';

const queue=()=>new Promise(resolve=>setImmediate(resolve));
const garden=x=>({x,z:0});
function silent(embedded=false){
  const starts=[],stops=[],levels=[];
  const ctx={state:'running',currentTime:0,decodeAudioData(){},
    createBufferSource(){return {context:ctx,connect:x=>x,start(at,offset){starts.push([this.buffer.key,offset,this])},stop(at){stops.push(at)}}},
    createGain(){return {gain:{cancelScheduledValues(){},setTargetAtTime(v){levels.push(v)}},connect:x=>x}}
  };
  const sound={context:ctx,output:{},muted:false};
  const music=travelMusic(sound,embedded?undefined:(_,key)=>({duration:55,key}));
  const run=async(t,s=1,x=0,talk=false)=>{
    ctx.currentTime+=t;
    music.step(t,s,garden(x),talk);
    await queue();
  };
  return {music,run,ctx,sound,starts,stops,levels};
}

test('music follows size or walking, with a buffer at the edge of town',()=>{
  assert.deepEqual([1,3.75,9.65,65,9500].map(s=>musicZone(s)),[0,1,2,3,4]);
  assert.equal(musicZone(1,garden(158)),2);
  assert.equal(musicZone(1,garden(127),2),2);
  assert.equal(musicZone(1,garden(124),2),0);
  assert.equal(musicZone(1,garden(3000)),3);
  assert.equal(musicZone(1,garden(160000)),4);
});

test('the five regions play all nine embedded cues one at a time, with a rest after each',async()=>{
  const names=new Map(Object.entries(scoreAudio).map(([key,data])=>[data,key]));
  const heard=new Set();
  for(const [size,first,count] of [[1,'lane',3],[4,'roofs',4],[10,'falls',4],[70,'summit',4],[9600,'orbit',4]]){
    const {run,ctx,starts}=silent(true);
    let decoded=0;
    ctx.decodeAudioData=bytes=>{
      decoded++;
      return {key:names.get(Buffer.from(bytes).toString('base64')),duration:55};
    };
    await run(.5,size);
    for(let i=0;i<count;i++){
      await run(.01,size);
      assert.equal(starts.length,i+1);
      const [key,,source]=starts[i];
      assert(key);
      heard.add(key);
      if(!i)assert.equal(key,first);
      else assert.notEqual(key,starts[i-1][0]);
      await run(55,size);
      source.onended();
      await run(6,size);
      assert.equal(decoded,i+1);
      await run(13,size);
    }
    assert.equal(new Set(starts.map(([key])=>key)).size,count);
  }
  assert.equal(heard.size,9);
  assert.deepEqual(heard,new Set(Object.keys(scoreAudio)));
});

test('the discovery sound and speech duck music, and a paused cue resumes in place',async()=>{
  const {run,ctx,sound,starts,stops,levels}=silent();
  await run(.52);await run(.01);
  assert.equal(starts[0][0],'lane');
  const normal=levels.at(-1);
  sound.glintUntil=ctx.currentTime+.65;
  await run(.1);assert.equal(levels.at(-1),normal*.53);
  await run(.1,1,0,true);assert.equal(levels.at(-1),normal*.24);
  await run(4);assert.equal(levels.at(-1),normal);
  sound.muted=true;await run(.01);assert.equal(stops.length,1);
  await run(30);assert.equal(starts.length,1);
  sound.muted=false;await run(.01);
  assert.equal(starts[1][0],'lane');
  assert(Math.abs(starts[1][1]-4.19)<.001);
});

test('a brief detour does not interrupt a cue, a real change fades, and exit cancels pending audio',async()=>{
  const {music,run,starts,stops}=silent();
  await run(.52);await run(.01);
  await run(.65,1,200);await run(.56);
  assert.equal(stops.length,0);
  for(let i=0;i<24;i++)await run(.1,1,200);
  assert.equal(stops.length,1);
  assert.deepEqual(starts.map(a=>a[0]),['lane','falls']);
  music.stop();music.step(1,9500);music.stop();await queue();
  await run(.06);
  assert.equal(starts.length,2);
});
