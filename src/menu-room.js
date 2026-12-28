// Keep invitations accessible both at the screen edge and in Settings
// when the mouse is captured. Copy only in response to an explicit press.
export const partyMark='<svg class="symbol" aria-hidden="true" viewBox="0 0 28 24" fill="currentColor">'+
  '<circle cx="9.6" cy="7.1" r="4.9"/><circle cx="21.6" cy="8.7" r="3.65"/>'+
  '<path d="M.5 19c.2-4 4.2-5.7 9.1-5.7 5.4 0 9.1 2.1 9.1 5.7 0 2.7-1.9 2.9-9 2.9s-9.3-.3-9.2-2.9Zm19-5.2c5.2-1.9 10.2 3.9 7.1 6.4-.5.5-2 .8-6 .8 1-2.3.1-5-.9-6.2Z"/></svg>';
const home='<svg class="symbol" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="M2 11 12 2l10 9M5 9v12h5v-7h4v7h5V9"/></svg>';
const copy='<svg class="symbol" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 4v-.5a1 1 0 0 0-1-1H5A2.5 2.5 0 0 0 2.5 5v10a1 1 0 0 0 1 1H4"/></svg>';

async function copyText(button,text){
  try{
    if(navigator.clipboard){
      await navigator.clipboard.writeText(text);
      return true;
    }
  }catch{}
  // Browsers on a local network can lack the secure clipboard API.
  // Place the selection *inside* an open modal to keep it focusable.
  if(!button.isConnected)return false;
  const input=document.createElement('input');
  input.readOnly=true;input.value=text;
  input.style.cssText='position:fixed;inset:0;width:1px;opacity:0;pointer-events:none';
  button.parentElement.appendChild(input);
  input.select();
  try{return document.execCommand('copy')}catch{return false}
  finally{input.remove();button.focus({preventScroll:true})}
}

function action(id){
  const button=document.createElement('button');
  button.id=id;button.type='button';return button;
}
export function partyControls(level,{onTitle,onLeave}){
  const hud=document.querySelector('#play'),panel=hud.querySelector('#contents');
  const pause=hud.querySelector('#dialog');
  const counter=action('roomChip'),exit=action('menuTitle'),invite=action('roomInvite'),end=action('endRoom');
  const summary=hud.querySelector('#ending .finalActions');
  let active=null,confirm=false,timer=0;
  counter.hidden=end.hidden=true;
  counter.innerHTML=partyMark+'<span></span><b></b>'+copy;
  invite.innerHTML=copy+'<span></span>';
  counter.querySelector('b').setAttribute('aria-live','polite');
  hud.appendChild(counter);
  summary?.appendChild(end);
  function leaveText(){return active.host?'Close room':'Leave room'}
  function render(){
    if(!active)return;
    const {code,count,max=4,link,share}=active;
    const label=link||share?'Copy invite link':'Copy room code';
    counter.title=label;
    counter.setAttribute('aria-label',count+' of '+max+' players. Room '+code+'. '+label);
    counter.querySelector('span').textContent=count+'/'+max;
    counter.querySelector('b').textContent=code;
    invite.querySelector('span').textContent=label+' · '+code;
  }
  async function share(event){
    const game=active;
    if(!game)return;
    const button=event.currentTarget;
    // Patch copies the invite from its own page. The code still works
    // if that isn't possible.
    const sent=game.share?await game.share().catch(()=>null):null;
    const copied=sent?.copied||await copyText(button,sent?.link||game.link||game.code);
    if(game.code!==active?.code)return;
    counter.querySelector('b').textContent=copied?'Copied':game.code;
    invite.querySelector('span').textContent=copied?'Copied!':'Room code · '+game.code;
    clearTimeout(timer);
    timer=setTimeout(render,1600);
  }
  function controls(){
    confirm=false;
    if(!pause.classList.contains('preferences'))return;
    const header=panel.querySelector('.benchHeader'),reset=panel.querySelector('#reset');
    if(!header||!reset)return;
    const stats=header.querySelector('span');
    if(stats&&stats.parentElement===header)stats.hidden=true;
    reset.hidden=!!active;
    exit.innerHTML=active?partyMark+leaveText():home+'Main menu';
    if(active){
      header.appendChild(invite);
      reset.before(exit);
    }else{
      invite.remove();
      header.appendChild(exit);
    }
  }
  function leave(){
    level.game.ui.close();
    onLeave();
  }
  counter.addEventListener('click',share);
  invite.addEventListener('click',share);
  end.addEventListener('click',leave);
  exit.addEventListener('click',()=>{
    if(!active){
      level.game.ui.close();
      onTitle();return;
    }
    if(active.host&&active.count>1&&!confirm&&level.route.here.ratio<1){
      confirm=true;
      exit.textContent='Close for everyone?';
      return;
    }
    leave();
  });
  // The controls panel is rebuilt when the player switches tabs. Bind
  // the title action only to its outer content, never to stats updates.
  new MutationObserver(controls).observe(panel,{childList:true});
  return value=>{
    const before=active;
    if(value&&before&&value.host===before.host&&value.code===before.code&&value.count===before.count&&
      value.max===before.max&&value.link===before.link)return;
    active=value?{...value}:null;
    counter.hidden=end.hidden=!active;
    if(active){
      if(!before||value.host!==before.host)end.innerHTML=partyMark+leaveText();
      render();
    }
    if(active?.host!==before?.host||!!before!==!!active)controls();
  };
}

