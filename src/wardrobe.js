import {neighbors,neighborFor} from './neighbors.js';
import {icon,keycap} from './interface.js';
import hal from './interface/hal.webp';
import nia from './interface/nia.webp';
import mack from './interface/mack.webp';
import dot from './interface/dot.webp';

// Static renders match the same rigs at rest, including in reduced motion.
const art={hal,nia,mack,dot};
function cameo(look){
  return `<span class="cameo ${look.id}"><img draggable="false" src="${art[look.id]}" alt=""></span><span>Character</span>`;
}
export function portraitButton(id){
  const look=neighborFor(id);
  return `<button id="character" type="button" title="Choose a character (P)" aria-label="Change character, now playing as ${look.name}" aria-keyshortcuts="P">
    ${cameo(look)}${keycap('P')}</button>`;
}
function lineup(prefix){
  return `<div class="neighbors" role="radiogroup" aria-label="Choose your character">
    ${neighbors.map(c=>`<button type="button" id="${prefix}-${c.id}" role="radio" aria-label="${c.name}" tabindex="-1">
      <span class="standee"><img draggable="false" alt="" src="${art[c.id]}"></span>
      <span class="signature">${icon('tick')}${c.name}</span></button>`).join('')}
  </div>`;
}
// Both entry points share the same live studio, chosen tool, keyboard
// behavior and first-person appearance. Only in-game changes save a world.
function connectLineup(paper,route,wear,preview,saveWorld){
  const list=paper.querySelector('.neighbors'),name=paper.querySelector('#playerName');
  const choices=[...list.children];
  let selected=neighbors.indexOf(neighborFor(route.here.character));
  const react=preview(list,route.extras.gear.current.id,selected);
  function choose(i,commit=true){
    react?.(i);
    const c=neighbors[i];
    if(commit&&route.here.character!==c.id){
      route.selectCharacter(c.id);
      wear(c.id);
      if(saveWorld)route.save();
    }
    selected=i;
    if(name)name.textContent=c.name;
    choices.forEach((b,j)=>{
      b.setAttribute('aria-checked',String(i===j));
      b.tabIndex=i===j?0:-1;
    });
    choices[i].focus({preventScroll:true});
  }
  choices.forEach((b,i)=>b.onclick=()=>choose(i));
  list.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    const vertical=choices[0].offsetTop!==choices[2].offsetTop?2:1;
    const inc={ArrowLeft:-1,ArrowRight:1,ArrowUp:-vertical,ArrowDown:vertical,Home:-selected,End:choices.length-1-selected}[e.key];
    if(inc==null)return;
    e.preventDefault();e.stopPropagation();
    choose((selected+inc+choices.length)%choices.length);
  };
  choose(selected,false);
}
export function wardrobe({paper,route,tabs,footer,connect,wear,preview}){
  paper.innerHTML=tabs('characters')+`
    <header class="benchHeader"><h2>Characters</h2>
      <span aria-live="polite">Playing as <b id="playerName"></b></span></header>
    ${lineup('play')}`+footer('Switch anytime. You keep your size, tools and upgrades.',false);
  connect();
  connectLineup(paper,route,wear,preview,true);
}
export function titleWardrobe(screen,level){
  const {route}=level;
  const button=screen.querySelector('#menuCharacter');
  const dialog=document.createElement('dialog');
  dialog.id='menuWardrobe';
  dialog.setAttribute('aria-labelledby','menuWardrobeTitle');
  screen.appendChild(dialog);
  function refresh(){
    const look=neighborFor(route.here.character);
    button.setAttribute('aria-label','Change character, now playing as '+look.name);
    button.innerHTML=cameo(look)+icon('next');
  }
  function close(){
    if(!dialog.open)return;
    dialog.close();
    dialog.replaceChildren(); // Disconnect the animated previews when leaving.
    screen.classList.remove('choosingCharacter');
    refresh();
    button.focus({preventScroll:true});
  }
  button.onclick=()=>{
    if(dialog.open)return;
    dialog.innerHTML=`<h2 id="menuWardrobeTitle">Choose your character</h2>
      ${lineup('menu')}
      <button type="button" class="titleKey" id="menuDone">${icon('tick')}Done</button>`;
    const done=dialog.querySelector('#menuDone');
    done.onclick=()=>{
      // Accepting the highlighted default is also a choice. Otherwise
      // joining a room could assign a different character after Done.
      if(!route.here.character)route.selectCharacter(neighbors[0].id);
      close();
    };
    screen.classList.add('choosingCharacter');
    dialog.showModal();
    // Before the game has loaded, the still portraits stand in and the
    // choice is only recorded. The game puts it on when it starts.
    connectLineup(dialog,route,id=>level.game?.wear(id),
      (...args)=>level.game?.ui.previewCharacters(...args),false);
  };
  dialog.addEventListener('cancel',e=>{e.preventDefault();close()});
  dialog.addEventListener('click',e=>{if(e.target===dialog)close()});
  dialog.addEventListener('keydown',e=>{
    // Keep keyboard focus within the two stops in the roster, including
    // when the native dialog would otherwise focus the browser toolbar.
    if(e.key==='Tab'){
      e.preventDefault();
      const done=dialog.querySelector('#menuDone');
      (document.activeElement===done?dialog.querySelector('[aria-checked=true]'):done).focus({preventScroll:true});
    }
    e.stopPropagation();
  });
  return {button,refresh,close,get open(){return dialog.open}};
}
