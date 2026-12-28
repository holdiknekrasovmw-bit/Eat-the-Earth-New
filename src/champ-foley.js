import {fade,rng} from './scalar.js';

// Mix against the voices and score here. All effects share the game's mute.
const level=1;
const rate=22050,tau=2*Math.PI;

// Paint each cue into a finite stereo buffer. Each has its own seed so a
// seek, a muted frame or a different capture rate cannot change the take.
function prepare(ctx,seconds,seed,paint){
  const buffer=ctx.createBuffer(2,Math.round(rate*seconds),rate);
  const left=buffer.getChannelData(0),right=buffer.getChannelData(1),r=rng(seed);
  const noise=rng(seed+17),jobs=[];
  // Chunk the longer effects so the crowd never costs an animation frame.
  function batch(n,run){
    for(let i=0;i<n;i+=8192)jobs.push(()=>run(i,Math.min(n,i+8192)));
  }
  function layer(at,duration,gain,pan,sample){
    const start=Math.round(at*rate),n=Math.round(duration*rate);
    const l=gain*Math.sqrt(1-pan),h=gain*Math.sqrt(1+pan);
    batch(Math.min(n,left.length-start),(a,b)=>{
      for(let i=a;i<b;i++){
        const v=sample(i/n,i/rate,i);
        left[start+i]+=v*l;right[start+i]+=v*h;
      }
    });
  }
  // A damped resonator driven by air or an irregular throat pulse.
  // Rotating both components keeps a sweep stable even at high resonance.
  function band(at,d,g,p,from,to,width,attack=.02,decay=3,drive){
    const k=Math.exp(-Math.PI*width/rate),input=Math.sqrt(1-k*k);
    let x=0,y=0,c=0,s=0;
    layer(at,d,g,p,(u,t,i)=>{
      if(!(i%32)){
        const a=tau*(from+(to-from)*u)/rate;
        c=k*Math.cos(a);s=k*Math.sin(a);
      }
      const next=c*x-s*y+input*(drive?drive[i]:noise()*2-1);
      y=s*x+c*y;x=next;
      return x*Math.min(1,u/attack,(1-u)*8)*Math.exp(-decay*u);
    });
  }
  function ring(at,d,g,p,from,to=from,decay=5){
    let phase=0;
    layer(at,d,g,p,(u,t)=>{
      phase+=tau/rate*(to+(from-to)*(1-u)**3);
      return Math.sin(phase)*Math.min(1,t*850,(1-u)*20)*Math.exp(-u*decay);
    });
  }
  function metal(at,g,p,hz,d){
    // The rim, bowl and handle vibrate independently after the hit.
    for(const [ratio,amp,time] of [[1,1,1],[1.011,.42,.82],[2.71,.43,.53],[4.14,.26,.34],[6.53,.13,.29]]){
      if(hz*ratio<9400)ring(at+r()*.002,d*time,g*amp,p,hz*ratio);
    }
    band(at,.046,g*.7,p,4210,1780,3110);
  }
  function thump(at,g,p){
    band(at,.059,g*.72,p,1310,510,1230);
    band(at+.008,.26,g*.45,p,260,89,123);
    ring(at,.24,g,p,137,56);
  }
  const envelope=paint({r,band,ring,metal,thump,layer},seconds);
  batch(left.length,(a,b)=>{
    for(let i=a;i<b;i++){
      const t=i/rate;
      const v=Math.min(1,t*1000,(seconds-t)*180)*(envelope?envelope(t):1);
      left[i]*=v;right[i]*=v;
    }
  });
  let index=0;
  return function draw(urgent){
    const until=urgent?Infinity:performance.now()+2;
    while(index<jobs.length){
      jobs[index++]();
      if(performance.now()>=until)return null;
    }
    jobs.length=0;
    return buffer;
  };
}

