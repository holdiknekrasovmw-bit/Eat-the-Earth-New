// Fit the picture to the machine. Watch the real time between frames and
// move one step at a time along a short list of settings. Only the drawing
// changes. Bites, physics, saves and co-op never see any of this, and a
// preset chosen in the graphics panel always wins.
import {presets} from './graphics.js';

// Contact shadows are the dearest effect and the hardest to miss, so they
// go first. Resolution follows. Thin the lawn last: it is only decoration.
const plain={shadows:'Low',temporal:false,ambient:false,glow:false};
const ladders={
  desktop:[
    {name:'Quality',values:presets.Quality,lawn:1},
    {name:'Clear',values:{...presets.Quality,ambient:false},lawn:1},
    {name:'Balanced',values:presets.Balanced,lawn:.8},
    {name:'Performance',values:presets.Performance,lawn:.6},
    {name:'Light',values:{...plain,scale:50},lawn:.4}
  ],
  // Phones keep today's picture as their best. More would cost memory.
  phone:[
    {name:'Performance',values:presets.Performance,lawn:1},
    {name:'Light',values:{...plain,scale:55},lawn:.6}
  ],
  // A slow computer which has opened the phone's lighter world. There is
  // no multisampling here, so spend the savings on resolution.
  light:[
    {name:'Light world',values:{...plain,scale:100},lawn:.8},
    {name:'Light world, 80%',values:{...plain,scale:80},lawn:.6},
    {name:'Light world, 60%',values:{...plain,scale:60},lawn:.4}
  ]
};
export const qualityLadder=profile=>ladders[profile];
// Small windows are already cheap. Never blur them below this many pixels.
export const leastPixels=limited=>limited?250000:480000;

const span=1200;
export function autoQuality({levels,level=0,slow=19.5,steady=17.6}){
  const last=levels.length-1;
  let on=true,time=0,frames=0,work=0,settle=1500;
  let bad=0,good=0,crawl=0,limit=slow,smooth=steady;
  let descent=null,trial=0,wait=12000,failures=0,struggling=false;
  level=Math.min(last,Math.max(0,level));
  // A returning player may start at the lowest setting. In that case
  // there is no faster-looking frame to compare against a display cap.
  let checkFloor=level===last&&last>0;
  function rest(ms){time=frames=work=0;settle=Math.max(settle,ms)}
  function move(to){
    bad=good=crawl=0;rest(900);
    if(to===level)return null;
    checkFloor=false;
    level=to;
    return levels[to];
  }
  function judge(ms,busy,canRise){
    if(trial)trial--;
    if(ms>limit){
      good=0;bad++;
      const awful=ms>limit*1.45;
      if(level===last){
        // Try one higher setting once. Reuse the normal descent comparison
        // to distinguish a 30/50 Hz cap from an actual graphics bottleneck.
        if(checkFloor&&bad>=2&&canRise&&busy<.6&&ms<=35){
          return move(last-1);
        }
        if(descent&&bad>=2){
          const {from,ms:before}=descent;
          descent=null;
          // A display or a battery saver can hold the page at 30 or 50
          // frames, and a slow processor doesn't care about pixels.
          // If the smallest picture gained nothing, give it all back.
          if(ms>before*.92){
            limit=Math.max(slow,ms*1.17);smooth=Math.max(steady,ms*1.05);
            if(busy>.6)struggling=true;
            return move(from);
          }
        }
        if(ms>25&&++crawl>=5)struggling=true;
        return null;
      }
      if(!awful&&bad<2)return null;
      if(trial){failures++;wait=60000*2**(failures-1);trial=0}
      descent??={from:level,ms};
      return move(Math.min(last,level+(awful?2:1)));
    }
    bad=crawl=0;descent=null;
    if(!level||!canRise||ms>smooth||failures>3){good=0;return null}
    good+=span;
    if(good<wait)return null;
    trial=3;
    return move(level-1);
  }
  // `ms` is the time since the previous frame, `step` and `draw` what that
  // frame spent on simulation and on drawing. Returns a level to change to.
  function sample(ms,{active=true,canRise=true,step=0,draw=0}={}){
    if(!on)return null;
    if(!active||!(ms>0)||ms>500){rest(1000);return null}
    if(settle>0){settle-=ms;return null}
    // A large bite can hold up a frame by itself. That says nothing
    // about the picture.
    if(step>ms*.5)return null;
    time+=Math.min(ms,80);work+=Math.min(step+draw,80);frames++;
    if(time<span)return null;
    const average=time/frames,busy=work/time;
    time=frames=work=0;
    return judge(average,busy,canRise);
  }
  return {sample,
    // Before the first frame, once the graphics card is known.
    begin(at){level=Math.min(last,at)},
    get level(){return levels[level]},
    get struggling(){return struggling},
    // A drop or upward trial can be reversed within a couple of windows.
    get settled(){return on&&!descent&&!trial},
    get on(){return on},
    set on(value){on=value;bad=good=crawl=0;descent=null;rest(1500)}
  };
}

// Where to begin on the very first visit. This is only a head start: a
// better machine climbs back within half a minute.
export function graphicsCard(backend){
  try{
    const info=backend.device?.adapterInfo;
    if(info)return {vendor:info.vendor,architecture:info.architecture};
    const gl=backend.gl,named=gl?.getExtension('WEBGL_debug_renderer_info');
    return {renderer:named?String(gl.getParameter(named.UNMASKED_RENDERER_WEBGL)):''};
  }catch{return {}}
}
export function firstLevel({vendor='',architecture='',renderer=''}={}){
  const small=/^(qualcomm|arm|img-tec)/i.test(vendor)||/^gcn/i.test(architecture)||
    /^intel/i.test(vendor)&&!/hp|xe-?[2-9]/i.test(architecture)||
    /Intel.*(UHD|HD Graphics|Iris)|Radeon\(TM\) Graphics|Adreno|Mali/i.test(renderer);
  return small?2:0;
}

// What this machine managed last time. Unlike the player's settings, this
// must not follow an account from a laptop to a phone, so it stays in the
// browser's own storage and out of the synced copy. It expires, since a
// busy afternoon or an old driver shouldn't count forever.
const key='earth-cake.auto-quality.v1',days=7*24*3600*1000;
const box=host=>{try{return host.localStorage}catch{return null}};
export function recallQuality(host=globalThis,now=Date.now()){
  try{
    const {level,at,light}=JSON.parse(box(host).getItem(key));
    const recent=t=>Number.isFinite(t)&&t<=now&&now-t<days;
    return {level:recent(at)&&typeof level==='string'?level:null,light:recent(light)};
  }catch{return {level:null,light:false}}
}
export function rememberQuality(level,struggling=false,host=globalThis,now=Date.now()){
  try{
    const old=recallQuality(host,now),saved=old.light?JSON.parse(box(host).getItem(key)).light:undefined;
    box(host).setItem(key,JSON.stringify({level,at:now,light:saved??(struggling?now:undefined)}));
    return true;
  }catch{return false}
}
export function forgetQuality(host=globalThis){
  try{box(host).removeItem(key)}catch{}
}
