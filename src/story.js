import {championshipFX} from './champ-foley.js';
import {prize} from './champ-audio.js';
import {decodeBytes} from './decode-bytes.js';
import {response} from './pressure.js';
import {fade} from './scalar.js';
import {takes} from './story-takes.js';
import {travelMusic} from './play-score.js';
import {music} from './party-music.js';
import {championshipVoices as mic} from './alien-dialogue.js';
import {glow,aboard,back,stand,filmLength,hatLands} from './film-timing.js';
import {lines,voiceAt} from './party-lines.js';

// Dialogue and room tone share the camera clock. No line can leak past a
// skip or be counted again when a saved game restores an old bite.
const rate=24000;
const memory=new Map();
function decode(encoded){
  if(typeof encoded==='function')encoded=encoded();
  const pcm=decodeBytes(encoded);
  const v=new DataView(pcm.buffer,pcm.byteOffset,pcm.byteLength);
  const data=new Float32Array(pcm.byteLength/2);
  for(let i=0;i<data.length;i++)data[i]=v.getInt16(2*i,true)/32768;
  return data;
}
function samples(name){
  if(!memory.has(name))memory.set(name,decode(takes[name]));
  return memory.get(name);
}
// Cut the party score when the beam sweeps across the table.
// Keep the score low below the engine. Leave both punchlines dry.
export const scoreCuts=[
  [0,'score',.86,glow+.28,0],[aboard+.1,'score',.138,7.82,29.17],[stand-.04,'score',1,4.42,37.58]
];
const recording={
  opening:[
    ...scoreCuts,[.37,'party',.86],[4.42,'garden',.07,8.97],
    [glow-.08,'change',.96],[10.84,'tractor',.89],
    [aboard,'hold',.94],[aboard+3.86,'hold',.91],[aboard+7.71,'hold',1],
    [27.04,'shutters',.98],
    [9.914,'fabric',.664,1.65,.48], [10.294,'tap',.19],[hatLands-.214,'paper',.74],[voiceAt.gulp,'gulp',.84],
    [12.96,'inhale',.88],[13.22,'rush',.74],[19.13,'scanner',.58],
    [19.34,'reveal',.48,5.33],[back-.6,'returnBeam',.85],[back+.56,'garden',.115,filmLength-back-.56],
    [voiceAt.cheer,'cheer',.63],[voiceAt.laugh,'laugh',.39],[back-.62,'startle',.47],
    [back+.396,'landing',.91],[back+1.019,'winded',.83],
    ...lines.map(([id,t,gain])=>[t,id,gain])
  ],
  ending:[[0,'fanfare',1],[mic.host,'host',.98],[mic.earth,'earth',.91],[mic.waiter,'waiter',1.04]]
};
export const dialogue={
  opening:lines.map(([id,t,gain,start,end,words])=>[start,end,words]),
  ending:[
    [18.41,23.55,'For the first time in the history of the Universe Eating Championship…'],
    [23.85,27.40,'Somebody finished the Earth!'],
    [37.84,39.72,'Room for dessert?']
  ]
};
const beat={bit:{key:'velvet',amount:.79,tag:{kind:'china'}},perks:{tempo:1},radius:.042,
  reaction:{...response('dessert','velvet'),impact:.88,depth:.017,load:.75,traction:.57,recoil:.115}};
const marks={
  opening:[],
  ending:[[2.23,'china']]};
function caption(className='cakeDialogue'){
  const plate=document.createElement('div');
  plate.className=className;
  plate.role='status';
  plate.setAttribute('aria-live','polite');
  plate.setAttribute('aria-atomic','true');
  const ink=document.createElement('span');
  plate.append(ink);document.body.append(plate);
  let text='';
  function show(row,t){
    const words=row?.[2]||'';
    if(words!==text){
      text=words;ink.textContent=words;
      plate.hidden=!words;
    }
    if(row)plate.style.opacity=String(fade(row[0],row[0]+.085,t)*fade(row[1],row[1]-.093,t));
  }
  return {show,remove:()=>plate.remove(),plate};
}

