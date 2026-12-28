import {upgrades as choices,ranks,bonus,holdBonus} from './tasting.js';
import {keys as flavorKeys} from './recipes.js';
import {tools as utensils,toolKey} from './cutlery.js';
import {toolArt,drawer} from './cutlery-ui.js';
import {diagram} from './anatomy.js';

import {icon} from './interface.js';

export function collection({wrapper,route,open,close,journal,places,menu,sizeText,getPanel}){
  const book=route.extras,$=id=>wrapper.querySelector('#'+id),paper=$('contents');
  let giftTimer=0;
  const choose=$('choose'),gift=$('gift');
  const tools=drawer({route,$,paper,open,close,tabs,connect,getPanel,footer});
  function footer(message,allowTest=true){
    const test=allowTest&&route.preview?'<button type="button" id="tryTools" aria-pressed="'+book.testing+'">'+
      (book.testing?'Exit tool test':'Try all tools')+'</button>':'';
    const label=route.here.ratio>=1?'See results':'Keep eating';
    return '<div class="benchFoot">'+test+'<span class="footHint">'+message+'</span><button class="primary" id="resumeBites">'+label+'</button></div>';
  }
  function stats(){
    tools.stats();
    const n=book.available;
    choose.querySelector('b').textContent=n?'+'+n:'';
    choose.classList.toggle('ready',n>0);
    choose.setAttribute('aria-label','Upgrades (U) · '+n+' available');
  }
  function tabs(active){
    return '<nav class="sugarTabs" aria-label="Game menu">'+[
      ['upgrades','Body','body','U'],['forks','Tools','fork','F',utensils.filter(book.gear.owned).length+'/'+utensils.length],
      ['book','Flavors','book','B',route.book.size+'/'+flavorKeys.length],['places','World','globe','G'],['preferences','Settings','gear']
    ].map(([id,title,glyph,key,count])=>`<button id="tab-${id}" type="button" aria-label="${title}" aria-pressed="${active===id}"
      ${key?'aria-keyshortcuts="'+key+'" title="'+title+' ('+key+')"':''}>
      ${icon(glyph)}<span>${title}</span>${count?'<b>'+count+'</b>':''}</button>`).join('')+'</nav>';
  }
  function connect(){
    if($('tryTools'))$('tryTools').onclick=()=>{
      if(!book.testGear())return;
      stats();
      if(getPanel()==='forks')tools.render();else showUpgrades();
      $('tryTools').focus({preventScroll:true});
    };
    if($('resumeBites'))$('resumeBites').onclick=close;
    for(const [id,fn] of Object.entries({upgrades,forks:tools.show,book:journal,places,preferences:menu})){
      const tab=$('tab-'+id);
      tab.onclick=()=>{if(getPanel()!==id)fn()};
    }
  }
  const byID=Object.fromEntries(choices.map(u=>[u.id,u]));
  let observer;
  function upgradeRow([id],i){
    const u=byID[id];
    return `<article class="skill row${i}" data-skill="${id}">
      <div class="skillFace">
        <h3>${u.name}</h3><span class="tierNumber" id="${id}-count"></span>
        <strong id="${id}-gain"></strong>
      </div>
      <p id="${id}-hint">${u.hint}</p>
      <div class="skillFoot">
        <button type="button" id="${id}-sub" title="Refund one point" aria-label="Refund one rank of ${u.name}">−</button>
        <div class="skillValues">
          <span class="pips" aria-hidden="true" id="${id}-track">${'<i></i>'.repeat(ranks)}</span>
          <span id="${id}-tier"></span>
        </div>
        <button type="button" id="${id}-add">+</button>
      </div>
    </article>`;
  }
  function updateCards(targets){
    const n=book.available;
    $('left').textContent=n===1?'1 point available':n>0?n+' points available':book.allPoints?'All upgrades complete':book.earned?'All points spent':'First scoop earns a point';
    for(const [id] of targets){
      const u=byID[id],level=book.levels[id],tag=$(id+'-tier');
      const plus=$(id+'-add'),minus=$(id+'-sub'),pin=$(id+'-pin');
      const max=level===ranks,capped=level>=book.ceiling;
      const current=bonus(u,level),delta=max?0:bonus(u,level+1)-current;
      const measure=paper.querySelector('[data-region="'+id+'"] .measure');
      if(measure){
        measure.classList.toggle('active',level>0);
        measure.parentElement.classList.toggle('active',level>0);
        measure.style.setProperty('--factor',1+current/100);
      }
      const card=paper.querySelector('[data-skill="'+id+'"]');
      card.classList.toggle('invested',level>0);
      pin.classList.toggle('invested',level>0);
      const next=max?'Max rank':capped?'Open at '+sizeText(book.nextRank):'Next +'+(current+delta)+'%';
      tag.textContent=next;
      tag.classList.toggle('later',capped&&!max);
      $(id+'-count').textContent=level+' / '+ranks;
      $(id+'-gain').textContent='+'+current+'% '+u.unit;
      if(id==='press')$('press-hint').textContent=level?
        'Lift thicker pieces of cake. Hold for +'+(current+holdBonus(level))+'% depth.':u.hint;
      plus.disabled=!n||capped;plus.textContent=max?'✓':'+';
      plus.title=max?'Fully upgraded':capped?next:!n?'Spend a point when you grow':'Add '+delta+'% '+u.effect;
      const hint=u.name+' · '+level+' of '+ranks+'. '+plus.title;
      plus.setAttribute('aria-label',hint);
      plus.setAttribute('aria-describedby',id+'-hint');
      pin.setAttribute('aria-describedby',id+'-hint');
      pin.setAttribute('aria-label',hint);
      pin.title=hint;pin.disabled=plus.disabled;
      minus.disabled=!level;
      for(const [i,el] of [...$(id+'-track').children].entries()){
        el.classList.toggle('on',i<level);
        el.classList.toggle('later',i>=book.ceiling&&i>=level);
      }
    }
    stats();
  }
  let detail=false;
  function upgrades(){
    if(getPanel()==='upgrades'){close();return}
    open('upgrades');showUpgrades();
  }
  function showUpgrades(){
    const {art:picture,targets}=diagram();
    const next=book.testing?'All ranks open':!route.here.events.length&&route.absolute===1?'Every upgrade works with every tool':
      book.allPoints?'All '+book.earned+' points earned':book.next?'Next point at <b>'+sizeText(book.next)+'</b>':'First scoop earns a point';
    paper.innerHTML=tabs('upgrades')+`
      <header class="benchHeader"><h2>Body upgrades</h2><span class="pointInfo"><strong id="left" role="status"></strong><em>·</em>${next}</span></header>
      <div class="skillSides">
        <button id="baseGroup" type="button">Jaw · Wrist · Legs</button>
        <button id="extraGroup" type="button">Palate · Arm · Grip</button>
      </div>
      <div class="study" id="scheme">
        <div class="draft" id="draft">${picture}</div>
        <svg id="wires" aria-hidden="true">${targets.map(([id],i)=>'<path id="'+id+'-wire" class="row'+i+'"/>').join('')}</svg>
        ${targets.map(([id],i)=>'<button type="button" id="'+id+'-pin" class="pin row'+i+'"><i></i></button>').join('')}
        <section class="notations skillsLeft" aria-label="Palate, arm and grip">${targets.slice(3).map((t,i)=>upgradeRow(t,i+3)).join('')}</section>
        <section class="notations skillsRight" aria-label="Jaw, wrist and legs">${targets.slice(0,3).map(upgradeRow).join('')}</section>
      </div>`+footer('Each rank costs 1 point. Use − for a full refund.');
    connect();
    const board=$('scheme'),draft=$('draft');
    const regions=draft.querySelector('.anatomyPlate');
    // Pin positions follow the SVG's xMidYMid meet, even in a short
    // landscape window. Work in untransformed pixels during the open animation.
    function layout(){
      if(!board.isConnected||!draft.clientHeight)return;
      const w=draft.clientWidth,h=draft.clientHeight,box=draft.firstElementChild.viewBox.baseVal;
      const scale=Math.min(w/box.width,h/box.height);
      // On compact screens both sets of labels sit to the right of the
      // figure. Mirror the profile with its targets to keep the landmarks aligned.
      const flip=!board.querySelector('.skillsRight').offsetWidth;
      regions.setAttribute('transform',flip?'scale(-1 1)':'scale(1 1)');
      for(const [id,x,y] of targets){
        const pin=$(id+'-pin'),card=board.querySelector('[data-skill="'+id+'"]');
        const wire=$(id+'-wire');
        const on=!!card.offsetWidth;
        pin.hidden=!on;wire.style.display=on?'':'none';
        if(!on)continue;
        const px=draft.offsetLeft+w/2+(x-box.x-box.width/2)*scale*(flip?-1:1);
        const py=draft.offsetTop+h/2+(y-box.y-box.height/2)*scale;
        const left=card.offsetLeft<draft.offsetLeft;
        const endX=card.offsetLeft+(left?card.offsetWidth:0),endY=card.offsetTop+.5*card.offsetHeight;
        pin.style.left=px+'px';pin.style.top=py+'px';
        const d=endX-px;
        $(id+'-wire').setAttribute('d',`M${px} ${py}C${px+.48*d} ${py} ${endX-.42*d} ${endY} ${endX} ${endY}`);
      }
    }
    function side(showExtra){
      detail=showExtra;
      board.classList.toggle('extra',detail);
      $('baseGroup').setAttribute('aria-pressed',String(!detail));
      $('extraGroup').setAttribute('aria-pressed',String(detail));
      layout();
    }
    $('baseGroup').onclick=()=>side(false);
    $('extraGroup').onclick=()=>side(true);
    side(detail);
    observer?.disconnect();
    observer=new ResizeObserver(layout);observer.observe(board);observer.observe(draft);
    for(const [id] of targets){
      const card=board.querySelector('[data-skill="'+id+'"]'),region=board.querySelector('[data-region="'+id+'"]');
      const pin=$(id+'-pin'),plus=$(id+'-add'),minus=$(id+'-sub'),wire=$(id+'-wire');
      const links=[card,region,pin,wire];
      const highlight=lit=>links.forEach(el=>el.classList.toggle('lit',lit));
      for(const el of links){
        el.addEventListener('pointerenter',()=>highlight(true));
        el.addEventListener('pointerleave',()=>highlight(false));
        el.addEventListener('focusin',()=>highlight(true));
        el.addEventListener('focusout',()=>highlight(false));
      }
      function change(add){
        if(!(add?book.take(id):book.refund(id)))return;
        route.reports?.upgrade(id,!add);
        updateCards(targets);
        // Restart the gain cue and purchase ring together. A refund only
        // updates the gain and pips, even after an earlier purchase.
        const gain=$(id+'-gain');
        region.classList.remove('bought');
        gain.classList.remove('bought');
        void gain.offsetWidth;
        if(add)region.classList.add('bought');
        gain.classList.add('bought');
      }
      plus.onclick=pin.onclick=()=>change(true);
      region.onclick=()=>{
        if(pin.hidden)side(card.closest('.skillsLeft')!==null);
        else change(true);
      };
      minus.onclick=()=>change(false);
    }
    updateCards(targets);
    paper.scrollTop=0;layout();paper.focus({preventScroll:true});
  }
  function hide(){
    clearTimeout(giftTimer);gift.className='';
    observer?.disconnect();
  }
  function toast(icon,title,message,go,delay=3900){
    hide();gift.onclick=()=>{gift.blur();go()};
    gift.innerHTML=icon+'<div><strong>'+title+'</strong><small>'+message+'</small></div><kbd>'+(go===upgrades?'U':'F')+'</kbd>';
    void gift.offsetWidth;gift.className='new';
    giftTimer=setTimeout(()=>gift.className='',delay);
  }
  function cycle(steps,slot){
    const {tool:f,locked}=tools.cycle(steps,slot)||{};
    if(f&&!$('notice').classList.contains('show'))toast(toolArt(f),f.name+(locked?' locked':''),locked||f.hint,tools.show,1800);
  }
  function grant(b){
    const n=b.earned,f=b.foundForks?.at(-1);
    if(f&&!b.finished){
      const active=book.gear.current===f;
      const touch=matchMedia('(pointer:coarse)').matches;
      const title=f.name+(active?' equipped':touch?' unlocked':' unlocked · Press '+toolKey(f.slot));
      const detail=n?' · +'+n+(n===1?' point':' points'):active&&!touch?' · Q to switch':'';
      toast(toolArt(f),title,f.hint+detail,tools.show,5200);
      return;
    }
    const message='+'+n+(n===1?' upgrade point':' upgrade points');
    toast(icon('growth'),message,route.here.events.length===1?'First scoop':'Reached '+sizeText(route.absolute),upgrades);
  }
  choose.onclick=()=>{choose.blur();upgrades()};
  return {stats,tabs,connect,footer,upgrades,forks:tools.show,grant,hide,cycle};
}
