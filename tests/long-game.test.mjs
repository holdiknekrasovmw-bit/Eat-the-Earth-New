import test from 'node:test';
import assert from 'node:assert/strict';
import {biteLog,encodePage,decodePage,storageKey} from '../src/bite-log.js';
import {journey,duration,sizeText,earth} from '../src/journey.js';
import {tools} from '../src/cutlery.js';
import {timings} from '../src/gesture.js';
import {servingSize,growth,heightFor} from '../src/growth.js';
import {tasting,marks} from '../src/tasting.js';

function storage(){
  const items=new Map(),writes=[];
  return {items,writes,failCommit:false,
    getItem:k=>items.get(k)??null,
    setItem(k,v){
      if(this.failCommit&&k===storageKey)throw Error('Quota exceeded');
      items.set(k,v);writes.push(k);
    },
    removeItem:k=>items.delete(k)
  };
}
function event(n){
  const key=n%5===0?'matcha':'blueberry',s=1.003**(n%2600);
  const vol=120*s**3;
  return {key,n,vol,cal:Math.round(vol/3),seed:1234567*n,
    cell:{x:3111.334031*n,y:Math.sin(n)*12000,z:-n*.000004,key,entry:[1,-.2,.3]},
    up:[.123,.5,-.9],stroke:{press:.85,rake:.123,cant:.00145,held:false,pull:0,twist:0,
      body:s,biteScale:s*1.16,extraDepth:0,light:[.09,-.81,.003],detail:14,closed:false,
      links:n%6?[]:[[n+.007,-n*.02,1.234]]}};
}

test('New game refuses a stale tab and keeps character and preferences when confirmed',()=>{
  const store=globalThis.localStorage=storage();
  try{
    const route=journey(new URLSearchParams());
    const character='nia',initialTools=route.here.seenTools;
    route.selectCharacter(character);
    store.setItem('earth-cake.language.v1','it');
    route.here.events.push(...Array.from({length:305},(_,i)=>event(i+1)));
    Object.assign(route.here,{ratio:1,size:150000,seenTools:2047,seconds:9870,picks:['wide'],fork:'golden'});
    route.save();
    const stale=journey(new URLSearchParams());
    route.here.seconds++;
    route.save();
    const prior=store.getItem(storageKey);
    assert.equal(stale.clear(),false);
    assert.equal(stale.score.bites,305);
    assert.equal(store.getItem(storageKey),prior);
    route.setGuest();
    assert.equal(route.clear(),false);
    route.setGuest(false);
    assert.equal(route.clear(),true);
    assert.equal(route.here.character,character);
    assert.equal(route.here.seenTools,initialTools);
    assert.equal(route.score.bites,0);
    assert.equal(route.here.seconds,0);
    assert.equal(route.here.ratio,0);
    assert.equal(route.extras.earned,0);
    assert.deepEqual(route.here.picks,[]);
    assert.deepEqual([...store.items],[['earth-cake.character.v1',character],['earth-cake.language.v1','it']]);
    route.save();
    assert.equal(journey(new URLSearchParams()).score.bites,0);
  }finally{delete globalThis.localStorage}
});

test('thousands of exact positions and cuts fit in browser storage and survive branching undo',()=>{
  const store=storage(),log=biteLog(store);
  const here={events:Array.from({length:10000},(_,i)=>event(i+1)),seconds:7845.893312};
  for(const count of [1,191,192,232,10000]){
    log.write(3,{...here,events:here.events.slice(0,count)});
    const raw=JSON.parse(store.getItem(storageKey));
    assert.equal(raw.count,count);
    assert(raw.here.events.length<=231);
    assert.equal(biteLog(store).read().here.events.length,count);
  }
  const bytes=[...store.items].reduce((sum,[k,v])=>sum+k.length+v.length,0);
  assert(bytes<4*1024*1024);
  const loaded=biteLog(store),copy=loaded.read().here;
  assert.deepEqual(copy,here);
  store.writes.length=0;
  copy.events.splice(-32);
  copy.events.push(event(32123));copy.seconds+=7;
  loaded.write(3,copy);
  assert.deepEqual(store.writes,[storageKey]);
  assert.deepEqual(biteLog(store).read().here,copy);
  // An old tab closing or resetting should leave the newer run intact.
  log.write(3,here,true);
  assert.throws(()=>log.write(3,here),/Another tab/);
  assert.equal(log.clear(),false);
  assert.equal(loaded.clear(),true);
  assert.equal(store.items.size,0);
});

