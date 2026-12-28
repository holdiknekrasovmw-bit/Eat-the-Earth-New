import {decodeBytes} from './decode-bytes.js';
import {scoreAudio} from './score-audio.js';

// Let each place have a new opening and borrow a few related cues from
// the way there. The small rests between pieces leave space for the street.
const sets=[
  ['lane','porch','roofs'],
  ['roofs','porch','orchard','lane'],
  ['falls','orchard','roofs','summit'],
  ['summit','coast','falls','orchard'],
  ['orbit','blue','coast','summit']
];
const level=.123;
export function musicZone(size,eye,previous=-1){
  const distance=eye?Math.hypot(eye.x,eye.z):0;
  // Distance lets a small player reach the valley on foot. Keep a margin
  // around its edge so crossing a driveway cannot alternate the score.
  if(size>=9500||distance>150000)return 4;
  if(size>=65||distance>2050)return 3;
  if(size>=9.65||distance>(previous===2?125:157))return 2;
  return size>=3.75?1:0;
}

async function load(context,key){
  const clip=scoreAudio[key];
  if(clip.startsWith('assets/')){
    const response=await fetch(clip,{cache:'force-cache'});
    if(!response.ok)throw Error('Music unavailable');
    return context.decodeAudioData(await response.arrayBuffer());
  }
  return context.decodeAudioData(decodeBytes(clip).buffer);
}

// Only the audible track needs a decoded buffer. A pause retains the
// position in the phrase. After an exit, stale decodes cannot start audio.
export function travelMusic(sound,decode=load){
  let zone=-1,candidate=-1,changed=0,voice=null,next=null,serial=0;
  let gap=0,rest=0,last='',request=null,turn=0,song=null;
  let paused=true;
  function fade(seconds,hold=false){
    if(!voice)return;
    const {source,gain,start,offset,buffer,key}=voice;
    const now=source.context.currentTime;
    if(hold)next={buffer,key,offset:offset+Math.max(0,now-start)};
    source.onended=null;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0,now,seconds/6);
    source.stop(now+seconds);
    voice=null;
  }
  function pause(){
    if(paused)return;
    paused=true;
    fade(.108,true);
  }
  function stop(){
    fade(.23);paused=true;serial++;request=null;
    zone=candidate=-1;changed=gap=turn=rest=0;
    next=song=null;last='';
  }
  function prepare(ctx,key){
    const id=++serial;
    request=key;
    Promise.resolve().then(()=>decode(ctx,key)).then(buffer=>{
      if(id!==serial)return;
      next={key,offset:0,buffer};request=null;
    }).catch(()=>{
      if(id!==serial)return;
      request=null;gap=30;
    });
  }
  function begin(ctx){
    const {key,buffer,offset}=next;
    next=null;
    if(buffer.duration-offset<.12){gap=2;return}
    const source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=buffer;
    source.connect(gain).connect(sound.output);
    const start=ctx.currentTime+.02;
    gain.gain.value=0;
    source.onended=()=>{
      if(voice?.source!==source)return;
      voice=null;
      gap=[12,7,18,9][rest++%4];
    };
    voice={source,gain,start,offset,buffer,key,mix:-1};
    last=key;
    source.start(start,offset);
  }
  function step(dt,size,eye,talking=false){
    const ctx=sound?.context;
    if(!ctx||!sound.output||sound.muted||ctx.state!=='running'||!ctx.decodeAudioData){
      pause();return;
    }
    paused=false;
    const desired=musicZone(size,eye,zone);
    if(candidate!==desired){candidate=desired;changed=0}
    changed+=dt;
    if(zone<0||desired!==zone&&changed>.95){
      const first=zone<0;
      zone=desired;turn=0;
      serial++;request=null;next=null;
      fade(2.1);gap=first?.47:1.13;
    }
    gap=Math.max(0,gap-dt);
    if(!voice&&!gap){
      if(next)begin(ctx);
      else if(!request){
        const choices=sets[zone];
        do {song=choices[turn++%choices.length]}while(song===last);
        prepare(ctx,song);
      }
    }
    if(!voice)return;
    const strength=talking?.24:ctx.currentTime<sound.glintUntil?.53:1;
    if(strength!==voice.mix){
      const k=voice.mix<0?.21:strength<voice.mix?.034:.38;
      voice.gain.gain.setTargetAtTime(level*strength,ctx.currentTime,k);
      voice.mix=strength;
    }
  }
  return {step,pause,stop};
}
