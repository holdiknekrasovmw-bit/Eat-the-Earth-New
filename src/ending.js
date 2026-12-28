import * as T from 'three/webgpu';
import {fade} from './scalar.js';
import {lastBite,runtime as emblemTime} from './ending-scene.js';
import {championship,start,smash,receipt,runtime} from './championship.js';
import logo from './interface/logo.png';
import {storyTrack} from './story.js';

// A second, transparent camera over the real stars. Its renderer shares
// the world device. It never modifies the street, fork or player score.
async function cameraFor(main,id,live){
  const gpu=main.backend.isWebGPUBackend;
  const renderer=new T.WebGPURenderer({alpha:true,antialias:true,
    reversedDepthBuffer:main.reversedDepthBuffer,
    device:gpu?main.backend.device:undefined,forceWebGL:!gpu});
  await renderer.init();
  renderer.setClearColor(0,0);
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const {scene,camera,compose,wear}=lastBite();
  wear(id);
  const canvas=renderer.domElement;
  canvas.setAttribute('aria-hidden','true');
  function resize({w,h}){
    const density=Math.min(Math.max(1.26,devicePixelRatio),Math.sqrt((gpu?2730000:1440000)/(w*h)));
    renderer.setSize(Math.ceil(w*density),Math.ceil(h*density),false);
  }
  let stage,preparing,disposed=false;
  const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
  function render(time,frame){
    if(time>=start&&time<smash){
      stage.compose(time,frame);
      stage.draw(renderer,time);
    }else if(time<start||time>=receipt){
      compose(time<start?4.63+time*1.195:emblemTime,frame);
      renderer.render(scene,camera);
    }
  }
  const frame={w:60,h:40,left:0,top:0,width:60,height:40};
  async function warm(){
    stage=await championship(pause);
    for(const t of [3.2,8,12,18.9,26.74,38,41.5,43.47,46.8,.09]){
      if(disposed)return;
      render(t,frame);
      await renderer.backend.device?.queue?.onSubmittedWorkDone();
      await pause();
    }
  }
  function ready(){return preparing??=warm()}
  resize(frame);
  if(live)await ready();else render(runtime,frame);
  async function dispose(){
    disposed=true;
    await preparing?.catch(()=>{});
    stage?.dispose();
    await renderer.dispose();
  }
  return {render,resize,canvas,wear,ready,dispose};
}