function gulp({r,band,ring}){
  band(0,.15,.086,0,510,1470,410,.38,1.7);
  ring(.034,.094,.071,0,234,477,2.4);
  ring(.112,.21,.127,0,404,82);
  band(.116,.22,.105,0,620,138,180);
  for(let i=0;i<7;i++)ring(r.range(.13,.26),.046,.023,0,r.range(281,710),r.range(720,1140));
}
function lights({thump,band,metal},banks){
  const positions=banks?[-.8,.74,-.39,.28,0]:[0];
  positions.forEach((p,i)=>{
    const t=i*.11,g=banks?.119:.09;
    thump(t,g,p);
    metal(t+.013,g*.36,p,394+i*47,.26);
    band(t+.027,.098,g*.54,p,3760,2860,2980);
    // The relay comes back from the far wall a fraction later.
    band(t+.12,.45,g*.24,-p,660,232,440,.06);
  });
}
function bleachers({band,ring,layer,r},d,award){
  for(const p of [-.72,.67]){
    for(const [f,width,g] of [[284,212,.043],[542,152,.049],[882,314,.037],[1740,765,.019],[3140,2060,.012]]){
      band(0,d,g,p,f,r.range(.81,1.17)*f,width,.008,0);
    }
  }
  // Hundreds of palms with different sizes, followed by the tiny
  // two-part clack and spring return of the photographers' shutters.
  for(let t=.09;t<d;t+=r.range(.004,.041)){
    const p=r.range(-.95,.95),f=r.range(865,2370),g=r.range(.009,.053);
    band(t,.074,g,p,f,f*.84,1060);
    band(t+.004,.031,g*.67,p,3600,2780,2420);
  }
  for(let t=.34;t<d-.15;t+=r.range(.4,1.07)){
    const p=r.range(-.82,.82);
    for(const k of [0,.061]){
      band(t+k,.039,.114,p,4200,1940,1790);
      ring(t+k,.044,.047,p,1330,714);
    }
    band(t+.074,.134,.043,p,820,2060,510,.1);
  }
  // Scattered voices bend up and break off at different heights.
  for(let t=.02;t<d;t+=r.range(.072,.24)){
    const p=r.range(-.91,.91),f=r.range(244,590),len=r.range(.37,1.09);
    const top=f*r.range(1.22,1.74),g=r.range(.021,.047);
    band(t,len,g,p,f,top,41,.38,1.28);
    band(t,len,g*.65,p,f*2,top*2,96,.29,1.72);
    if(r()<.18)band(t+.21,len*.65,.025,p,top*2.5,top*1.5,13,.29,1.3);
  }
  // A few nearer spectators whoop over the diffuse back rows.
  for(let t=.14;t<d-.25;t+=r.range(.31,.86)){
    const f=r.range(268,514),lift=r.range(.42,1.08),flutter=r.range(27,53);
    let phase=0;
    layer(t,r.range(.43,1.07),r.range(.018,.032),r.range(-.89,.89),(u,s)=>{
      const open=fade(0,.24,u)*fade(1,.39,u);
      phase+=tau*f/rate*(1+lift*open+.042*Math.sin(flutter*s));
      return open*(Math.sin(phase)+.37*Math.sin(2*phase)+.15*Math.sin(3*phase));
    });
  }
  // Keep the first reaction under the last words, then cut the entire
  // gallery together on the waiter's entrance.
  return t=>award
    ?(.19*fade(0,.4,t)+.81*fade(.58,1.27,t))*(.88+.12*Math.cos(t*2.4-3))*fade(d,d-.044,t)
    :fade(0,.41,t)*(.9+.1*Math.sin(t*2.57))*fade(d,d-1.37,t);
}
function belch({band,ring,r}){
  const d=1.148,pulses=new Float32Array(Math.round(d*rate));
  let phase=.75,jitter=1;
  for(let i=0;i<pulses.length;i++){
    const t=i/rate;
    const hz=68+41*fade(0,.17,t)-59*fade(.2,.99,t)+10*Math.sin(35*t)+3*Math.sin(72*t);
    phase+=hz*jitter/rate;
    if(phase>=1){phase--;jitter=r.range(.79,1.19)}
    const throat=Math.sin(tau*phase)*Math.exp(-phase*5);
    pulses[i]=(throat+.17*(r()-.5))*(.72+.28*Math.sin(tau*8.9*t));
  }
  band(0,d,.177,0,419,201,143,.11,.68,pulses);
  band(0,d,.149,0,1104,576,185,.13,.84,pulses);
  band(0,d,.079,0,2240,1360,401,.13,1.09,pulses);
  band(.03,d,.082,0,418,170,222,.14,1.32);
  for(let i=0;i<17;i++)ring(r.range(.014,1.03),r.range(.025,.08),.024,r.range(-.14,.14),r.range(190,416),r.range(370,886));
  band(1.07,.24,.061,0,741,241,309);
}
function flag({band,ring}){
  band(0,.26,.079,-.22,520,2360,1160,.44,1.16);
  for(const t of [.153,.23,.356,.518]){
    band(t,.093,.11-t*.14,-.29,2110,580,1670);
    band(t+.019,.121,.036,-.28,3280,2760,2470);
  }
  ring(.206,.092,.041,-.28,626,245);
}
function jump({thump,band,ring}){
  thump(0,.071,.25);
  band(0,.32,.083,.19,530,2270,930,.32,1.04);
  ring(.021,.209,.042,.18,129,414,2.5);
  thump(.425,.084,.09);
}
function trophy({metal,band,r}){
  metal(0,.058,0,835,1.34);
  for(let i=0;i<14;i++)metal(r.range(.012,.55),r.range(.007,.022),r.range(-.71,.71),r.range(1950,5220),r.range(.29,.77));
  band(.014,.65,.047,0,1650,5610,1760,.14,2.7);
}
function cloche({thump,metal,band}){
  thump(0,.128,.09);
  metal(.012,.087,.1,571,.674);
  metal(.089,.035,-.08,722,.421);
  band(.157,.19,.049,0,830,370,717,.04);
}
function cover({metal,band}){
  band(0,.36,.079,-.1,740,2650,608,.24,.79);
  band(.079,.273,.074,.22,4780,2060,2480,.29,.92);
  metal(.015,.034,-.1,566,.39);
  metal(.318,.054,.4,893,.45);
}
function sun({r,band},d){
  for(const p of [-.65,.61]){
    band(0,d,.072,p,81,55,67,.026,0);
    band(0,d,.042,p,203,127,138,.025,0);
    band(0,d,.024,p,686,390,515,.045,0);
  }
  for(let t=0;t<d;t+=r.range(.35,.78)){
    const p=r.range(-.8,.8);
    band(t,.97,.062,p,124,431,131,.26,1.6);
    band(t,.79,.036,p,1930,570,1145,.18,1.84);
  }
  for(let t=.1;t<d;t+=r.range(.02,.134))band(t,r.range(.018,.082),r.range(.012,.047),r.range(-.81,.81),3280,690,1530);
  return t=>fade(0,.195,t)*(.98-.35*fade(.5,2.1,t))*(1-.52*fade(4.21,5.32,t))*fade(d,d-.49,t);
}
function shades({ring,band}){
  for(const p of [-.26,.26]){
    const t=p<0?0:.058;
    band(t,.063,.143,p,3820,1290,1920);
    ring(t,.075,.084,p,1660,820);
    band(t+.011,.087,.099,p,830,390,661);
  }
}
function logo({thump,band,ring}){
  thump(0,.172,0);
  ring(.015,.458,.092,0,78,42);
  for(const p of [-.43,.43]){
    band(.007,.132,.061,p,2650,1080,2060);
    band(.063,.415,.062,p,561,124,284);
  }
}

