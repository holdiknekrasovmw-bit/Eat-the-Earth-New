// Patch's creator boards. Keep only counters for this visit. Never put
// reporting state in a save, a party packet or a geometry worker.
import {tools,toolById} from './cutlery.js';
import {flavors} from './flavors.js';

const targets=[[.01,21,'1% eaten'],[.25,22,'25% eaten'],[.5,23,'50% eaten'],
  [.75,24,'75% eaten'],[.9,25,'90% eaten'],[.99,26,'99% eaten'],[1,27,'Earth eaten']];
const scaleMarks=[[10000,18,'10,000×'],[100000,19,'100,000×'],[900000,20,'Last upgrade']];
const round=Math.round;
const stageOf=gear=>(gear.next?.slot??16)-1;

// Leave capacity for a finish even on long runs. A flurry of discoveries
// can share a frame. Delay the optional reports first, without any await.
function channel(sdk,now){
  const pending=[],sent=[];
  let total=0,busyUntil=0;
  function flush(){
    const t=now();
    while(sent.length&&t-sent[0]>=61000)sent.shift();
    while(pending.length&&total<196){
      const top=pending[0].important;
      if(sent.length>=(top?18:14)){busyUntil=sent[0]+61000;return}
      const {name,props}=pending.shift();
      if(!top&&total>=166)continue;
      try{sdk.track(name,props)}catch{} // Reporting must never interrupt play.
      sent.push(t);total++;
    }
  }
  function send(name,props,important=false){
    if(total>=196||(!important&&(total>=166||pending.length>=48)))return;
    const item={name,props,important};
    if(important){
      const i=pending.findIndex(x=>!x.important);
      pending.splice(i<0?pending.length:i,0,item);
    }else pending.push(item);
    if(pending.length>64)pending.pop();
    flush();
  }
  return {send,pulse(){if(pending.length&&now()>=busyUntil)flush()}};
}