export function conclusion(screen,main,route,sound,quiet){
  const shot=screen.querySelector('.cherryShot'),emblem=screen.querySelector('.cherryEmblem');
  const title=screen.querySelector('.champLogo'),results=screen.querySelector('.receipt');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const params=new URLSearchParams(window.location.search);
  const frames=params.has('frames')&&params.has('ending');
  const still=params.has('still')||params.has('frames')&&!frames;
  const badge=new Image();badge.alt='';title.append(badge);
  let primeQueued=false,story;
  let pending,won,backdrop,frame,observer,previous,time,loop=0,session=0;
  // Give slow shader compilers the last stretch of the game. Until
  // then the ending uses no geometry, extra renderer or animation loop.
  function prepare(){
    if(!pending&&(!won||time<runtime))globalThis.__cakeLibrary?.warm('ending');
    return pending??=cameraFor(main,route.here.character,!still&&!reduced.matches&&(!won||time<runtime));
  }
  function release(){
    const studio=pending;
    pending=undefined;
    studio?.then(s=>s.dispose()).catch(()=>{});
  }
  function prime(){
    if(primeQueued||pending||quiet||!main||!window.requestIdleCallback)return;
    primeQueued=true;
    requestIdleCallback(()=>{
      primeQueued=false;
      if(!pending&&route.here.ratio>.965&&screen.isConnected)prepare().catch(()=>{});
    });
  }
  function layout(){
    const {width:w,height:h}=shot.getBoundingClientRect();
    if(!w||!h)return;
    const {width,height,left,top}=emblem.getBoundingClientRect();
    const change=!frame||frame.w!==w||frame.h!==h;
    frame={w,h,width,height,left,top};if(change)backdrop.resize(frame);
  }
  function stop(){
    cancelAnimationFrame(loop);
    window.removeEventListener('keydown',key,true);
    reduced.removeEventListener('change',skip);
    title.style.visibility='hidden';
    story?.stop();story=null;
  }
  function result(){
    stop();time=runtime;
    screen.classList.remove('playing','showFilm');
    results.inert=false;results.style.opacity='1';results.style.translate='none';
  }
  // The last swallow is already saved. A context loss or allocation
  // failure during a resize must still leave its score and actions usable.
  function fallback(error){
    route.reports?.ending('fallback');
    console.warn('Showing the score without the film',error.stack||error.message);
    session++;observer?.disconnect();
    backdrop=null;shot.replaceChildren();screen.classList.add('plainResult');
    release();result();
  }
  function paint(t,resized=false){
    const reveal=fade(receipt,runtime-.035,t),movie=t<receipt;
    if(movie!==screen.classList.contains('showFilm')){
      screen.classList.toggle('showFilm',movie);resized=true;
    }
    try{
      if(resized||!frame)layout();
      if(frame)backdrop.render(t,frame);
    }catch(error){fallback(error);return false}
    if(t<start+.65||resized)screen.style.setProperty('--house',String(movie?fade(1.82,2.36,t):1));
    const titleCard=t>=smash&&t<receipt;
    const visibility=t<start?fade(.00,.15,t)*fade(1.71,1.26,t):
      t<smash?fade(2.67,2.75,t):reveal;
    shot.style.opacity=String(visibility);
    title.style.visibility=titleCard?'visible':'hidden';
    if(titleCard){
      title.style.opacity=String(fade(receipt,receipt-.28,t));
      badge.style.transform='scale('+(1.035-.035*fade(smash,receipt,t)+.13*Math.exp(-7*(t-smash))*Math.cos((t-smash)*19))+')';
    }
    results.style.opacity=String(reveal);
    results.style.translate='0 '+(1-reveal)*12+'px';
    results.inert=t<runtime;
    screen.classList.toggle('playing',t<runtime);
    return true;
  }
  function skip(){
    if(!won||time===runtime)return;
    route.reports?.ending('skipped');
    result();
    if(backdrop&&screen.isConnected)paint(time,true);
  }
  function key(e){
    if(time===runtime||e.repeat||e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.code==='Space'||e.code==='Enter'||e.code==='Escape'){
      if(e.target.closest?.('button'))return;
      e.preventDefault();e.stopPropagation();skip();
    }else if(['KeyB','KeyG','KeyU','KeyF','KeyP'].includes(e.code))skip();
  }
  function close(){
    session++;stop();
    observer?.disconnect();shot.replaceChildren();
    backdrop=null;frame=null;won=undefined;screen.hidden=true;
    screen.classList.remove('playing','showFilm');
    delete screen.paintEnding;
  }
  // Keep the actor, captions and sounds on a single clock. Resize
  // observers only redraw the pose and never retrigger a line or bite.
  function advance(t){
    story?.step(t);
    if(!paint(t))return;
    time=t;
    if(t>=runtime){stop();route.reports?.ending('watched')}
  }
  function run(now){
    if(!screen.isConnected){close();return}
    if(!document.hidden){
      const elapsed=Math.max(0,Math.min(.064,(now-previous)/1000));
      const t=Math.min(runtime,time+elapsed);
      if(t!==time)advance(t);
    }
    previous=now;
    if(time<runtime)loop=requestAnimationFrame(run);
  }
  async function reveal(ticket){
    if(!badge.hasAttribute('src'))badge.src=logo;
    const studio=await prepare();
    if(ticket!==session||!won)return;
    // The player may have turned motion back on after a static win.
    if(time<runtime)await studio.ready();
    if(ticket!==session||!won)return;
    if(!screen.isConnected){close();return}
    backdrop=studio;backdrop.wear(route.here.character);
    shot.replaceChildren(backdrop.canvas);
    if(time<runtime){
      story=storyTrack('ending',sound);
      story.step(0);
    }
    if(!paint(time,true))return;
    if(time>=runtime)route.reports?.ending('static');
    observer=new ResizeObserver(()=>{
      if(ticket===session&&won)paint(time,true);
    });
    observer.observe(screen);observer.observe(emblem);
    if(frames){
      screen.paintEnding=advance;
    }else if(time<runtime){
      previous=performance.now();
      loop=requestAnimationFrame(run);
    }
  }
  screen.addEventListener('click',e=>{
    if(!e.target.closest('button'))skip();
  });
  screen.querySelector('#replayEnding').addEventListener('click',()=>{
    if(!won||time!==runtime||!main||quiet)return;
    observer?.disconnect();
    if(!backdrop)release();
    frame=null;won=false;
    delete screen.paintEnding;
    sound.wake?.();
    sync(true,true);
  });
  function sync(done,replay=false){
    if(!done){
      if(won)close();
      won=false;
      const {ratio}=route.here;
      if(ratio>.965&&!params.has('frames'))prime();
      // Keep the loaded shot for an immediate undo/repeat, but give
      // its renderer and the arena back after a true restart.
      if(!ratio&&pending)release();
      return;
    }
    if(won)return;
    const fresh=won===false;
    won=true;
    screen.hidden=false;screen.classList.remove('plainResult');
    if(!main||quiet)return;
    const live=replay||fresh&&!still&&!reduced.matches;
    time=live?0:runtime;
    screen.classList.toggle('playing',live);
    results.inert=live;
    results.style.opacity=live?'0':'1';
    screen.classList.toggle('showFilm',live);
    if(live){
      shot.style.opacity='0';
      window.addEventListener('keydown',key,true);
      reduced.addEventListener('change',skip);
    }
    const ticket=++session;
    reveal(ticket).catch(error=>{
      if(ticket===session)fallback(error);
    });
  }
  return {sync,skip,close};
}
