import {fade,mix,clamp} from './lib.js';
import {heightFor} from './growth.js';
import {sizeText,distanceText} from './journey.js';

// This control is only present in the separate, no-save scale test.
// Move the same body over the same point on the planet. Keep the lens,
// heading, foot position and physical dimensions of the world fixed.
export function scalePreview({nav,world,route,game,renderer}){
  const panel=document.createElement('section');
  panel.id='sizeLab';panel.setAttribute('aria-label','Scale test');
  panel.innerHTML=`<div class="testLabel"><b>Scale test</b><span id="testEye"></span><button type="button" id="allTools" title="Open every utensil in this unsaved test">Try all tools</button><button type="button" id="walkEarth" title="Start at full size and walk across Earth"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.5" ry="10"/><path d="M2 12H22"/></svg>Walk Earth</button></div>
    <div class="testRow">
      <button type="button" id="watch"><svg viewBox="0 0 20 20"><path d="M5 2L18 10 5 18Z"/></svg><span>Watch</span></button>
      <input id="testRange" type="range" min="0" max="10000" step="1" value="0" aria-label="Starting size">
      <output for="testRange" id="testSize"></output>
      <button type="button" id="playHere">Play here</button>
    </div>`;
  document.getElementById('play').appendChild(panel);
  const find=id=>panel.querySelector('#'+id);
  const watch=find('watch'),range=find('testRange'),value=find('testSize');
  const orbit=world.orbit,base=orbit.pitch,cap=heightFor(route.place.goal*1e6),extent=Math.log(cap);
  const canvas=renderer.domElement;
  const readout=find('testEye');
  function eye(){
    const label='Eye height '+distanceText(orbit.height);
    if(readout.textContent!==label)readout.textContent=label;
    const valueText=value.textContent+', '+label;
    if(range.getAttribute('aria-valuetext')!==valueText)range.setAttribute('aria-valuetext',valueText);
  }
  let watching=false,elapsed=0,visible=false,scripted=false;
  const duration=40;
  function mode(on){
    watching=on;
    watch.lastElementChild.textContent=on?'Pause':elapsed>=1?'Replay':'Watch';
    watch.querySelector('path').setAttribute('d',on?'M4 3h4v14H4zM12 3h4v14h-4z':'M5 2L18 10 5 18Z');
    watch.setAttribute('aria-pressed',String(on));
  }
  function frame(t){
    elapsed=clamp(t,0,1);
    const s=Math.exp(elapsed*extent);
    if(!scripted){
      const level=mix(base,-1.292,fade(0,.151,elapsed));
      const pitch=mix(level,orbit.ahead(s),fade(.385,.708,elapsed));
      orbit.look(0,orbit.pitch-pitch);
    }
    const n=route.extras.earned;
    route.here.size=s;nav.grow(s,true);route.extras.recalc();
    if(n!==route.extras.earned)game.ui.stats();
    range.value=String(Math.round(elapsed*10000));
    range.style.setProperty('--full',elapsed*100+'%');
    value.textContent=sizeText(s);
    eye();
    if(elapsed>=1)mode(false);
  }
  function start(){
    visible=true;panel.hidden=false;
    nav.dismiss();scripted=false;
    frame(Math.log(nav.height)/extent);mode(false);
  }
  function stop(){
    if(!visible)return;
    visible=false;mode(false);panel.hidden=true;
    if(panel.contains(document.activeElement))document.activeElement.blur();
  }
  watch.onclick=()=>{
    if(elapsed>=1)frame(0);
    mode(!watching);watch.blur();
  };
  find('walkEarth').onclick=()=>{
    scripted=false;frame(1);stop();nav.hint();
  };
  find('playHere').onclick=()=>{stop();nav.hint()};
  find('allTools').onclick=()=>{
    stop();
    if(!route.extras.testing)route.extras.testGear();
    game.ui.stats();game.ui.forks();
  };
  range.oninput=()=>{mode(false);frame(Number(range.value)/10000)};
  range.onchange=()=>range.blur();
  // A gesture over the world always takes priority over the preview.
  canvas.addEventListener('pointerdown',e=>{if(e.button===0)stop();else{mode(false);scripted=true}},true);
  window.addEventListener('keydown',e=>{
    if(!visible||game.ui.open||(e.target instanceof Node&&panel.contains(e.target)))return;
    if(e.code==='KeyE'||e.code==='Space')stop();
    if(/^(Key[WASDC]|Arrow)/.test(e.code)){mode(false);scripted=true}
  },true);
  start();
  return {start,stop,frame,cap,step(dt){
    if(!visible)return;
    if(game.active||route.here.events.length){stop();return}
    if(game.ui.open){mode(false);return}
    if(watching)frame(elapsed+dt/duration);
    else eye();
  }};
}