test('failure while committing a new page leaves the original run readable',()=>{
  const store=storage(),log=biteLog(store);
  const here={events:Array.from({length:231},(_,i)=>event(i+1))};
  log.write(3,here);const before=[...store.items];
  here.events.push(event(232));store.failCommit=true;
  assert.throws(()=>log.write(3,here),/Quota/);
  assert.deepEqual([...store.items],before);
  assert.equal(biteLog(store).read().here.events.length,231);
  store.failCommit=false;log.write(3,here);
  const page=JSON.parse(store.getItem(storageKey)).pages[0];
  store.removeItem(storageKey+'.cuts.'+page);
  assert.throws(()=>biteLog(store).read());
  assert.throws(()=>encodePage([{x:Infinity}]),/Invalid cut/);
  const pair=[{v:Number.MIN_VALUE,z:-0,bit:[1.47627e18,true,null]},{v:1.5,z:0,bit:[.01,true,null]}];
  assert.deepEqual(decodePage(encodePage(pair)),pair);
});

test('a version 2 player keeps all six purchases, the stronger effects and the exact viewpoint',()=>{
  const store=storage();
  const here={events:[{...event(1),sweet:'dice'},{...event(2),sweet:'home'},{...event(3),sweet:'fish'}],
    size:8.24,ratio:1e-10,cal:804,volume:2412,view:[0,0,0,1,-1,0,0,0,0,1,12016,3,65],
    picks:['quick','stride','wide','press','switch','layers']};
  store.setItem(storageKey,JSON.stringify({version:2,here}));
  globalThis.localStorage=store;
  try{
    const old=journey(new URLSearchParams()),bonus=old.extras.stroke({cell:{key:'cocoa'},exposed:true});
    assert.deepEqual(old.here.view,here.view);
    assert.equal(old.here.size,here.size);
    assert.equal(old.here.seconds,0);
    assert(old.here.priorRun);
    assert.equal(old.extras.earned,13);
    assert.deepEqual(old.here.picks,here.picks.flatMap(id=>[id,id]));
    assert.equal(old.extras.speed,1+.36);
    for(const [k,v] of Object.entries({width:1.20,depth:.44,extra:.04,tempo:1.16}))assert(Math.abs(bonus[k]-v)<1e-10);
    old.save();
    const again=journey(new URLSearchParams());
    assert.deepEqual(again.here,old.here);
    again.clear();
    assert.equal(again.here.priorRun,undefined);
    assert.equal(again.extras.earned,0);
  }finally{delete globalThis.localStorage}
});

test('former finds in sealed pages turn into point credit exactly once and never reappear',()=>{
  const store=storage(),events=Array.from({length:440},(_,i)=>event(i+1));
  Object.assign(events[0],{sweet:'letter'});
  Object.assign(events[175],{sweet:'dice'});
  Object.assign(events[375],{sweet:'cone',reachedAt:739.64,key:'vanilla'});
  Object.assign(events[428],{sweet:'fish'});
  const picks=['wide','wide','quick','press','press','stride','layers','switch','switch','stride','quick'];
  const here={events,size:4.6,ratio:1e-10,cal:83175,volume:249525,seconds:943,townSeconds:650,picks};
  biteLog(store).write(3,here);
  globalThis.localStorage=store;
  try{
    const clean=journey(new URLSearchParams());
    assert.equal(clean.extras.earned,11);
    assert.equal(clean.extras.available,0);
    assert.equal(clean.here.legacyPoints,3);
    assert.deepEqual(clean.here.picks,picks);
    assert(!clean.here.events.some(e=>'sweet' in e));
    assert.equal(clean.here.events[375].snow,true);
    assert.equal(clean.here.events[375].reachedAt,739.64);
    assert(clean.extras.refund('press'));
    clean.save();
    const saved=JSON.parse(store.getItem(storageKey));
    assert.equal(saved.version,4);
    assert.equal(saved.pages.length,2);
    const reopened=journey(new URLSearchParams());
    assert.deepEqual(reopened.here,clean.here);
    assert.equal(reopened.extras.available,1);
    assert.equal(reopened.extras.earned,11);
    reopened.here.size=5.25;
    const bite={},next=event(441);
    reopened.here.events.push(next);
    reopened.extras.award(bite,next);
    assert.equal(bite.earned,1);
    assert.equal(reopened.extras.available,2);
    reopened.save();
    assert.equal(journey(new URLSearchParams()).extras.earned,12);
    // This save carried three points forward. Its last upgrade can be
    // earned three milestones earlier without promising a 49th point.
    reopened.here.size=marks.at(-4);
    reopened.extras.recalc();
    assert.equal(reopened.extras.next,marks.at(-3));
    assert.equal(reopened.extras.earned,48);
    assert(reopened.extras.allPoints);
    const later={},arrival=event(442);
    reopened.here.size=marks.at(-3);
    reopened.here.events.push(arrival);
    reopened.extras.award(later,arrival);
    assert.equal(later.earned,0);
    assert.equal(reopened.extras.earned,48);
    reopened.clear();
    assert(!reopened.extras.allPoints);
    assert.equal(reopened.here.legacyPoints,0);
    assert.equal(reopened.extras.earned,0);
    assert.equal(store.items.size,0);
  }finally{delete globalThis.localStorage}
});

