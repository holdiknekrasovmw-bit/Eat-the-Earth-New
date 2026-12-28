import {icon} from './interface.js';
import {tools,toolSlot,toolKey} from './cutlery.js';
import {calories} from './journey.js';
import {portraits} from './portraits.js';

// The cabinet, HUD and restore screen all show the fitted model.
export function toolArt(item){
  return '<svg class="cutlery" viewBox="0 0 100 100" aria-hidden="true"><image width="100" height="100" href="'+portraits[item.slot-1]+'"/></svg>';
}

// The utensil and hand grow with the player. Jaw and other bonuses
// affect the cut, so don't use bite width to measure the actual steel.
const lengthFormat=new Intl.NumberFormat('en-US',{maximumSignificantDigits:3});
export function toolLength(item,size){
  const mm=item.length*size;
  if(mm>=1e9)return Math.round(mm/1e6).toLocaleString('en-US')+' km';
  if(mm>=999500)return lengthFormat.format(mm/1e6)+' km';
  return mm>=999.5?lengthFormat.format(mm/1000)+' m':lengthFormat.format(mm/10)+' cm';
}

export function target(f,g){
  const goal=calories(f.goal);
  return {hint:'Reach '+goal+' calories',progress:calories(g.total,true)+' / '+goal,ratio:g.total/f.goal};
}
function unlock(t){
  return `<span>${t.hint}</span><small>${t.progress}</small><span class="meter"><i style="width:${100*t.ratio}%"></i></span>`;
}
export function drawer({route,$,paper,open,close,tabs,connect,getPanel,footer}){
  const book=route.extras,g=book.gear,button=$('utensils');
  const goal=$('toolGoal'),status=$('toolStatus'),line=$('toolLine');
  let pictured=null;
  function stats(){
    const next=g.next,item=g.current;
    if(item!==pictured){
      pictured=item;
      $('toolPicture').innerHTML=toolArt(item);
      goal.textContent=item.name;
    }
    const first=!route.here.events.length&&item.id==='dessert';
    const touch=matchMedia('(pointer:coarse)').matches;
    button.classList.toggle('complete',!next||first);
    if(next){
      const t=target(next,g);
      status.textContent=first?(touch?'Tap to switch':'Q to switch'):next.name+' · '+calories(next.goal)+' calories';
      line.style.width=Math.min(100,100*t.ratio)+'%';
      button.title='Tools (F) · '+t.hint+' for the '+next.name+' · '+t.progress;
    }else{
      status.textContent=touch?'Tap to switch':'Q to switch';
      button.title='Tools (F) · Q to switch · '+item.hint;
    }
    const fresh=g.latest;
    button.classList.toggle('newTool',!!fresh);
    if(fresh&&!next){
      status.textContent='New · '+fresh.name;
      button.title='Tools (F) · '+status.textContent;
    }
    button.setAttribute('aria-label',item.name+' · '+button.title);
  }
  // Match the pointer target to the curved sector. A local bounding box
  // also keeps the centre of each keyboard target inside the visible slice.
  function wedge(slot){
    const step=2*Math.PI/tools.length,angle=step*(slot-1);
    const point=(a,r)=>[50+r*Math.sin(a),50-r*Math.cos(a)];
    const curve=(r,dir)=>Array.from({length:19},(_,i)=>point(angle+dir*step*.481*(i/9-1),r));
    const points=[...curve(49.6,1),...curve(25,-1)];
    const axis=i=>{
      const values=points.map(p=>p[i]),lo=Math.min(...values),span=Math.max(...values)-lo;
      const at=location=>(100*(location[i]-lo)/span).toFixed(3)+'%';
      return {lo:lo+'%',span:span+'%',at};
    };
    const x=axis(0),y=axis(1),center=point(angle,35.05),number=point(angle,46.35);
    return 'left:'+x.lo+';top:'+y.lo+';width:'+x.span+';height:'+y.span+
      ';--cx:'+x.at(center)+';--cy:'+y.at(center)+';--nx:'+x.at(number)+';--ny:'+y.at(number)+
      ';--turnTool:'+(angle-Math.PI/4)+'rad;clip-path:polygon('+points.map(p=>x.at(p)+' '+y.at(p)).join(',')+')';
  }
  function sector(f){
    const owned=g.owned(f),active=g.current===f;
    const t=owned?null:target(f,g);
    const note=t?t.hint+' · '+t.progress:'';
    const description=f.name+' · '+toolLength(f,route.absolute);
    return `<article class="utensil${active?' selected':owned?'':' pending'}" data-tool="${f.id}" style="${wedge(f.slot)}"
        ${owned?'':'tabindex="0" role="button" aria-label="'+description+' locked. '+note+'"'}>
      <div class="enamel">${toolArt(f)}</div>
      <span class="slotNo${g.unseen(f)?' freshSlot':''}">${owned?toolKey(f.slot):icon('lock')}</span>
      ${owned?`<button type="button" class="equipSlot" id="use-${f.id}" aria-label="Equip ${description}" aria-keyshortcuts="${f.slot>10?'Shift+':''}${f.slot%10}"
        aria-pressed="${active}"></button>`:''}
    </article>`;
  }
  let showing;
  function inspect(item){
    if(showing===item||!$('inspection'))return;
    showing=item;
    $('toolNote').textContent=unlocked();
    const degrees=360*(item.slot-1)/tools.length;
    const hub=$('showpiece');
    const prior=Number(hub.dataset.turn??degrees);
    const turn=degrees+360*Math.round((prior-degrees)/360);
    hub.dataset.turn=turn;
    hub.style.setProperty('--turn',turn+'deg');
    const owned=g.owned(item),current=item===g.current,t=owned?null:target(item,g);
    const label=current?'Equipped':owned?'Available':'Locked';
    hub.innerHTML=toolArt(item);
    $('inspection').innerHTML=`
      <div class="toolData">
        <div class="eyebrow">${owned?current?icon('tick'):'':icon('lock')}${label}<em>·</em><span class="toolLength">${toolLength(item,route.absolute)}</span></div>
        <h3>${item.name}</h3><p>${item.hint}</p>
        <div class="toolUnlock">${t?unlock(t):
          `<span>${current?'In hand':'Equip'} <kbd>${toolKey(item.slot)}</kbd></span>`}</div>
      </div>`;
    for(const row of paper.querySelectorAll('.utensil'))row.classList.toggle('inspected',row.dataset.tool===item.id);
  }
  const unlocked=()=>tools.filter(g.owned).length+' of '+tools.length+' unlocked';
  function select(item){
    // Preserve focus and the wheel's position when changing tools.
    for(const button of paper.querySelectorAll('.equipSlot')){
      const on=button.id==='use-'+item.id;
      button.closest('.utensil').classList.toggle('selected',on);
      button.setAttribute('aria-pressed',String(on));
    }
    showing=null;inspect(item);
    const current=$('use-'+item.id);
    current.focus({preventScroll:true});
    return current;
  }
  function render(){
    paper.innerHTML=tabs('forks')+
      '<header class="benchHeader"><h2>Tools</h2><span id="toolNote" role="status">'+unlocked()+'</span></header>'+
      '<div class="toolLayout"><div class="forkGrid"><div id="showpiece" aria-hidden="true"></div>'+tools.map(sector).join('')+'</div><div id="inspection" aria-live="polite"></div></div>'+
      footer(matchMedia('(pointer:coarse)').matches?'Tap a tool or slide from the center.':'Drag from the center, cycle with Q or press 1–9, 0 or Shift + 1–5.');
    // Open on the new tool's details, without changing the player's grip.
    // The wheel keeps its gold slot markers for this visit.
    connect();showing=null;inspect(g.latest||g.current);
    if(g.reviewed()){stats();route.save()}
    const grid=paper.querySelector('.forkGrid');
    const active=()=>inspect(g.current);
    // Quick selection works from the centre and from an existing slot.
    // A normal tap or click still goes to the real button in each wedge.
    let drag=null;
    function aim(e){
      const b=grid.getBoundingClientRect(),x=e.clientX-b.left-b.width/2,y=e.clientY-b.top-b.height/2;
      if(Math.hypot(x,y)<.18*b.width)return null;
      const n=tools.length;
      return tools[(n+Math.round(Math.atan2(x,-y)*n/(2*Math.PI)))%n];
    }
    grid.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0)return;
      drag={x:e.clientX,y:e.clientY,id:e.pointerId,moved:false};
    });
    grid.addEventListener('pointermove',e=>{
      if(e.pointerId!==drag?.id)return;
      if(!drag.moved){
        if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<8)return;
        drag.moved=true;grid.setPointerCapture(e.pointerId);
      }
      inspect(aim(e)||g.current);
    });
    grid.addEventListener('pointerup',e=>{
      if(e.pointerId!==drag?.id)return;
      const moved=drag.moved;
      drag=null;
      if(!moved)return;
      const f=aim(e);
      if(!f){active();return}
      if(!g.owned(f)){inspect(f);return}
      if(book.equip(f.id)){stats();select(f)}
    });
    grid.addEventListener('pointercancel',()=>{drag=null;active()});
    grid.addEventListener('pointerleave',e=>{
      if(!drag?.moved&&e.pointerType!=='touch')active();
      if(!grid.hasPointerCapture(e.pointerId))drag=null;
    });
    grid.addEventListener('focusout',e=>{if(!grid.contains(e.relatedTarget))active()});
    for(const f of tools){
      const row=grid.querySelector('[data-tool="'+f.id+'"]');
      row.addEventListener('pointerenter',()=>inspect(f));
      row.addEventListener('focusin',()=>inspect(f));
      if(!g.owned(f)){
        row.onclick=()=>inspect(f);
        row.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();inspect(f)}};
        continue;
      }
      const equip=$('use-'+f.id);
      equip.onclick=()=>{
        if(!book.equip(f.id))return;
        stats();select(f);
      };
    }
  }
  function show(){
    if(getPanel()==='forks'){close();return}
    open('forks');render();paper.scrollTop=0;paper.focus({preventScroll:true});
  }
  function cycle(steps,slot){
    const owned=tools.filter(g.owned);
    const start=tools[slot-1]||g.current;
    if(!g.owned(start))return {locked:target(start,g).hint,tool:start};
    const n=owned.length,index=owned.indexOf(start);
    const f=owned[((index+steps)%n+n)%n];
    if(book.equip(f.id)){stats();return {tool:f}}
  }
  // Keyboard selection works in the wheel as well as in play. Keep
  // events scoped to this dialog when a player visits a different scale.
  $('dialog').addEventListener('keydown',e=>{
    if(getPanel()!=='forks'||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
    const direction={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1}[e.code];
    if(direction){
      e.preventDefault();e.stopPropagation();
      const next=tools[(tools.indexOf(showing||g.current)+direction+tools.length)%tools.length];
      const target=$('use-'+next.id)||paper.querySelector('[data-tool="'+next.id+'"]');
      target.focus({preventScroll:true});inspect(next);
      return;
    }
    const slot=toolSlot(e);
    if(!slot&&e.code!=='KeyQ')return;
    e.preventDefault();e.stopPropagation();
    const {tool:f,locked}=cycle(slot?0:e.shiftKey?-1:1,slot);
    if(locked){
      const card=paper.querySelector('[data-tool="'+f.id+'"]');
      inspect(f);card.scrollIntoView({block:'nearest'});
      $('toolNote').textContent=f.name+' · '+locked;
      card.classList.remove('nudge');void card.offsetWidth;card.classList.add('nudge');
      return;
    }
    select(f).closest('.utensil').scrollIntoView({block:'nearest'});
  });
  button.onclick=()=>{button.blur();show()};
  return {stats,show,cycle,render};
}
