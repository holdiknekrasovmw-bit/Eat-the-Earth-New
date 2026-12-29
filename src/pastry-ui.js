import {languagePicker} from './locale.js';
import {graphicsButton} from './graphics-ui.js';
import {leaderboard} from './leaderboard.js';
import {clockText} from './finish-times.js';
import {dressingRoom} from './wardrobe-live.js';
import {conclusion} from './ending.js';
import {portraitButton,wardrobe} from './wardrobe.js';
import {flavors,keys} from './recipes.js';
import {layers} from './portions.js';
import {samples} from './samples.js';
import {locations} from './locations.js';
import {collection} from './tasting-ui.js';
import {percent,sizeText,calories,duration,distanceText} from './journey.js';
import {planetRadius} from './dimensions.js';
import {marks} from './tasting.js';
import {records,widths,toolHistory,forks as forkTypes} from './cutlery.js';
import {heightFor} from './growth.js';
import {icon,button,keycap} from './interface.js';
import {chart,label as formatLocation} from './location-chart.js';

const hint={
  velvet:'Red hatchback',cocoa:'Cross street',matcha:'Park lawn',birthday:'Blue bungalow',lemon:'Yellow house',
  berry:'Mailbox 116',blueberry:'Blue wagon',forest:'Red hydrant',mint:'Mint bicycle',caramel:'Mailbox post',roll:'Tire',vanilla:'Sidewalk'
};
const format=n=>n.toLocaleString('en-US');
const biteCount=n=>format(n)+(n===1?' scoop':' scoops');

