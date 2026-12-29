import {insights} from './insights.js';
import {launchTiming} from './launch-timing.js';
import {installLanguage} from './locale.js';
import {journey} from './journey.js';
import {finishTimes} from './finish-times.js';
import {mainMenu} from './menu.js';
import {lockLoadingInput} from './loading-input.js';
import {soundMix,listenForClicks} from './sound-mix.js';

// The title has its own scene and can take input before the engine loads.
const q=new URLSearchParams(location.search);
if(typeof __NEIGHBORS__!=='undefined'&&__NEIGHBORS__)q.set('nosave','');
if(typeof __PLAYTEST__!=='undefined'&&__PLAYTEST__)q.set('preview','');
if(typeof __BAKE_LIGHT__!=='undefined'&&__BAKE_LIGHT__){
  for(const flag of ['preview','quiet','liveprobe','nosave'])q.set(flag,'');
}
installLanguage(q);
// Opening the first audio context makes the browser start its sound
// service and holds the page meanwhile. Asking for the list of devices
// starts it in the background. This needs no permission and shows no prompt.
navigator.mediaDevices?.enumerateDevices?.().catch(()=>{});
if(q.has('still'))document.documentElement.classList.add('stillUI');
const timing=launchTiming(),route=journey(q);
route.times=finishTimes();
const title=!route.preview&&!q.has('quiet')&&!q.has('tour')&&
  (q.has('menu')||!route.lab&&!q.has('skipmenu')&&!q.has('view'));
if(title){
  // Read the original save before New game or joining can replace it.
  // The menu and the game never wait for Patch to accept a score.
  route.times.recover(route);
  route.reports=insights(route,globalThis.patch);
}
const opening=document.getElementById('opening');

// Media blocks follow this script. Take one as soon as the parser has
// moved past it, which needs no timer and no second request.
function block(name){
  return new Promise((resolve,reject)=>{
    let watcher;
    function look(){
      const node=document.querySelector('script[data-shot="'+name+'"]');
      const done=document.readyState!=='loading';
      if(!done&&!node?.nextElementSibling)return false;
      watcher?.disconnect();
      if(node)resolve(node.textContent);
      else reject(new Error('Missing media '+name));
      return true;
    }
    if(look())return;
    watcher=new MutationObserver(look);
    watcher.observe(document.body,{childList:true});
    document.addEventListener('DOMContentLoaded',look,{once:true});
  });
}
const level={route,timing,ready:false};
const door={q,route,timing,title,level,menu:null,open:false,fresh:false,unlock:null,attach,answer,
  get waiting(){return wish?.[0]??null}};
door.asked=new Promise(resolve=>{door.hurry=resolve});
let desk=null,wish=null,said='Loading Sycamore Lane',loaded=0;
// A reset requested before the current save has loaded still has to
// prepare the opening after that load. Leave room on the same meter.
door.progress=value=>{
  loaded=value;
  door.menu?.progress(door.waiting==='new'?Math.round(value/2):value);
};
// Say how far the world has come to a player who is waiting for it.
door.tell=text=>{said=text;if(wish)door.menu.busy(text)};
// Before the street is ready a choice is kept, not refused. Only the
// last one counts, and the buttons show that it was heard.
function ask(what,value){
  route.reports?.request(what,level.ready);
  if(desk&&level.ready)return desk[what](value);
  // Count the entire wait from Continue, even when the street is still
  // loading. begin() leaves this timestamp intact when play() runs.
  if(what==='play'&&route.score.bites)timing.begin();
  wish=[what,what==='new'?true:value];
  door.progress(loaded);
  door.menu.screen.classList.toggle('preparing',what==='play'||what==='new');
  door.menu.busy(said);
  door.hurry();
}
function attach(actions){desk=actions}
function answer(){
  if(!wish)return;
  const [what,value]=wish;
  wish=null;
  door.menu.screen.classList.remove('preparing');
  door.menu.ready();
  return desk[what](value);
}
function cover(){
  block('cover').then(data=>{
    const img=new Image();
    img.alt='Eat the Earth';img.fetchPriority='high';
    img.src=data.startsWith('assets/')?data:'data:image/jpeg;base64,'+data;
    opening.querySelector('h1').append(img);
  }).catch(()=>{});
}
const ownInput=e=>e.target?.id==='gameFileRetry'||door.open&&!level.ready&&(e.type.startsWith('key')||
  !!e.target?.closest?.('#mainMenu,#graphicsPanel,#timeBoard'));
door.unlock=lockLoadingInput(window,ownInput);
route.mix=soundMix(title?()=>block('music'):null);
// An early Continue can start the audio device synchronously in the
// click listener. Count that wait as part of the launch, even when the
// menu is already visible and the world hasn't been constructed yet.
if(title&&route.score.bites)document.addEventListener('click',function start(e){
  if(!e.target.closest?.('#menuPlay:enabled'))return;
  document.removeEventListener('click',start,true);
  timing.begin();
},true);
if(!q.has('quiet'))listenForClicks(route.mix);
const fresh=title&&!route.score.bites&&!route.here.view&&route.here.size===1;
if(fresh)globalThis.__cakeLibrary?.warm('opening');
if(title&&!q.has('nodoor')){
  door.open=true;door.fresh=fresh;
  const actions=Object.fromEntries(['play','new','host','join','title','leave']
    .map(name=>['on'+name[0].toUpperCase()+name.slice(1),value=>ask(name,value)]));
  door.menu=mainMenu(level,actions);
  // Keep the first-person bindings on window out of the early menu.
  for(const type of ['pointerdown','pointermove','pointerup','pointercancel','mousemove','click','wheel'])
    door.menu.screen.addEventListener(type,e=>{if(!level.ready)e.stopPropagation()});
  opening.classList.add('scene');
  opening.removeAttribute('role');opening.setAttribute('aria-hidden','true');
  door.shown=Promise.resolve().then(()=>{
    document.body.classList.add('doorstep');
    door.menu.show();
    timing.greet();route.reports?.menu();
    // The next frame carries the title. Remove the instant style after
    // it, so later menu changes use their normal transitions.
    return new Promise(resolve=>{
      const done=()=>{document.body.classList.remove('doorstep');resolve()};
      if(document.hidden)done();
      else requestAnimationFrame(()=>setTimeout(done,0));
    });
  });
}else{
  cover();
  door.shown=Promise.resolve();
}
export {door};
