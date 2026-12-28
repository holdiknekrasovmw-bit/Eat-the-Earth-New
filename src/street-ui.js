import {neighbors} from './neighbors.js';
import {tools,toolSlot} from './cutlery.js';
import {icon,keycap} from './interface.js';
import {toolArt} from './cutlery-ui.js';
import {clamp} from './lib.js';

// The preview has no access to the live game or storage. Buttons, touch
// and keyboard all operate the same four rigs on the actual block.
export function streetUI(canvas,state,setup,pick,clean){
  const wrap=document.createElement('main');
  wrap.id='streetMenu';
  document.body.appendChild(wrap);
  const names=['All',...neighbors.map(n=>n.name)];
  wrap.innerHTML=`
    <header><h1>Neighbors</h1><span>Drag to turn <i>·</i> Tap a neighbor to look closer</span></header>
    <div class="poses">
      <button id="toggleFoley" type="button" title="Sound (S)"></button>
      <button id="poseWalk" type="button" title="Walk (W)">Walk ${keycap('W')}</button>
      <button id="poseBite" type="button" title="Scoop and eat (Space)">Eat ${keycap('Space')}</button>
      <button id="poseSample" type="button" aria-keyshortcuts="M Shift+M" title="Scoop a piece from a mailbox (M) · Half speed (Shift+M)">Mailbox ${keycap('M')}</button>
    </div>
    <div class="chooseTool">
      <button id="previousTool" aria-label="Previous utensil" title="Previous utensil (Shift Q)">${icon('next')}</button>
      <button id="showTool" title="Next utensil (Q)"></button>
      <button id="nextTool" aria-label="Next utensil" title="Next utensil (Q)">${icon('next')}</button>
    </div>
    <nav aria-label="Compare characters">${names.map((n,i)=>`<button id="show-${i-1}">${n}</button>`).join('')}</nav>
    <div class="framing">
      <button id="closeUp" type="button" title="Zoom (Z)">${icon('sight')} <span>Close up</span></button>
      <button id="faceMe" type="button" title="Face forward (R)">${icon('again')} Front</button>
    </div>`;
  wrap.hidden=clean;
  const byID=id=>wrap.querySelector('#'+id);
  const all=[...wrap.querySelectorAll('nav button')];
  let last=0,lastTool=-1,lastHeld=-1,muted;
  function show(i){
    if(i>=0)last=i;
    if(i>=0&&state.sample&&state.selected!==i)sample(i);
    else setup({selected:i,zoom:i<0?0:state.zoom});
  }
  function sample(i=state.selected<0?last:state.selected,half=false){
    if(state.sample&&state.eating&&i===state.selected)return;
    last=i;
    const view=state.sample?{}:{zoom:innerWidth/innerHeight<.87?.32:.59,yaw:.836};
    setup({selected:i,...view,half,motion:'sample'});
  }
  function cycle(dir){show(((state.selected+1+dir+names.length)%names.length)-1)}
  const tool=i=>setup({tool:(i+tools.length)%tools.length});
  const pose=motion=>setup({motion});
  const zoom=value=>setup({selected:state.selected<0?last:state.selected,zoom:clamp(value,0,1)});
  const closer=()=>zoom(state.zoom>.51?0:1);
  const front=()=>setup({yaw:0});
  all.forEach((b,i)=>b.onclick=()=>show(i-1));
  const toggleSound=()=>setup({muted:!state.muted});
  byID('toggleFoley').onclick=toggleSound;
  byID('poseWalk').onclick=()=>pose('walk');
  byID('poseBite').onclick=()=>pose('bite');
  byID('poseSample').onclick=e=>sample(undefined,e.shiftKey);
  byID('previousTool').onclick=()=>tool(state.tool-1);
  byID('showTool').onclick=byID('nextTool').onclick=()=>tool(state.tool+1);
  byID('closeUp').onclick=closer;
  byID('faceMe').onclick=front;
  let tabFocus=false;
  window.addEventListener('pointerdown',()=>tabFocus=false,{capture:true});
  window.addEventListener('keydown',e=>{
    if(e.code==='Tab')tabFocus=true;
    if(e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.code==='Space'&&tabFocus&&e.target.matches('button'))return;
    if(e.code!=='Tab')tabFocus=false;
    if(e.repeat&&!e.code.startsWith('Arrow'))return;
    switch(e.code){
      case 'ArrowLeft':cycle(-1);break;
      case 'ArrowRight':cycle(1);break;
      case 'ArrowUp':zoom(state.zoom+.1);break;
      case 'ArrowDown':zoom(state.zoom-.1);break;
      case 'KeyA':setup({yaw:state.yaw-.18});break;
      case 'KeyD':setup({yaw:state.yaw+.18});break;
      case 'Space':pose('bite');break;
      case 'KeyW':pose('walk');break;
      case 'KeyS':toggleSound();break;
      case 'KeyM':sample(undefined,e.shiftKey);break;
      case 'KeyZ':closer();break;
      case 'KeyH':wrap.hidden=!wrap.hidden;break;
      case 'KeyQ':tool(state.tool+(e.shiftKey?-1:1));break;
      case 'KeyR':front();break;
      case 'Escape':
        if(wrap.hidden)wrap.hidden=false;
        else if(state.sample)setup({motion:'idle',zoom:0,yaw:0});
        else if(state.zoom>0)zoom(0);
        else show(-1);
        break;
      default:
        if(!toolSlot(e))return;
        tool(toolSlot(e)-1);
    }
    e.preventDefault();
  });
  let touch=null;
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0||!e.isPrimary)return;
    canvas.setPointerCapture(e.pointerId);
    touch={id:e.pointerId,x:e.clientX,y:e.clientY,from:state.yaw,drag:false};
  });
  canvas.addEventListener('pointermove',e=>{
    if(!touch||touch.id!==e.pointerId)return;
    const d=e.clientX-touch.x;
    touch.drag||=Math.hypot(d,e.clientY-touch.y)>5;
    if(touch.drag)setup({yaw:touch.from+d*5.6/Math.min(900,canvas.clientWidth)});
  });
  canvas.addEventListener('pointerup',e=>{
    if(!touch||touch.id!==e.pointerId)return;
    const {drag}=touch;touch=null;
    if(drag)return;
    if(wrap.hidden){wrap.hidden=false;return}
    const i=pick(e.clientX,e.clientY);
    if(i===-1)show(-1);
    else if(i===state.selected)closer();
    else show(i);
  });
  canvas.addEventListener('lostpointercapture',()=>touch=null);
  canvas.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey)return;
    e.preventDefault();
    zoom(state.zoom-.0035*e.deltaY*(e.deltaMode===1?22:1));
  },{passive:false});
  return ()=>{
    if(muted!==state.muted){
      muted=state.muted;
      const sound=byID('toggleFoley');
      sound.innerHTML=icon(muted?'muted':'hear');
      sound.setAttribute('aria-label',muted?'Turn sound on':'Mute sound');
    }
    all.forEach((b,i)=>b.setAttribute('aria-pressed',String(state.selected===i-1)));
    byID('poseSample').setAttribute('aria-pressed',String(state.sample&&state.eating));
    for(const motion of ['Walk','Bite']){
      const b=byID('pose'+motion);
      b.setAttribute('aria-pressed',String(motion==='Walk'?state.walking:state.eating&&!state.sample));
    }
    if(lastTool!==state.tool||lastHeld!==state.held){
      lastTool=state.tool;lastHeld=state.held;
      const chosen=tools[lastTool];
      const pending=state.held!==state.tool;
      const name=(pending?'Next · ':'')+chosen.name;
      byID('showTool').classList.toggle('queued',pending);
      byID('showTool').innerHTML=toolArt(chosen)+'<span>'+chosen.name+'</span>';
      byID('showTool').setAttribute('aria-label',name+'. Next utensil');
    }
    byID('closeUp').querySelector('span').textContent=state.zoom>.51?'Full body':'Close up';
  };
}