export function hud({score:state,sound,quiet,nav,undo,reset,stop,route,wear,location,renderer}){
  const preview=dressingRoom(renderer);
  const wrapper=document.createElement('div');
  wrapper.id='play';
  if(nav.enabled)document.body.appendChild(wrapper);
  const $=id=>wrapper.querySelector('#'+id);
  wrapper.innerHTML=`
  <div id="shade" aria-hidden="true"></div>
  <div id="reticle" aria-hidden="true"></div>
  <section id="ending" aria-live="polite" hidden>
    <div class="cherryShot" aria-hidden="true"></div>
    <div class="champLogo" aria-hidden="true"></div>
    <div class="cherryEmblem" aria-hidden="true"></div>
    <div class="receipt">
      <div class="finishRule">${icon('globe')}<span>100% eaten</span></div>
      <h1>You ate the Earth.</h1>
      <p class="lastLine">Universe Eating Champion</p>
      <p id="tally"></p>
      <div class="finalActions">
        ${button('afterTimes','Leaderboard',icon('trophy')+'Leaderboard')}
        ${button('afterEarth','View your world (G)',icon('globe')+'View your world')}
        ${button('afterFlavors','Flavor book (B)',icon('book')+'<span></span>')}
        ${button('replayEnding','Replay ending','Replay ending')}
      </div>
    </div>
  </section>
  <section class="instrument" aria-label="Growth">
    <div id="score"><span class="cakeDish" aria-hidden="true"><img id="lastCake" alt=""><i></i><i></i><i></i><i></i></span><span class="scoreText"><b id="cal">0</b><span class="unit">calories</span></span></div>
    <div id="height" title="You grow as you eat">${icon('height')}<b id="scale"></b></div>
    <button id="atlas" type="button" aria-label="World (G)">
      <span class="filling"><i id="crumbs"></i></span>
      <span class="where"><span id="district"></span><strong id="progress"></strong>${keycap('G')}</span>
    </button>
  </section>
  <nav class="utilities" aria-label="Game controls">
    ${button('undo','Undo scoop (Z)',icon('back'))}
    ${button('sound','Mute (M)',icon('hear'))}
    ${button('menu','Menu',icon('menu'))}
  </nav>
  <nav class="shortcuts" aria-label="Collection">
    ${button('cookbook','Flavor book (B)',icon('book')+'<b id="count">0/'+keys.length+'</b>'+keycap('B'))}
    ${button('choose','Upgrades (U)',icon('growth')+'<span>Upgrades</span><b></b>'+keycap('U'))}
  </nav>
  <button type="button" id="utensils">
    <span id="toolPicture"></span>
    <span class="toolInfo"><b id="toolGoal"></b>${keycap('F')}<small id="toolStatus"></small>
      <span class="meter"><i id="toolLine"></i></span>
    </span>
  </button>
  <button id="gift" type="button" aria-live="polite"></button>
  <button type="button" id="notice" aria-live="polite"></button>
  <div id="flavorReveal" role="status" aria-atomic="true" hidden></div>
  <div id="shout" role="status"><div id="treat"></div><div id="total"></div><div id="action"></div></div>
  <div id="miss" role="status"></div>
  <button id="stance" aria-pressed="false" type="button">${icon('down')}<b>Crouch</b></button>
  <button id="jump" type="button">${icon('height')}<b>Jump</b></button>
  <dialog id="dialog" aria-label="Eat the Earth">
    <div id="paper">
      <button id="close" aria-label="Close" title="Close (Esc)">${keycap('Esc')}${icon('x')}</button>
      <section id="contents" tabindex="-1"></section>
    </div>
  </dialog>`;
  if(quiet)document.body.classList.add('quiet');
  const dialog=$('dialog'),paper=$('contents');
  const curtain=conclusion($('ending'),renderer,route,sound,quiet);
  let panel='',timer,noticeTimer,warned=false;
  const collectionUI=collection({wrapper,route,open,close,journal,places,menu,sizeText,getPanel:()=>panel});
  const {upgrades,forks,tabs,connect,footer}=collectionUI;
  // Keep a discovery visible across normal bites. Two players can discover
  // different flavors on the same frame, so give each its own turn.
  const reveal=$('flavorReveal'),discoveries=[],showFor=2000;
  reveal.style.setProperty('--show-for',showFor+'ms');
  let revealTimer=0;
  function hideDiscoveries(){
    clearTimeout(revealTimer);revealTimer=0;discoveries.length=0;
    reveal.hidden=true;reveal.replaceChildren();
  }
  function showNext(){
    if(!discoveries.length){hideDiscoveries();return}
    const key=discoveries.shift();
    reveal.innerHTML=`<div class="flavorBadge">
      <strong>New flavor</strong>
      <div class="flavorArt" aria-hidden="true">
        <i></i><i></i><span class="flavorPlate"><img alt=""></span>
      </div>
      <span id="flavorName"></span>
    </div>`;
    reveal.querySelector('img').src=samples[key];
    $('flavorName').textContent=flavors[key][0];
    reveal.hidden=false;
    if(!document.hidden)sound.discovery?.();
    revealTimer=setTimeout(showNext,showFor);
  }
  function discover(key){
    if(!samples[key]||quiet||!wrapper.isConnected||dialog.open||route.here.ratio>=1||
      wrapper.classList.contains('touring')||document.body.matches('.atTitle,.cakeIntro'))return;
    discoveries.push(key);
    if(!revealTimer)showNext();
  }
  function suspend(){
    curtain.close();clear();dismissNotice();wrapper.remove();
  }
  function resume(){
    if(!wrapper.isConnected)document.body.appendChild(wrapper);
    stats();stance();paintSound();
  }
  click('afterEarth',places);click('afterFlavors',journal);
  click('afterTimes',()=>leaderboard(route));
  function click(id,fn){
    $(id).addEventListener('click',e=>{e.currentTarget.blur();fn()});
  }
  const sizeLabel=$('scale'),ruler=$('crumbs');
  const planetHeight=heightFor(route.place.goal*1e6);
  let printed=0,lastRatio=-1,lastGoal,wasTesting=false,lastBites=-1,lastFlavor='',priorRatio=0;
  const lateHelp=matchMedia('(pointer:coarse)').matches?'Hold to finish':'Hold E to finish';
  function growing(){
    const height=nav.height;
    const eaten=route.here.ratio;
    const testing=route.extras.testing;
    if(height===printed&&eaten===lastRatio&&testing===wasTesting&&lastBites===state.bites)return;
    if(testing!==wasTesting)lastGoal=null;
    wasTesting=testing;lastBites=state.bites;
    if(eaten!==lastRatio){
      priorRatio=lastRatio>=0&&eaten>lastRatio&&lastRatio>0?lastRatio:eaten;
      lastRatio=eaten;
    }
    printed=height;
    const text=sizeText(height);
    if(text!==sizeLabel.textContent)sizeLabel.textContent=text;
    const index=marks.findIndex(m=>height<m),goal=route.extras.allPoints?undefined:marks[index];
    if(testing&&eaten<1){
      $('district').textContent='Tool test';$('progress').textContent='All unlocked';
      ruler.style.width='100%';return;
    }
    if(!route.preview&&!state.bites){
      $('district').textContent='First scoop';$('progress').textContent='+1 point';
      lastGoal=null;ruler.style.width='0%';return;
    }
    if(goal!==lastGoal||!goal||eaten>=1){
      // Count up during the swallow. Saves, undo, and the final screen
      // display their true value immediately, including the last 100%.
      const progress=nav.settled||eaten>=1?eaten:priorRatio+(eaten-priorRatio)*nav.growth;
      $('district').textContent=eaten>=1?'Finished':goal?'Next upgrade':index<0?lateHelp:'Earth';
      $('progress').textContent=goal&&eaten<1?sizeText(goal):percent(progress)+' eaten';
      lastGoal=goal;
    }
    const start=marks[index-1]||1;
    const fraction=goal&&eaten<1?Math.log(height/start)/Math.log(goal/start):eaten;
    ruler.style.width=Math.max(0,Math.min(100,100*fraction))+'%';
  }
  function stats(){
    if(!wrapper.isConnected)return;
    collectionUI.stats();
    $('cal').textContent=calories(state.cal,true);
    const {here}=route;
    const recipe=here.events.at(-1)?.key;
    if(recipe!==lastFlavor){
      lastFlavor=recipe;
      $('lastCake').src=samples[recipe]||samples.velvet;
      const colors=flavors[recipe]||flavors.velvet;
      $('score').style.setProperty('--sponge',colors[1]);
      $('score').style.setProperty('--icing',colors[2]);
      $('score').title=flavors[recipe]?'Last scoop · '+flavors[recipe][0]:'Calories eaten';
    }
    growing();
    const won=here.ratio>=1;
    $('atlas').title='Your size · '+sizeText(route.absolute)+' · Earth eaten · '+percent(here.ratio);
    $('atlas').setAttribute('aria-label',$('atlas').title+'. Open world (G)');
    if((route.canSave&&!route.temporary)||route.guest)warned=false;
    else if(!route.lab&&!warned&&state.bites&&!won){
      warned=true;collectionUI.hide();notice('Save failed. Keep this tab open.');
    }
    curtain.sync(won);
    wrapper.classList.toggle('done',won);
    if(won){
      hideDiscoveries();
      $('tally').textContent=biteCount(state.bites)+'  ·  '+calories(state.cal)+' calories'+
        (here.seconds&&!here.priorRun?'  ·  '+clockText(here.seconds):'');
      $('afterFlavors').querySelector('span').textContent=state.book.size+'/'+keys.length+' flavors';
      if(nav.focused)nav.unlock();
      nav.dismiss();
    }
    $('count').textContent=state.book.size+'/'+keys.length;
    $('cookbook').setAttribute('aria-label','Flavor book (B), '+state.book.size+' of '+keys.length+' flavors');
    $('undo').disabled=!state.canUndo;
  }
  function mute(){sound.toggle();paintSound()}
  function paintSound(){
    const muted=sound.muted;
    $('sound').innerHTML=icon(muted?'muted':'hear');
    const text=muted?'Unmute (M)':'Mute (M)';
    $('sound').title=text;$('sound').setAttribute('aria-label',text);
    if($('toggleSound')){
      const btn=$('toggleSound');
      btn.innerHTML=icon(muted?'muted':'hear')+'<span>Sound</span>'+keycap('M')+'<i aria-hidden="true"></i>';
      btn.setAttribute('aria-pressed',String(!muted));
    }
  }
  function clear(){
    clearTimeout(timer);$('shout').className='';$('miss').className='';
  }
  function close(){
    if(!dialog.open)return;
    // A teammate can finish the planet while we're checking the board.
    document.getElementById('timeBoard')?.close();
    collectionUI.hide();dialog.close();panel='';paper.replaceChildren();stats();
    if(document.activeElement?.tagName==='BUTTON')document.activeElement.blur();
  }
  function open(name){
    curtain.skip();dismissNotice();clear();
    if(!dialog.open){
      nav.unlock();nav.tour(false);stop();dialog.showModal();
    }
    panel=name;dialog.className=panel;paper.scrollTop=0;
    dialog.setAttribute('aria-label',({book:'Flavor book',places:'Your world',upgrades:'Body upgrades',
      forks:'Tools',preferences:'Settings',controls:'Controls',characters:'Choose a character',confirm:'Confirm restart'})[name]);
    $('close').title=name==='controls'?'Close':'Close (Esc)';
  }
  function journal(){
    if(panel==='book'){close();return}
    open('book');
    paper.innerHTML=tabs('book')+`<header class="benchHeader"><h2>Flavor book</h2>
      <span>${state.book.size} of ${keys.length} tasted <em>·</em> ${biteCount(state.bites)}</span></header>
      <div id="pages">${keys.map((k,i)=>{
        const n=state.book.get(k),layer=layers[k];
        const art='<img src="'+(n?samples[k]:locations[k])+'" alt="">';
        const note=n?flavors[k][5]:layer?'From '+sizeText(layer.size):'';
        return `<article class="${n?'tasted':'unknown'}"><div class="specimen">${art}</div>
          <div><small class="folio">${n?biteCount(n):'Clue '+String(i+1).padStart(2,'0')}</small>
          <h3>${n?flavors[k][0]:(layer?.clue||hint[k])}</h3>${note?'<small>'+note+'</small>':''}</div>
        </article>`;
      }).join('')}</div>`+footer(state.book.size===keys.length?'Every flavor discovered.':'Follow the photos. Larger pieces reveal new flavors.',false);
    connect();paper.focus({preventScroll:true});
  }
  function biteHistory(here,gear){
    if(!here.events.length)return '';
    const times=records(here.events);
    const span=gear.widest<1?Math.floor(gear.widest*1000)/10+' cm':distanceText(gear.widest);
    const rows=[1,10,'snow',...widths.slice(2)].map(key=>{
      const name=key==='snow'?'First snowy summit':'First piece '+distanceText(key)+' wide';
      const value=!times.has(key)?'—':times.get(key)===null?'Reached':duration(times.get(key));
      return '<div><span>'+name+'</span><b>'+value+'</b></div>';
    });
    const history=toolHistory(here);
    const tools=history.map(({name,first,count,seconds,estimated})=>{
      const at=seconds==null?'—':(estimated?'≈ ':'')+duration(seconds);
      return '<tr><th scope="row">'+name+'</th><td>'+format(first)+'</td><td>'+format(count)+'</td><td>'+at+'</td></tr>';
    }).join('');
    const recap=tools?'<p>First use and total scoops by utensil</p>'+
      '<table class="toolHistory"><thead><tr><th>Tool</th><th>First scoop</th><th>Total</th><th>First used</th></tr></thead>'+
      '<tbody>'+tools+'</tbody></table>'+
      (history.some(row=>row.estimated)?'<p>≈ estimates active time between saved milestones.</p>':''):'';
    return '<details class="splits"><summary>Widest piece <strong>'+span+'</strong>'+icon('down')+'</summary>'+
      '<div><span>Time in town'+(here.partialTownTime?' since update':'')+'</span><b>'+duration(here.townSeconds)+'</b></div>'+
      '<p>Active time at each milestone</p>'+rows.join('')+recap+'</details>';
  }
  function places(){
    if(panel==='places'){close();return}
    open('places');
    const {here,extras}=route;
    const done=here.ratio>=1;
    const goal=extras.next;
    const milestones=goal?marks.indexOf(goal):marks.length;
    const sub=done?'Every piece counted.':extras.testing?'All tools and ranks unlocked':
      !state.bites&&here.size===1?'Eat your first piece to earn an upgrade point.':goal?
      milestones+' of '+marks.length+' milestones <em>·</em> '+(extras.allPoints?'Next size ':'Next point at ')+sizeText(goal):
      route.preview&&!here.events.length?'Full size. Earth is still intact.':'All size milestones reached.';
    const total=Math.min(100,100*Math.log(here.size)/Math.log(planetHeight));
    const saves=route.preview?'Scale test · Progress stays in this tab.':
      route.guest?'The host saves this world.':route.canSave&&!route.temporary?'Saved in this browser.':'Progress stays in this tab.';
    const position=location();
    paper.innerHTML=tabs('places')+`<header class="benchHeader"><h2>Your Earth</h2><span>${sub}</span></header>
      <div class="worldPage">
        <div class="mapFigure">
          <canvas id="mapDrawing" width="720" height="720" aria-hidden="true"></canvas>
          <div class="earthCoords">${done?'Clean plate':icon('pin')+formatLocation(position)}</div>
          <small class="planetSpan">Earth ${done?'was':'is'} ${distanceText(2*planetRadius)} across</small>
        </div>
        <div class="worldValues">
          <div class="growthTile">
            <span class="eyebrow">Your size</span>
            <div><strong>${sizeText(here.size)}</strong><span class="eyeLevel">Eye height ${distanceText(nav.eyeHeight)}</span></div>
            <span class="filling"><i style="width:${total}%"></i></span>
          </div>
          <div class="earthStats">
            <div><small>Scoops</small><b>${format(state.bites)}</b></div>
            <div><small>Calories</small><b>${calories(state.cal)}</b></div>
            <div><small>Earth eaten</small><b>${percent(here.ratio)}</b></div>
            <div><small>${here.priorRun?'Since update':'Active time'}</small><b>${duration(here.seconds)}</b></div>
          </div>
          ${biteHistory(here,extras.gear)}
          <div class="actions records">
            ${button('flavorList','Flavor book',icon('book')+state.book.size+'/'+keys.length+' flavors')}
            ${button('forkList','Tools (F)',icon('fork')+forkTypes.filter(extras.gear.owned).length+'/'+forkTypes.length+' tools')}
          </div>
        </div>
      </div>
      <div class="benchFoot"><small class="saveLine">${icon(route.canSave?'save':'clock')}${saves}</small>
        ${route.preview?button('newPreview','Restart scale test','Change starting size'):''}
        <button type="button" class="primary" id="goBack">${done?'See results':'Keep eating'}</button>
      </div>`;
    chart($('mapDrawing'),position,done);
    connect();
    click('goBack',close);click('flavorList',journal);click('forkList',forks);
    if(route.preview)click('newPreview',()=>{
      if(!state.bites){close();reset();return}
      confirm(true);
    });
    paper.focus({preventScroll:true});
  }
  function notice(text){
    const btn=$('notice');
    clearTimeout(noticeTimer);
    btn.innerHTML=icon('warn')+text+keycap('G');btn.className='show';
    noticeTimer=setTimeout(()=>btn.className='',6500);
  }
  function confirm(test){
    open('confirm');
    const yes=test?'returnTest':'fresh',no=test?'stayHere':'cancel';
    paper.innerHTML=`<div class="confirmBox">
      <h2>${test?'Return to the slider?':'Start over?'}</h2>
      <p>${test||route.preview?'This clears the current scale test. Your saved game stays separate.':
        route.canSave?'This will replace your saved game. You can’t undo this.':
        'This clears your cuts, size, upgrades, tools and flavors from this run. You can’t undo a restart.'}</p>
      <div class="actions"><button class="plain" id="${no}">Cancel</button>
      <button class="danger" id="${yes}">${test?'Restart test':route.preview?'Start over':'New game'}</button></div></div>`;
    click(yes,()=>{
      close();
      if(!reset())miss('Couldn’t reset the save. Reload and try again.');
    });
    click(no,test?places:menu);
    $(no).focus({preventScroll:true});
  }
  function characters(){
    if(panel==='characters'){close();return}
    open('characters');
    wardrobe({paper,route,tabs,footer,connect,wear,preview});
  }
  function escape(){
    if(panel==='controls')menu(true);
    else close();
  }
  function controls(){
    open('controls');
    const mobile=matchMedia('(pointer:coarse)').matches;
    const group=(name,items)=>'<section><h3>'+name+'</h3><dl>'+items.map(([k,v])=>
      '<div><dt>'+v+'</dt><dd>'+k.split('|').map(c=>'<kbd>'+c+'</kbd>').join(' ')+'</dd></div>').join('')+'</dl></section>';
    const eating=mobile?[
      ['Tap','Scoop at the center dot'],['Hold','Take a thicker piece'],['Hold + drag','Steer the cut'],['Undo','Cancel or undo a scoop']
    ]:[
      ['Click','Scoop at the center dot'],['Hold','Take a thicker piece'],['Hold + drag','Steer the cut'],['E','Hold to keep eating'],
      ['Z','Cancel or undo a scoop'],['Q','Next tool'],['Shift|Q','Previous tool'],['1–9, 0','Equip a tool'],['Shift|1–5','Equip tools 11–15']
    ];
    const walk=mobile?[
      ['Left thumb','Walk'],['Right thumb','Look around'],['Tap','Jump'],['Crouch','Reach the ground'],['Tap tool','Open tools']
    ]:[
      ['W A S D','Walk'],['Shift','Run'],['Space','Jump'],['C','Crouch or stand'],['Mouse','Look after clicking'],
      ['Right drag','Look without scooping'],['Scroll','Zoom'],['H','Show or hide hints'],['Esc','Pause']
    ];
    paper.innerHTML=tabs('preferences')+`
      <header class="benchHeader"><h2>Controls</h2></header>
      <div class="keyList">${group('Eating',eating)}${group('Movement',walk)}</div>
      <div class="benchFoot">
        <button id="backSettings">${icon('back')}Back${keycap('Esc')}</button>
        <button class="primary" id="resume">${route.here.ratio>=1?'See results':'Keep eating'}</button>
      </div>`;
    connect();click('backSettings',escape);click('resume',close);
    $('backSettings').focus({preventScroll:true});
  }
  function menu(returning=false){
    open('preferences');
    paper.innerHTML=tabs('preferences')+`
      <header class="benchHeader"><h2>Settings</h2><span>Eat the Earth <em>·</em> ${sizeText(nav.height)} <em>·</em> ${biteCount(state.bites)}</span></header>
      <div class="pauseOptions">
        <button id="controls">${icon('pad')}<span>Controls</span></button>
        <button id="pauseTimes" aria-haspopup="dialog">${icon('trophy')}<span>Leaderboard</span></button>
        <button id="toggleSound" title="Sound (M)"></button>
        <div class="languageRow">${icon('globe')}<label for="pauseLanguage">Language</label></div>
      </div>
      <div class="benchFoot">
        ${portraitButton(route.here.character)}
        ${route.here.ratio>=1?'':button('unstuck','Unstuck',icon('pin')+'Unstuck')}
        ${button('reset',route.preview?'Reset game':'New game',icon('again')+(route.preview?'Start over':'New game'))}
        <button class="primary" id="resume">${route.here.ratio>=1?'See results':'Keep eating'}</button>
      </div>`;
    paper.querySelector('.languageRow').appendChild(languagePicker('pauseLanguage'));
    $('controls').after(graphicsButton('graphics'));
    click('pauseTimes',()=>leaderboard(route,state.players));
    connect();click('controls',controls);click('character',characters);paintSound();click('toggleSound',mute);click('resume',close);
    if($('unstuck'))click('unstuck',()=>{
      close();
      const moved=nav.unstuck();
      route.reports?.issue(moved?'Unstuck':'Unstuck failed');
      miss(moved?'Moved to clear ground':'No clear ground nearby');
    });
    click('reset',()=>{
      if(route.preview&&!state.bites){close();reset();return}
      confirm(false);
    });
    $(returning?'controls':'resume').focus({preventScroll:true});
  }
  let low=null;
  function stance(){
    if(nav.kneeling===low)return;
    low=nav.kneeling;
    const key=$('stance'),name=low?'Stand up':'Crouch';
    key.setAttribute('aria-pressed',String(low));key.title=name+' (C)';
    key.lastElementChild.textContent=name;
  }
  click('stance',()=>{clear();nav.crouch();stance()});stance();
  click('jump',()=>nav.jump());
  function miss(text){
    clear();$('miss').textContent=text;$('miss').className='show';
    timer=setTimeout(clear,1150);
  }
  function clearMiss(){$('miss').className=''}
  function reach(){clear();nav.dismiss();$('undo').disabled=false}
  function dismissNotice(){
    hideDiscoveries();collectionUI.hide();clearTimeout(noticeTimer);$('notice').className='';
  }
  function flavor(bit,held){
    clearTimeout(timer);
    if(!state.book.has(bit.key))return;
    $('treat').textContent=flavors[bit.key][0];
    $('total').textContent='';
    $('action').textContent='';
    $('shout').className='present'+(held?' hold':'');
  }
  function swallow(){clearTimeout(timer);$('shout').className='';$('action').textContent=''}
  function score(bit,first,b){
    stats();
    if(!b.finished&&(b.earned||b.foundForks?.length)&&(!warned||!$('notice').className))collectionUI.grant(b);
    if(b.finished){clear();return}
    // Restart all earned cues together with one style flush per bite.
    const cues=[$('score')];
    if(first)cues.push($('cookbook'));
    if(b.earned)cues.push($('choose'));
    for(const node of cues)node.classList.remove('credited');
    void cues[0].offsetWidth;
    for(const node of cues)node.classList.add('credited');
    $('treat').textContent=first?'':flavors[bit.key][0];
    $('total').textContent='+'+calories(bit.cal)+' calories';
    $('shout').className='present eaten';
    $('action').textContent=first&&state.book.size===keys.length?'All '+keys.length+' flavors tasted':
      state.bites===1?'Each piece you eat makes you bigger':b.perks.effect||'';
    clearTimeout(timer);timer=setTimeout(clear,state.bites===1?2200:first?1400:920);
  }
  function touring(value){if(value)hideDiscoveries();wrapper.classList.toggle('touring',value)}
  click('atlas',places);click('notice',places);
  click('menu',menu);click('close',close);click('cookbook',journal);click('undo',undo);click('sound',mute);
  dialog.addEventListener('cancel',e=>{e.preventDefault();escape()});
  dialog.addEventListener('click',e=>{if(e.target===dialog)close()});
  stats();
  return {stats,growing,stance,flavor,discover,places,suspend,resume,reach,clear,miss,clearMiss,swallow,score,mute,touring,journal,menu,close,escape,dismissNotice,upgrades,forks,characters,previewCharacters:preview,cycle:collectionUI.cycle,get open(){return dialog.open}};
}