// The player stays dead center. The guests are just off each shoulder.
// The hat lands and its new owner answers on the left.
const seat={hello:.24,cheer:-.28,dig:-.22,laugh:.26,car:-.37,paper:-.21,gulp:-.18,right:.075,job:.093,threat:.059,birthday:-.14};
function cue(sound,[at,key,volume,length,offset=0],score){
  // The stereo score lives only for the scene, follows the same clock
  // as the actors and is released on Skip with the rest of the set.
  const planes=key==='score'?score.map(p=>p.subarray(Math.round(offset*rate),Math.round((offset+length)*rate))):prize[key]?.map(decode)??[samples(key)];
  const duration=Math.min(planes[0].length/rate,length??Infinity);
  let clip,stem,volumeNode,started;
  function close(){
    if(!stem)return;
    const n=stem.context.currentTime;
    volumeNode.gain.cancelScheduledValues(n);
    volumeNode.gain.setTargetAtTime(0,n,.004);
    stem.stop(n+.026);
    stem=volumeNode=null;
  }
  function sync(t){
    const age=t-at;
    const ctx=sound?.context;
    if(!ctx||!sound.output||document.hidden||sound.muted||age<0||age>=duration){
      if(stem)close();return;
    }
    const now=ctx.currentTime;
    if(stem){
      if(Math.abs(now-started-age)<.23||key==='garden')return;
      close();
    }
    if(duration-age<.035)return;
    if(!clip){
      clip=ctx.createBuffer(planes.length,planes[0].length,rate);
      planes.forEach((plane,i)=>clip.copyToChannel(plane,i));
    }
    stem=ctx.createBufferSource();stem.buffer=clip;
    volumeNode=ctx.createGain();
    stem.connect(volumeNode);
    if(seat[key]&&ctx.createStereoPanner){
      const pan=ctx.createStereoPanner();
      pan.pan.value=seat[key];
      volumeNode.connect(pan).connect(sound.output);
    }else volumeNode.connect(sound.output);
    const g=volumeNode.gain,rest=duration-age,room=key==='garden';
    g.setValueAtTime(0,now);
    g.linearRampToValueAtTime(volume,now+Math.min(rest*.34,room?.36:offset?.17:.012));
    g.setValueAtTime(volume,now+rest-Math.min(room?.535:key==='score'?.91:.024,rest*.42));
    g.linearRampToValueAtTime(0,now+rest);
    stem.start(now,age,rest);
    started=now-age;
  }
  return {sync,close};
}
export function storyTrack(scene,sound){
  const screen=caption(),effects=scene==='ending'?championshipFX(sound):null;
  const library=globalThis.__cakeLibrary,clips=[];
  // Usually ready before the first frame. On a slow connection late
  // cues join at the current film time and never restart a skipped film.
  if(library&&!library[scene])library.warm(scene);
  let previous=0,closed=false;
  function pause(){if(document.hidden)clips.forEach(c=>c.close())}
  document.addEventListener('visibilitychange',pause);
  function step(t){
    if(closed)return;
    effects?.step(t);
    if(!clips.length&&(!library||library[scene])){
      const score=scene==='opening'?music.map(decode):null;
      for(const entry of recording[scene])clips.push(cue(sound,entry,score));
    }
    for(const clip of clips)clip.sync(t);
    screen.show(dialogue[scene].find(([a,b])=>t>=a&&t<b),t);
    if(t-previous<.2)for(const [n,what] of marks[scene])if(previous<n&&n<=t){
      if(what==='light'||what==='out')sound?.wick?.(what==='light');
      else if(what==='slide')sound?.intro?.('lift');
      else if(what==='china'||what==='again')sound?.china?.(what==='again');
      else if(what==='touch')sound?.touch?.('dessert');
      else sound?.[what]?.(beat);
    }
    previous=t;
  }
  function stop(){
    if(closed)return;
    closed=true;
    effects?.stop();screen.remove();clips.forEach(c=>c.close());
    document.removeEventListener('visibilitychange',pause);
  }
  let previousInset;
  function frame(inset){
    if(previousInset===inset||closed)return;
    previousInset=inset;
    screen.plate.style.setProperty('--film-bar',(inset*100).toFixed(4)+'dvh');
  }
  return {step,stop,frame};
}