const cues=[
  [1.12,.37,gulp],[2.7,.62,kit=>lights(kit,false)],[4.83,1.04,kit=>lights(kit,true)],
  [5.2,5,bleachers],[12,1.34,belch],[16.15,.67,flag],[17.8,.71,jump],
  [25.35,.75,({thump,metal})=>{
    thump(0,.139,0);metal(.009,.061,.06,535,.73);
    thump(.3,.046,.03);metal(.426,.031,.05,726,.25);
  }],
  [26,8.55,(kit,d)=>bleachers(kit,d,true)],[26.7,1.4,trophy],
  [37.2,.7,cloche],[40.65,.78,cover],[41.1,5.7,sun],[43.5,.17,shades],
  [46.5,.5,({metal})=>metal(0,.054,0,2286,.488)],[47.25,.5,logo]
];

export function championshipFX(sound){
  const prepared=new Map(),live=new Map(),doc=globalThis.document;
  let previous=0,closed=false;
  function cut(){
    for(const {src,gain} of live.values()){
      const now=src.context.currentTime;
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(0,now,.002);
      src.stop(now+.014);
    }
    live.clear();
  }
  function hide(){if(doc?.hidden)cut()}
  doc?.addEventListener('visibilitychange',hide);
  function step(t){
    if(closed)return;
    const ctx=sound?.context,dt=t-previous;
    previous=t;
    if(!ctx||!sound.output||sound.muted||doc?.hidden||ctx.state==='closed'||
      (ctx.state==='suspended'&&!ctx.startRendering)){cut();return}
    if(dt<0||dt>.2){cut();return}
    const now=ctx.currentTime;
    for(const [at,voice] of live){
      if(t>=at+voice.duration&&now>=voice.end)live.delete(at);
      else if(Math.abs(now-voice.start-(t-at))>.17){cut();break}
    }
    if(dt===0)return;
    for(const [at,d,paint] of cues){
      const age=t-at;
      if(age<-3||t>=at+d||live.has(at))continue;
      const crossing=age<dt;
      // Restore long ambience at its current position but never replay
      // a shutter, impact or other one-shot after a jump or unmute.
      if(!crossing&&d<4)continue;
      // Prepare ahead of the contact frame. No source is queued in advance.
      if(!prepared.has(at))prepared.set(at,prepare(ctx,d,Math.round(at*1000),paint));
      const clip=prepared.get(at)(age>=0);
      if(!clip)break;
      if(age<0)continue;
      const src=ctx.createBufferSource(),volume=ctx.createGain(),gain=volume.gain;
      src.buffer=clip;
      src.connect(volume).connect(sound.output);
      // Offline rendering has not started yet, so even a 24 fps capture
      // can place a contact on the exact sample. Preserve the live attack.
      const when=crossing&&ctx.startRendering?Math.max(0,now-age):now;
      const offset=crossing?0:age;
      gain.setValueAtTime(crossing?level:0,when);
      if(!crossing)gain.linearRampToValueAtTime(level,when+.009);
      src.start(when,offset);
      live.set(at,{src,gain,start:now-age,end:when+d-offset,duration:d});
    }
  }
  function stop(){
    if(closed)return;
    closed=true;cut();prepared.clear();
    doc?.removeEventListener('visibilitychange',hide);
  }
  return {step,stop};
}
