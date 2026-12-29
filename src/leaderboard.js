import {icon,button} from './interface.js';
import {partyMark} from './menu-room.js';
import {clockText,runMode} from './finish-times.js';
import globe from './interface/title/globe.webp';

const solo='<svg class="symbol" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="7" r="5"/><path d="M3 20c0-5 4-7 9-7s9 2 9 7c0 2-4 2-9 2s-9 0-9-2"/></svg>';
const prize=`<svg class="prize" viewBox="0 0 72 66" aria-hidden="true">
  <defs><linearGradient id="goldCup"><stop stop-color="#ffe4a1"/><stop offset=".33" stop-color="#fff3ba"/><stop offset=".67" stop-color="#ffc153"/><stop offset="1" stop-color="#ec8436"/></linearGradient></defs>
  <g transform="rotate(-9 36 35)" stroke-linejoin="round">
    <path d="M23 16H11q0 18 18 18m19-18h12q0 18-18 18" fill="none" stroke="#ffbc57" stroke-width="5"/>
    <path fill="url(#goldCup)" d="M18 9h35q0 30-14 33v7l9 4v5H23v-5l10-4v-7Q18 39 18 9"/>
    <path d="M18 10h35M23 56h25" stroke="#ffdc82" stroke-width="5" stroke-linecap="round"/>
    <path fill="#ce672f" d="m36 16 3 6 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1z"/>
  </g>
  <path fill="#fff5c5" d="m58 36 2 7 6 2-6 2-2 7-2-7-6-2 6-2zM9 3l1.5 5L15 9l-4.5 1.5L9 16l-1.5-5.5L3 9l4.5-1z"/>
</svg>`;

function row({rank,player,value},mine){
  const item=document.createElement('li');
  item.className='timeRow';
  item.dataset.place=String(rank);
  item.innerHTML='<b></b><bdi translate="no"></bdi><strong></strong>';
  item.firstChild.textContent=String(rank);
  if(!(player.name||player.handle))item.children[1].removeAttribute('translate');
  item.children[1].textContent=player.name||player.handle||'Player';
  item.lastChild.textContent=clockText(value);
  if(player.id===mine)item.setAttribute('aria-current','true');
  return item;
}

// A separate native dialog keeps the underlying title, pause menu or
// results intact, even when the street is still loading in the background.
export function leaderboard(route,players=1){
  const panel=document.createElement('dialog');
  panel.id='timeBoard';
  panel.setAttribute('aria-labelledby','timesTitle');
  panel.innerHTML=`
    <header>${prize}<div><h2 id="timesTitle">Leaderboard</h2><p>Fastest time to eat Earth</p></div>
      ${button('timesRefresh','Refresh',icon('again'))}
      ${button('timesClose','Close',icon('x'))}
    </header>
    <div class="timeSwitch">
      <button type="button" data-mode="solo">${solo}Solo</button>
      <button type="button" data-mode="coop">${partyMark}Co-op</button>
    </div>
    <p class="timeRule"></p>
    <section class="timeResults" aria-live="polite">
      <div class="timeMessage"><img alt="" draggable="false"><b></b></div>
      <ol tabindex="0" aria-labelledby="timesTitle" hidden></ol>
    </section>
    <footer>
      <div><span id="timesBest"></span><small role="status"></small></div>
      <b id="timesRank"></b><strong></strong>
      <button id="timesSign" type="button" hidden>Sign in to rank</button>
    </footer>`;
  const find=q=>panel.querySelector(q);
  const list=find('ol'),box=find('.timeMessage'),status=find('small');
  const tabs=panel.querySelectorAll('[data-mode]'),refresh=find('#timesRefresh'),sign=find('#timesSign');
  const {times}=route;
  let mode=players>1?'coop':runMode(route),read=0,timer;
  find('img').src=globe;
  function message(text){
    box.hidden=false;list.hidden=true;
    box.lastElementChild.textContent=text;
  }
  function personal(local,id,rank){
    find('#timesBest').textContent=id?'Your best':'On this device';
    find('#timesRank').textContent=rank?'#'+rank:'';
    find('footer strong').textContent=clockText(local?.time);
    status.textContent='';
  }
  async function show(next,again=false){
    const n=++read;
    clearTimeout(timer);
    mode=next;
    for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.mode===mode));
    find('.timeRule').textContent=mode==='solo'?'Only active play counts.':'Everyone at the finish shares the host’s time.';
    if(!again){
      personal(null,true);
      list.replaceChildren();
      message('Loading times…');
      sign.hidden=true;
    }
    refresh.disabled=true;
    try{
      const data=await times.load(mode);
      if(n!==read||!panel.open)return;
      const {entries,id,local,updating,rank,offline,failed,offer}=data;
      personal(local,id,updating||local?.pending?null:rank);
      sign.textContent=offer?'Submit '+clockText(offer):'Sign in to rank';
      sign.hidden=!!id&&!offer||!!offline;
      sign.dataset.offer=offer||'';
      if(failed){
        if(again&&list.children.length)status.textContent='Couldn’t load times. Try refreshing.';
        else message('Couldn’t load times. Try refreshing.');
        return;
      }
      if(offline){
        message('Open the game on Patch to see global times.');
        refresh.hidden=true;
        return;
      }
      if(!entries.length)message(updating?'Updating rankings…':local?.pending?'Saved here. Refresh to retry.':'Be the first to finish!');
      else{
        const top=again?list.scrollTop:0;
        box.hidden=true;list.hidden=false;
        list.replaceChildren(...entries.map(e=>row(e,id)));
        list.scrollTop=top;
      }
      if(local?.pending&&entries.length)status.textContent='Saved here. Refresh to retry.';
      else if(updating){
        if(entries.length)status.textContent='Updating rankings…';
        // Patch may serve its previous snapshot for up to 15 seconds.
        if(!again)timer=setTimeout(()=>show(mode,true),16000);
      }
    }catch{
      if(n!==read||!panel.open)return;
      const local=times.get(null,mode);
      if(local&&!again)personal(local,null);
      if(!again||!list.children.length)message('Couldn’t load times. Try refreshing.');
      else status.textContent='Couldn’t load times. Try refreshing.';
    }finally{if(n===read)refresh.disabled=false}
  }
  sign.onclick=async()=>{
    sign.disabled=true;
    try{await times.signIn(mode,Number(sign.dataset.offer)||undefined);if(panel.open)show(mode)}
    catch{status.textContent='Couldn’t sign in. Try again.'}
    finally{sign.disabled=false}
  };
  refresh.onclick=()=>show(mode,!!list.children.length);
  find('#timesClose').onclick=()=>panel.close();
  for(const tab of tabs)tab.onclick=()=>{if(mode!==tab.dataset.mode)show(tab.dataset.mode)};
  for(const key of ['keydown','keyup'])panel.addEventListener(key,e=>e.stopPropagation());
  panel.addEventListener('close',()=>{read++;clearTimeout(timer);panel.remove()},{once:true});
  document.body.appendChild(panel);
  panel.showModal();
  find('[data-mode="'+mode+'"]').focus({preventScroll:true});
  show(mode);
}
