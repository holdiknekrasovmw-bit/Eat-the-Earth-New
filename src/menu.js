import {titleEarth} from './title-earth.js';
import {languagePicker} from './locale.js';
import {graphicsButton} from './graphics-ui.js';
import {leaderboard} from './leaderboard.js';
import logo from './interface/logo.png';
import {sizeText,duration} from './journey.js';
import {icon} from './interface.js';
import {partyControls,partyMark} from './menu-room.js';
import {roomMode} from './coop-link.js';
import {launchRoom} from './coop-patch.js';
import {titleWardrobe} from './wardrobe.js';

const start='<svg viewBox="0 0 24 24" class="symbol" fill="currentColor" aria-hidden="true"><path d="M5 4.3c0-1.8 1.7-2.7 3.2-1.9l13 7.7c1.5.9 1.5 2.9 0 3.8l-13 7.7c-1.5.8-3.2-.1-3.2-1.9Z"/></svg>';
const valid=code=>/^[A-Z0-9]{6}$/.test(code);
function codeFrom(text){
  if(/^https?:\/\//i.test(text.trim())){
    try{text=new URL(text).searchParams.get('room')||''}catch{return ''}
  }
  return text.replace(/[\s-]/g,'').toUpperCase();
}

// Keep the two front-door actions together. The character preview is
// optional and also available to someone following a room invitation.
export function mainMenu(level,{onPlay,onNew,onHost,onJoin,onTitle,onLeave}){
  const screen=document.createElement('section');
  screen.id='mainMenu';
  screen.tabIndex=-1;
  screen.role='dialog';
  screen.setAttribute('aria-label','Eat the Earth');
  screen.setAttribute('aria-modal','true');
  screen.innerHTML=`
    <div id="menuOptions">
      <button type="button" id="menuTimes" title="Leaderboard" aria-label="Leaderboard" aria-haspopup="dialog">${icon('trophy')}<span>Leaderboard</span></button>
      <button type="button" id="menuSound"></button>
    </div>
    <div class="titleArt">
      <h1><img width="3200" height="2134" src="${logo}" alt="Eat the Earth" draggable="false"></h1>
      <div class="titleActions">
        <div class="titleChoices">
          <button type="button" id="menuPlay" class="titleKey">${start}<span><b>Play</b><small id="menuSave" hidden></small></span>
            <span class="launchMeter" aria-hidden="true" data-percent="0%"><i></i></span>
          </button>
          <button type="button" id="menuCoop" class="titleKey">${partyMark}Co-op</button>
          <button type="button" id="menuRetry" class="titleKey" hidden>Reload game with lighter graphics</button>
        </div>
        <div class="titleParty" hidden>
          <h2>Co-op</h2>
          <p id="roomHow"></p>
          <button type="button" class="titleKey" id="menuHost">${partyMark}Host a game</button>
          <form id="menuForm">
            <input id="menuCode" aria-label="Room code" aria-describedby="roomHow" type="text" placeholder="Room code"
              autocapitalize="characters" autocomplete="off" spellcheck="false" enterkeyhint="go" autocorrect="off">
            <button type="submit" class="titleKey" id="menuJoin">Join</button>
          </form>
        </div>
        <div class="titleFooter">
          <button type="button" id="menuBack" hidden>${icon('next')}Back</button>
          <button type="button" id="menuNew" aria-haspopup="dialog" aria-controls="newRun" hidden>${icon('again')}New game</button>
          <button type="button" id="menuCharacter" aria-haspopup="dialog" aria-controls="menuWardrobe"></button>
        </div>
        <div id="menuStatus" role="status" aria-live="polite"></div>
      </div>
    </div>
    <dialog id="newRun" aria-labelledby="newTitle" aria-describedby="newDetails">
      <h2 id="newTitle">Start over?</h2>
      <p id="newDetails"></p>
      <div>
        <button type="button" id="newCancel" autofocus>Cancel</button>
        <button type="button" id="newStart">New game</button>
      </div>
    </dialog>`;
  const find=q=>screen.querySelector(q);
  const times=find('#menuTimes');
  times.addEventListener('click',()=>leaderboard(level.route));
  times.after(languagePicker('menuLanguage'));
  find('#menuOptions').appendChild(graphicsButton('menuGraphics'));
  const sound=find('#menuSound'),mix=level.route.mix;
  function paintSound(){
    const label=mix.muted?'Unmute (M)':'Mute (M)';
    sound.innerHTML=icon(mix.muted?'muted':'hear');
    sound.title=label;
    sound.setAttribute('aria-label',label);
  }
  function mute(){
    if(level.game)level.game.ui.mute();
    else mix.toggle();
    paintSound();
  }
  sound.addEventListener('click',mute);
  const play=find('#menuPlay'),coop=find('#menuCoop'),host=find('#menuHost');
  const code=find('#menuCode'),join=find('#menuJoin'),back=find('#menuBack');
  const status=find('#menuStatus'),meter=find('.launchMeter');
  function retry(visible,reload){
    if(visible)level.route.reports?.issue('Start watchdog');
    const button=find('#menuRetry');
    button.onclick=visible?reload:null;
    button.hidden=!visible;
    coop.hidden=visible;
  }
  function progress(percent){
    const value=percent+'%';
    meter.dataset.percent=value;
    meter.style.setProperty('--loaded',value);
  }
  const fresh=find('#menuNew'),confirm=find('#newRun');
  fresh.addEventListener('click',()=>{
    if(waiting||panel||!visible||level.party)return;
    find('#newDetails').textContent=level.route.canSave?
      'This will replace your saved game. You can’t undo this.':
      'This clears your cuts, size, upgrades, tools and flavors from this run. You can’t undo a restart.';
    confirm.showModal();
  });
  confirm.addEventListener('keydown',e=>e.stopPropagation());
  confirm.addEventListener('keyup',e=>e.stopPropagation());
  find('#newCancel').addEventListener('click',()=>confirm.close());
  find('#newStart').addEventListener('click',()=>{
    if(!confirm.open||waiting||panel||!visible||level.party)return;
    confirm.close();
    globalThis.__cakeLibrary?.warm('opening');
    onNew();
  });
  // The HUD, the party controls and the character previews arrive with
  // the game. This screen can open first.
  const hudInert=on=>{const hud=document.querySelector('#play');if(hud)hud.inert=on};
  const roster=titleWardrobe(screen,level);
  let party;
  const room=value=>(party??=partyControls(level,{onTitle,onLeave}))(value);
  document.body.appendChild(screen);
  const planet=titleEarth(screen,level);
  screen.inert=true;
  let invite=codeFrom(new URLSearchParams(location.search).get('room')||'');
  let visible=false,waiting=false,panel=false;
  // Mobile keyboards can shrink the visual viewport without resizing
  // the game. Keep the code and submit button together above the keys.
  const area=window.visualViewport;
  function keyboard(){
    const small=visible&&panel&&area&&area.height<innerHeight-90;
    screen.classList.toggle('typing',!!small);
    if(!small)return;
    screen.style.setProperty('--keys-top',area.offsetTop+'px');
    screen.style.setProperty('--keys-height',area.height+'px');
  }
  area?.addEventListener('resize',keyboard);
  area?.addEventListener('scroll',keyboard);
  function focus(node){
    // A sandboxed game may only request focus after the player has
    // interacted. The menu's own controls remain in the tab order.
    if(parent!==window&&navigator.userActivation?.hasBeenActive===false)return;
    node.focus({preventScroll:true});
  }
  function update(){
    times.disabled=find('#menuGraphics').disabled=find('#menuLanguage').disabled=waiting;
    fresh.disabled=play.disabled=coop.disabled=code.disabled=back.disabled=roster.button.disabled=waiting;
    host.disabled=waiting||level.route.here.ratio===1;
    join.disabled=waiting||!valid(code.value);
    screen.setAttribute('aria-busy',String(waiting));
  }
  function message(text='',pending=false){
    waiting=pending;
    status.textContent=text;
    update();
  }
  function page(next){
    panel=next;
    screen.classList.toggle('party',next);
    find('.titleChoices').hidden=next;
    find('.titleParty').hidden=!next;
    back.hidden=!next;
    fresh.hidden=next||level.route.guest||!(level.route.score.bites||level.route.here.ratio>=1);
    message();
    keyboard();
    if(!next)focus(coop);
    else if(!join.disabled)focus(join);
    else focus(host.disabled||code.value?code:host);
  }
  function show(){
    roster.refresh();
    paintSound();
    const {score,here,canSave}=level.route,won=here.ratio>=1;
    const bites=score.bites;
    const label=play.querySelector('b'),detail=play.querySelector('small');
    label.textContent=won?'See results':bites?'Continue':'Play';
    play.setAttribute('aria-label',label.textContent);
    if(bites)play.setAttribute('aria-describedby','menuSave');
    else play.removeAttribute('aria-describedby');
    detail.hidden=!bites;
    if(bites){
      const count=bites.toLocaleString('en-US')+(bites===1?' scoop':' scoops');
      const save=[count,won?'100% eaten':sizeText(here.size)];
      if(!canSave)save.splice(1,1,'This tab only');
      else if(here.seconds>1&&!here.priorRun&&save.join('').length<17)save.push(duration(here.seconds));
      detail.textContent=save.join(' · ');
    }
    find('#roomHow').textContent=(won?'You finished your Earth. Join a friend’s game.':
      'Up to 4 players. Only the host’s save changes.')+' '+
      {local:'Join in another tab here. For other devices, open Start Co-op.',
        network:'Share a code with friends on the same network.',
        patch:'Share a code or link with friends.'}[roomMode()];
    visible=true;
    hudInert(true);
    screen.inert=false;
    document.body.classList.add('atTitle');
    code.value=valid(invite)?invite:'';
    invite='';
    page(!!code.value);
    planet.show();
    mix.title(true);
    if(!panel)focus(screen);
  }
  // On Patch, an invite link or a reload names the room it came from.
  launchRoom().then(room=>{
    if(!valid(room)||invite||code.value)return;
    if(!visible||waiting||panel||confirm.open)invite=room;
    else{code.value=room;page(true)}
  });
  function hide(){
    confirm.close();
    mix.title(false);
    planet.hide();
    roster.close();
    visible=false;
    if(screen.contains(document.activeElement))document.activeElement.blur();
    screen.inert=true;
    hudInert(false);
    document.body.classList.remove('atTitle');
  }
  function error(text){
    if(!visible)show();
    message(text);
    if(panel){
      focus(code);
      code.select();
    }
  }
  play.addEventListener('click',()=>onPlay());
  coop.addEventListener('click',()=>page(true));
  back.addEventListener('click',()=>page(false));
  host.addEventListener('click',()=>onHost());
  function input(){
    const cleaned=codeFrom(code.value).replace(/[^A-Z0-9]/g,'').slice(0,6);
    if(cleaned!==code.value){
      const caret=code.selectionStart;
      code.value=cleaned;
      code.setSelectionRange(caret,caret);
    }
    message();
  }
  code.addEventListener('input',input);
  code.addEventListener('paste',event=>{
    const text=event.clipboardData?.getData('text');
    if(!text||!/^https?:\/\//i.test(text.trim()))return;
    event.preventDefault();
    code.value=codeFrom(text);
    input();
  });
  find('form').addEventListener('submit',event=>{
    event.preventDefault();
    if(!join.disabled)onJoin(code.value);
  });
  // Prevent an initial Space, held movement keys or text input reaching
  // the first-person bindings on window. Tab stays inside the title.
  document.addEventListener('keydown',event=>{
    if(!visible||roster.open||document.getElementById('graphicsPanel')?.open)return;
    event.stopPropagation();
    if(event.metaKey||event.altKey||event.ctrlKey||event.isComposing)return;
    const {key}=event;
    if(event.target.tagName==='SELECT'&&key!=='Tab')return;
    if(event.code==='KeyM'&&event.target!==code){
      if(!event.repeat)mute();
      return;
    }
    if(waiting)return;
    if(key==='Escape'&&panel){
      event.preventDefault();
      page(false);return;
    }
    const options=screen.classList.contains('typing')?[]:[times,find('#menuLanguage'),sound,find('#menuGraphics')];
    const keys=(panel?[host,code,join,back]:[play,coop,fresh])
      .concat(roster.button,options)
      .filter(node=>node&&!node.disabled&&node.offsetWidth);
    if(!keys.length)return;
    const i=keys.indexOf(document.activeElement);
    if(i===-1&&(key==='Enter'||key===' ')){
      event.preventDefault();
      if(!event.repeat)keys[0].click();
      return;
    }
    if(key==='Tab'||key==='ArrowUp'||key==='ArrowDown'){
      const previous=key==='ArrowUp'||key==='Tab'&&event.shiftKey;
      event.preventDefault();
      const step=previous?-1:1;
      const index=i<0?(previous?keys.length-1:0):(i+keys.length+step)%keys.length;
      focus(keys[index]);
    }
  });
  return {screen,show,hide,retry,progress,animate:planet.ready,busy:text=>message(text,true),ready:()=>message(),error,room,
    seat:()=>hudInert(true),get open(){return visible}};
}