export function insights(route,sdk,now=()=>performance.now()){
  if(route.lab||route.preview||typeof sdk?.track!=='function')return;
  const {send,pulse}=channel(sdk,now);
  const {here,score,extras,book}=route;
  const loaded=score.bites;
  let attempt=0,mode='solo',path=loaded?'resume':'new',phase='Menu';
  let requested=0,entered=false,ready=false,shown=false,controls=false,film=false;
  let renderer='Pending',quality='Pending',auto=false,first=0,last=0,lastEarned=0;
  let handled=0,unpaid=0,worstMiss=0,nextSample=0,played=0,maxParty=1;
  let frames=0,long=0,ms=0,worst=0,scoopFrames=0,scoopLong=0,lastFrame=0,wasCutting=false;
  let complete=false,finalShown=false,points=0;
  const seen=new Set(),warnings=new Set();
  const portions=new Array(tools.length+1).fill(0);
  const common=()=>({attempt,mode,path});
  const seconds=()=>round(here.seconds||0);
  const state=()=>({...common(),run_s:seconds(),cuts:score.bites,slot:stageOf(extras.gear)});
  function once(key){
    if(seen.has(key))return false;
    seen.add(key);return true;
  }
  function issue(reason){
    if(warnings.has(reason))return;
    warnings.add(reason);
    send('play_issue',{...state(),reason,phase,renderer,quality,elapsed_ms:round(now())},true);
  }
  function request(what,worldReady){
    if(!['play','new','host','join'].includes(what))return;
    mode=what==='host'?'host':what==='join'?'guest':'solo';
    path=mode==='guest'?'join':what==='new'?'restart':here.ratio>=1?'complete':score.bites?'resume':'new';
    attempt++;requested=now();entered=ready=shown=controls=false;
    send('start_requested',{...state(),world_ready:worldReady,elapsed_ms:round(requested)},true);
  }
  function progress(step,stage,players,tool){
    if(!once('step'+step))return;
    send('progress_step',{...state(),step,stage,players,tool,flavors:book.size,spent:here.picks.length},true);
  }
  function begin(intro){
    if(!attempt)request('play',true);
    entered=true;film=intro;phase=intro?'Birthday':'Playing';
    complete=finalShown=false;seen.clear();points=here.picks.length;
    portions.fill(0);
    maxParty=1;first=last=lastEarned=here.seconds||0;nextSample=first+180;
    played=handled=unpaid=worstMiss=0;
    clearFrames();
  }
  function control(outcome,elapsed){
    if(!entered||ready)return;
    ready=true;phase='Playing';
    send('controls_ready',{...state(),outcome,film_s:round(elapsed||0),wait_ms:round(now()-requested)},true);
  }
  function clearFrames(){
    frames=long=ms=worst=scoopFrames=scoopLong=lastFrame=0;wasCutting=false;
  }
  function frameReport(){
    if(frames>=45)send('frame_sample',{attempt,slot:stageOf(extras.gear),cuts:score.bites,renderer,quality,auto,frames,slow:long,
      peak_ms:round(worst),frame_ms:round(ms/frames),cut_frames:scoopFrames,cut_slow:scoopLong});
    clearFrames();
  }
  function sample(force=false){
    const elapsed=here.seconds-last;
    if(!entered||!ready||mode==='guest'||elapsed<(force?2:15))return;
    const main_count=Math.max(...portions),leader=main_count?tools[portions.indexOf(main_count)-1].name:'None';
    send('play_sample',{mode,slot:stageOf(extras.gear),cuts:score.bites,active_s:round(elapsed),served:handled,misses:unpaid,
      longest_dry_s:round(Math.max(worstMiss,here.seconds-lastEarned)),players:maxParty,unspent:extras.available,leader,main_count});
    portions.fill(0);
    handled=unpaid=worstMiss=0;last=here.seconds;nextSample=last+240;
  }
  function pause(end=false){
    if(entered){sample(true);frameReport()}
    if(end)entered=false;
  }
  function frame(hidden,paused,acting,players){
    pulse();
    if(!entered||hidden){lastFrame=0;return}
    if(!shown){
      shown=true;
      send('play_started',{...state(),renderer,quality,intro:film,wait_ms:round(now()-requested),saving:route.canSave},true);
    }
    if(!ready||paused||complete||here.ratio>=1){lastFrame=0;return}
    if(players>maxParty){
      maxParty=players;
      if(mode==='host')send('party_size',{...state(),players});
    }
    if(mode!=='guest'&&here.seconds>=nextSample)sample();
    // Measure real visible frame intervals before the simulation clamps dt.
    // Include the frame which brings a piece to the mouth.
    const t=now();
    if(lastFrame){
      const d=t-lastFrame;
      frames++;ms+=d;worst=Math.max(worst,d);
      if(d>=100)long++;
      if(acting||wasCutting){scoopFrames++;if(d>=100)scoopLong++}
    }
    lastFrame=t;wasCutting=acting;
    if(frames>=300&&(!played||here.seconds-played>=360)){
      frameReport();played=Math.max(.01,here.seconds);
    }
  }
  function miss(){
    if(!entered||!ready||route.guest)return;
    if(++unpaid===5&&once('aim'))send('aim_help',{...state(),first_piece:score.bites===0});
  }
  function earned(b,event,players,oldSize,oldRatio){
    if(!entered||route.guest)return;
    const slot=toolById[(event.stroke??event.recipe?.stroke)?.tool]?.slot??1;
    const current=tools[slot-1].name;
    maxParty=Math.max(players,maxParty);
    portions[slot]++;handled++;worstMiss=Math.max(worstMiss,here.seconds-lastEarned);lastEarned=here.seconds;
    if(once('served'))send('first_scoop',{...state(),tool:current,players,active_s:round(here.seconds-first),misses:unpaid,after_ms:round(now()-requested)},true);
    if(score.bites===1)progress(1,'First scoop',players,current);
    if(score.bites===10)progress(2,'10 scoops',players,current);
    for(const f of b.foundForks||[])progress(f.slot,f.name,players,current);
    for(const [s,n,label]of scaleMarks)if(oldSize<s&&here.size>=s)progress(n,label,players,current);
    for(const [s,n,label]of targets)if(oldRatio<s&&here.ratio>=s)progress(n,label,players,current);
    if(once('tool'+slot))send('tool_used',{...state(),utensil:slot,tool:current,players});
    if(b.first&&Object.hasOwn(flavors,event.key)&&once('flavor'+event.key))
      send('flavor_found',{...state(),flavor:flavors[event.key][0],found:book.size,tool:current});
    if(here.ratio>=1&&!complete){
      complete=true;phase='Finale';
      send('game_completed',{...state(),players,tool:current,flavors:book.size,spent:here.picks.length,town_s:round(here.townSeconds||0)},true);
      sample(true);frameReport();
    }
  }
  function ending(outcome){
    if(!complete||finalShown)return;
    finalShown=true;
    send('results_seen',{...state(),outcome},true);
  }
  function upgrade(id,refund){
    if(!entered||route.guest)return;
    const order=here.picks.length;
    if(once((refund?'undo':'buy')+id))
      send('upgrade_choice',{...state(),skill:id,refund,rank:extras.levels[id],spent:order,initial:!refund&&points===0});
    points=Math.max(points,order);
  }
  return {request,begin,control,earned,miss,frame,pause,ending,issue,upgrade,
    menu(){send('menu_ready',{path,cuts:loaded,menu_ms:round(now()),saving:route.canSave},true)},
    building(label){phase=label.replace(/\s*\d+%$/,'').slice(0,64)},
    world(timing,kind,preset,limited,recovering,automatic=false){
      renderer=kind;quality=preset;auto=automatic;phase='Ready';
      send('world_ready',{cuts:loaded,world_ms:round(timing.world),renderer,quality,auto,limited,recovering},true);
    },
    graphics(preset,automatic=false){
      frameReport();const previous=quality;quality=preset;auto=automatic;
      if(once('quality'+preset+auto))send('graphics_change',{...state(),previous,quality,auto,renderer});
    },
    restart(){entered=false;request('new',true);begin(false);control('none',0)},
    roomFailure(){issue('Room connection')}
  };
}