// Keep the air at the table audible on the street. Offset the left and
// right recordings so a stationary listener doesn't hear a repeating gust.
// Thin it out above the hills. There is no wind in the final close-up.
function outdoorAir(sound){
  let clip,bus,voices=[],last=0;
  function stop(){
    if(!bus)return;
    const now=bus.context.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setTargetAtTime(0,now,.019);
    for(const src of voices)src.stop(now+.125);
    voices=[];bus=null;last=0;
  }
  function follow(size){
    const ctx=sound?.context;
    const gain=.019*(1-fade(5,15,Math.log2(Math.max(1,size))));
    if(!ctx||!sound.output||sound.muted||gain<.0001){stop();return}
    if(!bus){
      if(!clip){
        const pcm=samples('outside');
        clip=ctx.createBuffer(1,pcm.length,rate);
        clip.copyToChannel(pcm,0);
      }
      bus=ctx.createGain();bus.gain.value=0;bus.connect(sound.output);
      for(const side of [-1,1]){
        const src=ctx.createBufferSource(),pan=ctx.createStereoPanner();
        src.buffer=clip;src.loop=true;
        src.playbackRate.value=side<0?.893:1.047;
        pan.pan.value=side*.72;
        src.connect(pan).connect(bus);
        src.start(ctx.currentTime,side<0?1.4:4.73);
        voices.push(src);
      }
    }
    if(Math.abs(gain-last)>.00003){
      bus.gain.setTargetAtTime(gain,ctx.currentTime,last?.39:.18);
      last=gain;
    }
  }
  return {follow,stop};
}

// Short asides play only when crossing a new size, never on loading.
const memories=[[2.7,'bike'],[680,'street'],[1930000,'almost']];
const thoughts={
  car:[[0,2.31,'Hey. That’s my car.']],
  bike:[[0,1.77,'Should’ve asked for a bike.']],
  street:[[0,2.46,'I can’t even see my street anymore.']],
  almost:[[0,2.799,'Okay. One more bite.'],[2.81,4.391,'Or a few million.']]
};

export function memoryAt(size,count){
  if(count<6)return 0;
  return memories.filter(([at])=>size>=at).length;
}
export function onTheWay({route,game,camera}){
  let history,seen=0,previous=0,queued=null,cool=0,firstCut=false;
  let current=null,screen=null,audio=null,time=0;
  const visited=new WeakMap(),air=outdoorAir(game.sound),musicBed=travelMusic(game.sound);
  function stop(){
    musicBed.stop();air.stop();audio?.close();screen?.remove();
    current=screen=audio=queued=null;firstCut=false;
  }
  function begin(){
    stop();
    const {events,size}=route.here;
    history=events;
    previous=events.length;
    seen=Math.max(visited.get(events)||0,memoryAt(size,previous));
    cool=0;
  }
  // Only a completed birthday gets a reaction. Switch it off on the
  // first successful removal, including when the player picks the ground.
  function landed(){
    firstCut=history===route.here.events&&!history.length;
  }
  function pause(){
    musicBed.pause();air.stop();
    if(screen)screen.plate.hidden=true;
    audio?.close();
  }
  function step(dt){
    const {events,size,ratio}=route.here;
    // A full checkpoint replacement may add thousands of past bites.
    // Neither a restore nor an undo is a new reason for a line to play.
    if(events!==history){begin();return}
    if(ratio>=1){stop();return}
    if(firstCut){
      const b=game.active;
      if(b?.torn){
        const tag=b.sourceTag;
        if(tag?.kind==='car'&&tag.plate==='EJX 624'&&!events.length&&
           (!globalThis.__cakeLibrary||globalThis.__cakeLibrary.opening)){
          queued='car';
          cool=.14;
        }
        firstCut=false;
      }else if(events.length)firstCut=false;
    }
    if(events.length>previous){
      const next=memoryAt(size,events.length);
      if(next>seen){
        seen=next;
        queued=memories[next-1][1];
        cool=Math.max(cool,.83);
        visited.set(history,seen);
      }
    }
    if(events.length<previous&&queued)queued=null;
    previous=events.length;
    if(game.ui.open||document.hidden){pause();return}
    air.follow(size);
    cool=Math.max(0,cool-dt);
    if(queued&&!current&&!cool){
      current=thoughts[queued];
      screen=caption('streetDialogue');
      audio=cue(game.sound,[.043,queued,queued==='car'?.85:.77]);
      queued=null;time=0;
    }
    musicBed.step(dt,size,camera?.position,!!current);
    if(!current)return;
    time+=dt;
    if(time>=current.at(-1)[1]){
      audio.close();screen.remove();
      audio=screen=current=null;cool=5;
      return;
    }
    screen.plate.hidden=false;
    screen.show(current.find(([a,b])=>time>=a&&time<b),time);
    audio.sync(time);
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  return {begin,landed,stop,step};
}