test('active time excludes start, idling, menus and completion and survives undo',()=>{
  const route=journey(new URLSearchParams('frames'));
  route.tick(300,false,false);
  assert.equal(route.here.seconds,0);
  for(let i=0;i<7201;i++)route.tick(1,true,false);
  route.tick(100,false,false);
  assert.equal(route.here.seconds,7212);
  route.tick(10,true,true);route.tick(1,false,false);
  assert.equal(route.here.seconds,7212);
  route.here.ratio=1;route.tick(8,true,false);
  route.here.ratio=.999;route.tick(3,true,false);
  assert.equal(route.here.seconds,7215);
  assert.equal(duration(route.here.seconds),'2h 0m');
  assert.equal(duration(755.6),'12m 35s');
  assert.equal(duration(31.4),'31s');
  route.clear();assert.equal(route.here.seconds,0);
  assert.equal(sizeText(39.999),'39.99×');
  assert.equal(sizeText(1.65),'1.65×');
  assert.equal(sizeText(5550),'5,550×');
});

for(const upgrade of [false,true])test('solo progression with '+(upgrade?'the latest late tools':'the ladle through the end'),()=>{
  // Measured clean surface scoops cluster near 105–115 cm³ at 1×.
  // Approximate an efficient route with a brief step between strokes,
  // occasional flavor changes and a focus on width and speed. Full
  // browser routes exercise actual geometry independently of this model.
  // Held tools have different shapes even at equal width. Mean cm³
  // per cubed span from two full runs, rounded to 10 cm³. Those samples
  // already include Arm. Partial last cuts carry less than a full scoop.
  const held={tide:200,pizza:230,ember:330,icecream:460,whisk:550,star:380,golden:390};
  const run={here:{events:[],picks:[],cal:0},absolute:1,save(){}};
  const perks=tasting(run),cap=heightFor(earth.goal*1e6);
  let clock=0,n=0;
  const order=['wide','quick','press','switch','layers','stride'];
  let town,ridge,world;
  while(run.absolute<cap&&n<10000){
    const key=n%26<13?'blueberry':'matcha';
    const p=perks.stroke({cell:{key}});
    const scale=servingSize(run.absolute)*p.width;
    const perUnit=p.tool==='golden'&&run.absolute>=1500000?210:held[p.tool]??112*(1+p.depth);
    const amount=perUnit*scale**3;
    const offer=held[p.tool]&&run.absolute<1500000?timings.held:timings.ready;
    clock+=(offer+timings.return)/p.tempo+.22;
    run.absolute=growth(earth,run.absolute,amount);
    const e={key,vol:amount,cell:{x:run.absolute<9?0:120,y:0,z:0},stroke:{tool:p.tool,biteScale:scale}};
    e.cal=Math.round(e.vol/3);run.here.cal+=e.cal;run.here.events.push(e);perks.award({},e);
    for(const id of order)while(perks.available&&perks.levels[id]<perks.ceiling)assert(perks.take(id));
    if(perks.gear.unlocked(5))town??=clock;
    if(perks.gear.unlocked(9)){
      const utensil=upgrade?tools.findLast(f=>perks.gear.unlocked(f.slot)).id:'tide';
      if(utensil&&perks.gear.current.id!==utensil)assert(perks.equip(utensil));
    }
    if(perks.gear.widest>=1000)ridge??=clock;
    if(perks.gear.widest>=1e6)world??=clock;
    if(!n)assert(run.absolute>1.03);
    if(n===29)assert(run.absolute>=marks[0]);
    n++;
  }
  // The carving fork unlocks at 2M calories. Keep the first town stretch
  // near a quarter hour on this route and preserve the full world arc.
  assert(town>=11*60&&town<=18*60,town+' seconds to the carving fork');
  assert(world-ridge<(ridge-town)*.67,(world-ridge)+' seconds from ridge to continents');
  // This clean route omits failed contacts, camera adjustments and
  // searching for fresh cake. The browser runs include those delays.
  const [low,high]=upgrade?[150,200]:[210,255];
  assert.ok(run.absolute>=cap&&clock>=low*60&&clock<=high*60,clock+'s in '+n+' scoops');
});
