import {rng,clamp,fade} from './scalar.js';
import {foleyBank} from './foley.js';
import {soundMix} from './sound-mix.js';

// The animator owns the clock. A stroke can stop at any of these cues.
// We never queue a mouth sound at the start of a scoop.
const tin={dessert:1,mint:.98,cherry:.94,honey:.89,plum:.92,tongs:.96,scoop:.83,tide:.86,ember:.77,melon:1.19,pizza:.97,icecream:.72,whisk:1.15,star:.92,golden:.62};
function portion(b){
  const v=clamp(b.bit?.amount??.65,.018,1.58);
  return (.16+.82*Math.sqrt(v))*(b.distanceGain??1);
}
function speed(b){
  return Math.pow(clamp(b.perks?.tempo||1,.72,2),.28);
}
export function biteAudio(camera,mix=soundMix()){
  let ctx=null,bus=null,bank=null;
  const r=rng(715031),previous=new Map();
  function wake(prime=false){
    mix.wake(prime);
    if(ctx||mix.muted||!mix.context)return;
    ctx=mix.context;
    const limit=ctx.createDynamicsCompressor();
    limit.threshold.value=-10;limit.ratio.value=3.5;limit.knee.value=9;
    limit.attack.value=.003;limit.release.value=.128;
    bus=ctx.createGain();
    bus.connect(limit).connect(mix.output);
    bank=foleyBank(ctx);
  }
  function toggle(){
    if(!mix.toggle())wake();
    return mix.muted;
  }
  function choose(pool){
    const ids=pool.split(' ');
    if(ids.length===1)return pool;
    const prev=previous.get(pool);
    let n=r.int(0,ids.length-1);
    if(n===prev)n=(n+1+r.int(0,ids.length-2))%ids.length;
    previous.set(pool,n);
    return ids[n];
  }
  // The edits in the bank start on the physical transient and keep their
  // own tails. Small changes in density affect weight and pitch together.
  function play(pool,gain,rate=1,delay=0,low=0){
    if(!ctx||mix.muted||!(gain>0))return;
    const src=ctx.createBufferSource(),volume=ctx.createGain();
    src.buffer=bank[choose(pool)];
    volume.gain.value=gain*r.range(.945,1.047);
    src.playbackRate.value=clamp(rate*r.range(.974,1.031),.63,1.39);
    if(low){
      const filter=ctx.createBiquadFilter();
      filter.type='lowpass';filter.frequency.value=low;filter.Q.value=-4;
      src.connect(filter).connect(volume);
    }else src.connect(volume);
    volume.connect(bus);
    src.start(ctx.currentTime+delay);
  }
  let glintUntil=0;
  function discovery(){
    if(!ctx||mix.muted||ctx.state==='suspended')return;
    glintUntil=ctx.currentTime+.48;
    play('discovery',.115,1,.035);
  }
  function reach(){
    play('cuff sleeve linen',.045,1.125,0,4100);
  }
  function swap({slot,id}){
    const pitch=1.12-.033*clamp(slot||0,0,8);
    play('sleeve cuff',.077,.96);
    const swap=id==='tongs'?'jaws':['cherry','melon','tide','icecream'].includes(id)?'scoop bowl':'drawer steel';
    play(swap,.085,pitch,.044,6400);
    play('fork edge',.048,pitch,.128,5610);
  }
  function touch(id='dessert',tempo=1){
    const tone=tin[id]||1;
    // The coating damps the tines. Save the full porcelain ring for the
    // uncut plate. A knife slides and the tongs close at the handle.
    const tine=id==='dessert'||id==='plum';
    const timing=clamp(tempo,.84,1.64);
    play('press sink',tine?.075:.09,tone*1.108);
    if(tine)play('edge fork',.026,tone,0,4050);
    else if(id==='tongs')play('jaws',.085,.96*timing,0,5710);
    else if(id==='cherry'||id==='tide'||id==='melon'||id==='icecream')play('bowl',.048,tone*1.05,0,3780);
    else play(id==='ember'||id==='golden'?'steel':'scrape',.047,tone*1.12,0,4140);
  }
  function pierce(b){
    const j=b.reaction,f=clamp(.37+.66*(j.impact||.6),.44,1.18);
    const rate=speed(b)*clamp(j.resistance,.85,1.13);
    if(j.exposed)play('fold bend',.086*f,rate,0,3180);
    else play(j.tack>1?'prick fold icing':'skin icing prick',.086*f,rate,0,4600);
  }
  function cut(b){
    const j=b.reaction;
    const force=portion(b)*clamp(.55+12*j.depth+(b.firm?.12:0),.52,1.14);
    play(j.tack>1.08?'tug fold bend':'fold scrunch bend',.09*force,.898*speed(b),0,3710);
  }
  function tear(b){
    const j=b.reaction,chunk=portion(b);
    const rate=speed(b)*clamp((.046/b.radius)**.14,.819,1.13);
    const load=chunk*clamp(.88+.2*(j.recoil||0)+.08*j.bearing,.87,1.2);
    const sticky=clamp((j.tack-.8)/.49,0,1);
    const release=sticky>.72?'rip lift cake':sticky<.24?'split peel snap':'rip peel split lift';
    play(release,.243*load,rate/Math.sqrt(j.tack),0,4920);
    play('press sink',.153*load,rate,.016);
    // Dense fillings give one last soft pull. A drier crumb scatters.
    if(sticky>.48)play('give cream stretch',(.063+.046*sticky)*load,.89*rate,r.range(.05,.082),3470);
    else play('crumb flake',.066*load,rate,r.range(.058,.09),4540);
    if(b.bit.tag?.kind==='tree'||b.bit.tag?.kind==='bush')play('linen',.052*chunk,.86,.081);
  }
  function chew(b){
    const j=b.reaction,body=portion(b)*(.86+.2*(b.mouthPressure??.6));
    const rate=clamp(speed(b)/Math.sqrt(j.soft),.87,1.2);
    // Only a soft, short closure when the food first touches the lip.
    // No second jaw movement here, since the player may still cancel.
    play(j.soft>1.09?'soft bite chomp':'chomp mouth soft bite',.352*body,rate,0,4470);
    play('press sink',.114*body,.969*rate,.014);
    play(j.tack<.91?'flake give':'fold icing',.074*body,1.126*rate,.007,3290);
  }
  function withdraw(b){
    const rate=speed(b),v=portion(b);
    play('lip sleeve',.046*v,rate,0,2710);
    play('chew finish close last',.209*v,.973*rate,r.range(.114,.158)/rate,3540);
  }
  function swallow(b){
    const v=portion(b),p=speed(b);
    // A small swallow under the returning hand, no exaggerated gulp.
    play('quiet throat gulp',.054*v,1.047*p,r.range(.158,.19)/p,1480);
  }
  function step(weight=1,sole=1){
    play('shoe0 shoe1 shoe2 shoe3',.162*weight,sole);
    if(sole<.83)play('board fall',.072*weight,sole,.008);
  }
  function impact(kind,strength,where){
    const level=clamp(strength/4,.18,1)*Math.min(1,7/(camera.position.distanceTo(where)+.5));
    const heavy=kind==='car'||kind==='house';
    play('board fall',level*.44,heavy?.75:1);
    play('lift split',level*.14,heavy?.81:.97,.03);
    if(kind==='tree'||kind==='bush')play('linen sleeve',level*.215,.85,.014);
  }
  function settle(id){
    if(id==='dot')play('edge',.034,1.32,.014,6980);
    else play('press',.077,1.14);
  }
  function intro(phase){
    if(phase==='lift'){
      play('cuff',.072,1.13);
      play('steel',.067,.967,.019,4860);
    }else if(phase==='bite'){
      play('soft mouth',.245,.976);
      play('chew last',.156,.98,.296);
    }else if(phase==='settle'){
      play('sleeve',.074,.957);
      play('fork',.029,1.084,.047,4980);
    }
  }
  function china(again=false){
    play(again?'chink':'ring',again?.201:.259,again?.975:1.0);
    play('press',again?.076:.098,1.17);
  }
  function wick(lit){
    if(lit)play('flick',.115,1.2);
    play('wick',lit?.139:.09,lit?1.04:.937,lit?.041:0);
  }
  return {toggle,wake,intro,wick,discovery,get glintUntil(){return glintUntil},swap,reach,touch,pierce,cut,tear,chew,withdraw,swallow,impact,step,settle,china,
    get muted(){return mix.muted},get context(){return ctx},get output(){return mix.output}};
}

