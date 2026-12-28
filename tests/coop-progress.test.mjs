import test from 'node:test';
import assert from 'node:assert/strict';
import {journey,earth,progressFor,validEvent,validWorld,packWorld,unpackWorld,warmWorld} from '../src/journey.js';
import {biteLog,storageKey,encodePage,decodePage} from '../src/bite-log.js';
import {growth,partyCost,bodyVolume,biteSize,heightFor} from '../src/growth.js';
import {timings} from '../src/gesture.js';
import {toolById} from '../src/cutlery.js';

const session=(query='frames')=>journey(new URLSearchParams(query));
const near=(a,b)=>assert(Math.abs(a-b)<=1e-10*Math.max(1,b),a+' vs '+b);
function storage(){
  const entries=new Map();
  return {entries,getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)};
}
function cut(n,vol=128.53){
  const key=n%2?'lemon':'matcha';
  return {key,n,cal:Math.max(1,Math.round(vol/3)),vol,seed:n*1729,
    cell:{x:n%50,y:0,z:n%80,key,entry:[0,1,0]},up:[0,0,-1],
    stroke:{press:.81,cant:.12,rake:.069,pull:0,twist:0,body:1,biteScale:1,
      tool:n%3?'mint':'cherry',form:n%3?'knife':'spoon',held:n%8===0,closed:false,
      edge:[-.01,.02,.03,.04],light:[.6,.8,0],links:[[.8,.6,.36,n]]}};
}
function credit(r,e,players){
  const {here:h}=r;
  h.size=r.grow(e,players);
  h.events.push(e);h.volume+=e.vol;h.cal+=e.cal;
  h.ratio=progressFor(r.place,h.volume);
  r.book.set(e.key,(r.book.get(e.key)||0)+1);r.extras.award({},e);
}

test('changing seats affects later bites only, and splitting a bite never changes growth',()=>{
  for(const size of [1,4,160,1000,85000,120000,1e6,3000000]){
    const amount=bodyVolume(size)*.06;
    for(const n of [1,2,3,4]){
      const a=growth(earth,size,amount,n);
      const split=growth(earth,growth(earth,size,amount*.3,n),amount*.7,n);
      near(a,split);
      assert(a>size);
      assert.equal(growth(earth,a,0,n%4+1),a);
      if(n===1)assert.equal(a,growth(earth,size,amount));
      const fullCost=growth(earth,size,amount/partyCost(n));
      if(size<=4)near(a,fullCost);
      assert(a>=fullCost-1e-10*size&&a<=growth(earth,size,amount)+1e-10*size);
    }
  }
  const host=session(),guest=session();
  for(const [i,n] of [1,2,3,4,2,1].entries()){
    const e=cut(i+1);
    credit(host,e,n);
    assert.equal(e.players,n>1?n:undefined);
    credit(guest,structuredClone(e));
    assert.deepEqual(host.here,guest.here);
    assert.equal(host.extras.gear.local,guest.extras.gear.local);
    assert.equal(host.extras.earned,guest.extras.earned);
  }
  assert.throws(()=>host.grow(cut(1),5));
});

test('all players share full calorie credit for tools across join, leave, reload and undo',()=>{
  const home=session();
  for(const n of [2,3,4])credit(home,cut(n,24999),n);
  const {gear}=home.extras;
  assert.equal(gear.total,24999);
  near(gear.local,[2,3,4].reduce((sum,n)=>sum+24999/partyCost(n),0));near(gear.valley,gear.local);
  assert(!gear.owned(toolById.cherry));
  credit(home,cut(4,2),1);
  assert(gear.owned(toolById.cherry));
  const guest=session();guest.setGuest();
  guest.adopt(unpackWorld(JSON.parse(JSON.stringify(packWorld(home.here)))));
  assert.equal(guest.extras.gear.local,gear.local);
  assert.equal(guest.extras.gear.current.id,'cherry');
  assert.equal(guest.here.volume,home.here.events.reduce((s,e)=>s+e.vol,0));
  assert.equal(guest.score.cal,home.here.events.reduce((s,e)=>s+e.cal,0));
  guest.here.cal-=guest.here.events.pop().cal;guest.extras.recalc();
  assert(!guest.extras.gear.owned(toolById.cherry));
  assert(gear.owned(toolById.cherry));
});

test('an 84k town save can pair two rank threes on load and keeps that choice at 85k',()=>{
  globalThis.localStorage=storage();
  try{
    const game=session('');
    for(let i=1;i<=82;i++)credit(game,cut(i,3000),1);
    assert.equal(game.extras.earned,5);
    assert.equal(game.extras.ceiling,3);
    const picks=['wide','wide','press','press','wide'];
    for(const id of picks)assert(game.extras.take(id));
    assert(!game.extras.take('press'));
    assert(game.extras.equip('cherry'));
    for(let i=83;i<=84;i++)credit(game,cut(i,3000),1);
    game.save();
    const resume=session(''),perks=resume.extras;
    assert.deepEqual(resume.here,game.here);
    assert.deepEqual(resume.here.picks,picks);
    assert.equal(resume.score.cal,84000);
    assert.equal(perks.available,1);
    assert.equal(perks.gear.current.id,'cherry');
    const hit={cell:{key:'matcha'}};
    near(perks.stroke(hit).depth,.20);
    assert(perks.take('press'));
    near(perks.stroke(hit).depth,.25);
    near(perks.stroke(hit).width,1.15);
    credit(resume,cut(85,3000),1);
    resume.save();
    const again=session('');
    assert.equal(again.score.cal,85000);
    assert.equal(again.extras.available,0);
    assert.deepEqual(again.here.picks,[...picks,'press']);
    assert.equal(again.extras.gear.next.id,'honey');
  }finally{delete globalThis.localStorage}
});

test('returning players receive the faster tongs and spatula milestones without losing their chosen fork',()=>{
  try{
    for(const [vol,latest] of [[18e6-3,null],[18e6,'tongs'],[60e6,'scoop']]){
      const store=globalThis.localStorage=storage(),bite=cut(1,vol);
      const here={events:[bite],size:growth(earth,1,vol),cal:bite.cal,volume:vol,
        ratio:progressFor(earth,vol),fork:'plum',seenTools:31};
      store.setItem(storageKey,JSON.stringify({version:4,here}));
      const game=session(''),gear=game.extras.gear;
      assert.equal(gear.current,toolById.plum);
      assert.equal(gear.latest?.id??null,latest);
      assert.equal(gear.unlocked(6),vol>=18e6);
      assert.equal(gear.unlocked(7),vol>=60e6);
      assert.equal(gear.reviewed(),!!latest);
      game.save();
      const resume=session('');
      assert.equal(resume.extras.gear.current,toolById.plum);
      assert.equal(resume.extras.gear.latest,undefined);
      assert.equal(resume.score.cal,bite.cal);
    }
  }finally{delete globalThis.localStorage}
});

test('restoring a town save offers the carving fork once without replacing the cake server',()=>{
  try{
    // Slots 1–4 were reviewed before the carving fork moved from 16 m³ to 6 m³.
    for(const [vol,seenTools] of [[6e6,15],[7.8e6,15],[7.8e6,undefined],[16e6,31]]){
      const store=globalThis.localStorage=storage();
      const bite=cut(1,vol);
      const here={events:[bite],size:growth(earth,1,vol),cal:bite.cal,volume:vol,
        ratio:progressFor(earth,vol),fork:'honey',seenTools};
      store.setItem(storageKey,JSON.stringify({version:4,here}));
      const game=session(''),gear=game.extras.gear;
      assert.equal(game.score.cal,bite.cal);
      assert.equal(gear.local,vol);
      assert.equal(gear.current,toolById.honey);
      assert.equal(gear.latest,seenTools===31?undefined:toolById.plum);
      assert.equal(gear.reviewed(),seenTools!==31);
      game.save();
      const resume=session('');
      assert.equal(resume.extras.gear.current,toolById.honey);
      assert.equal(resume.extras.gear.latest,undefined);
      assert(resume.extras.equip('plum'));
      assert.equal(session('').extras.gear.current,toolById.plum);
    }
  }finally{delete globalThis.localStorage}
});

test('the sixth point scales with party size and the cake server follows the shared score',()=>{
  for(const players of [1,2,3,4]){
    const host=session(),guest=session();
    const eat=volume=>credit(host,cut(host.score.bites+1,volume*partyCost(players)),players);
    eat(246000);assert.equal(host.extras.earned,5);
    eat(9000);assert.equal(host.extras.earned,6);
    assert.equal(host.extras.gear.owned(toolById.honey),host.score.cal>=125000);
    const previous=host.score.cal;
    if(previous<125000){
      credit(host,cut(3,3*(124999-previous)),players);
      assert(!host.extras.gear.owned(toolById.honey));
      credit(host,cut(4,3),players);
    }
    assert(host.extras.gear.owned(toolById.honey));
    guest.setGuest();
    guest.adopt(unpackWorld(packWorld(host.here)));
    assert.equal(guest.extras.earned,6);
    assert.equal(guest.extras.gear.current.id,'honey');
    assert.equal(guest.extras.gear.total,host.score.cal);
    near(guest.extras.gear.local,guest.here.volume/partyCost(players));
    near(guest.here.volume,host.here.volume);
  }
});

test('guest views keep their own character, tool and affordable ranks, without replacing a personal save',()=>{
  const store=globalThis.localStorage=storage();
  try{
    const guest=session(''),host=session();
    for(let i=1;i<=245;i++)credit(guest,cut(i,1100),1);
    guest.here.character='dot';guest.extras.equip('mint');
    assert(guest.extras.take('quick'));assert(guest.extras.take('stride'));
    guest.save();
    const parked=structuredClone(guest.here),first=guest.here.events[0];
    const saved=[...store.entries],{here,book,extras}=guest;
    host.here.character='mack';credit(host,cut(1),2);host.extras.take('wide');
    assert.throws(()=>guest.adopt(host.here));
    guest.setGuest();guest.adopt(host.here);
    assert(guest.guest&&!guest.canSave);
    assert.equal(here,guest.here);assert.equal(book,guest.book);assert.equal(extras,guest.extras);
    assert.deepEqual([...book],[['lemon',1]]);
    assert.equal(here.character,'dot');assert.equal(extras.gear.current.id,'mint');
    assert.deepEqual(here.picks,['quick']);
    extras.refund('quick');extras.take('press');assert(extras.equip('dessert'));
    here.character='nia';guest.save();guest.save(true);
    assert.equal(guest.clear(),false);
    assert.deepEqual([...store.entries],saved);
    assert.equal(host.here.character,'mack');assert.deepEqual(host.here.picks,['wide']);
    guest.adopt(unpackWorld(packWorld(host.here)));
    assert.equal(here.character,'nia');assert.deepEqual(here.picks,['press']);
    guest.setGuest(false);
    assert(guest.canSave&&!guest.guest);assert.equal(here.events[0],first);
    assert.deepEqual(here,parked);assert.deepEqual(session('').here,parked);
    guest.save();assert.deepEqual([...store.entries],saved);
  }finally{delete globalThis.localStorage}
});

test('a returning tab cannot erase a newer host commit, including an upgraded legacy save',()=>{
  const store=globalThis.localStorage=storage();
  try{
    const h=session().here;
    h.events=[{...cut(1),sweet:'cone'}];
    store.setItem(storageKey,JSON.stringify({version:3,here:h}));
    const host=session(''),other=session('');
    other.setGuest(true);other.adopt(host.here);
    credit(host,cut(2),2);host.save();
    const latest=[...store.entries];
    other.save();other.setGuest(false);other.save(true);other.save();other.clear();
    assert.deepEqual([...store.entries],latest);
    const read=session('');
    assert.equal(read.score.bites,2);assert.equal(read.here.events[1].players,2);
    assert.equal(read.here.events[0].snow,true);
    assert.equal(read.here.legacyPoints,host.here.legacyPoints);
    assert.deepEqual(read.here,host.here);
  }finally{delete globalThis.localStorage}
});

test('reject malformed remote geometry, metadata and page tables before adopting a guest world',()=>{
  const prop={key:'velvet',vol:81,cal:27,seed:123,
    recipe:{p:[2,1,3],n:[0,1,0],u:[1,0,0],tag:928,slot:0,stroke:{body:1,biteScale:1}}};
  assert(validEvent(prop));assert(validEvent(cut(1)));
  for(const edit of [
    e=>e.players=5,e=>e.key='toString',e=>e.vol=Infinity,e=>e.cal='234',
    e=>e.cell.entry=[NaN,0,1],e=>e.up=[0,0,0],e=>e.stroke.detail=5000,
    e=>e.stroke.restoring=999,e=>e.stroke.tool='prototype',e=>e.stroke.edge[2]=null,
    e=>e.stroke.links=Array(20).fill([1,0,1,5]),e=>e.stroke.links[0][0]='1',
    e=>e.recipe=prop.recipe,e=>e.stroke.stance=[0,0,1,1,-1]
  ]){
    const e=cut(1);edit(e);assert(!validEvent(e),String(edit));
  }
  const v=session(),h=session();
  credit(h,prop,3);credit(h,cut(2),3);
  v.setGuest(true);v.adopt(h.here);const old=structuredClone(v.here);
  assert(!validWorld({...old,view:[1,1,1]}));
  const view=[0,0,0,1,-1.57,0,0,0,0,1,6371018,1.71,70];
  assert(validWorld({...old,view}));
  for(const index of [3,9,12])assert(!validWorld({...old,view:view.map((x,i)=>index===i?0:x)}));
  assert.throws(()=>v.adopt({...old,events:[{...prop,recipe:{...prop.recipe,tag:-1}}]}));
  assert.deepEqual(v.here,old);
  const packet=packWorld(h.here);
  assert.throws(()=>unpackWorld({...packet,pages:[]}));
  assert.throws(()=>unpackWorld({...packet,count:1}));
  assert.throws(()=>unpackWorld({...packet,pages:[JSON.stringify([['{}'],Array(10000).fill(0),''])]}));
  assert.throws(()=>unpackWorld({...packet,pages:[JSON.stringify([['{}'],[0],'~x'])]}));
  for(const mode of ['legacy','wire','storage']){
    const exact=[{word:'',n:-0,ok:false,values:[Number.MIN_VALUE,Number.MAX_VALUE,1.37e19]}];
    assert.deepEqual(decodePage(encodePage(exact,mode)),exact);
  }
});

test('host idle work reuses sealed pages without losing recent edits, a replacement cut or a new join',()=>{
  const callbacks=new Map();
  const old=globalThis.requestIdleCallback,cancel=globalThis.cancelIdleCallback;
  let token=0;
  globalThis.requestIdleCallback=f=>{callbacks.set(++token,f);return token};
  globalThis.cancelIdleCallback=k=>callbacks.delete(k);
  const run=()=>{
    assert.equal(callbacks.size,1);
    const [key,f]=callbacks.entries().next().value;
    callbacks.delete(key);f({timeRemaining:()=>0});
  };
  try{
    const host=session(),h=host.here;
    h.events=Array.from({length:500},(_,i)=>cut(i+1));
    const baseline=packWorld(h),release=warmWorld(h);
    run();run();assert.equal(callbacks.size,0);
    assert.deepEqual(packWorld(h),baseline);
    h.events.at(-35).stroke.cant=-.4;
    h.events[28]=cut(29,391.37122);
    h.events.splice(-30);
    assert.deepEqual(unpackWorld(packWorld(h)),h);
    for(let i=0;i<190;i++)h.events.push(cut(h.events.length+1));
    host.save();assert.equal(callbacks.size,1);
    const close=warmWorld(h);
    release();run();
    assert.deepEqual(unpackWorld(packWorld(h)),h);
    close();assert.equal(callbacks.size,0);
    host.save();assert.equal(callbacks.size,0);
  }finally{
    if(old)globalThis.requestIdleCallback=old;else delete globalThis.requestIdleCallback;
    if(cancel)globalThis.cancelIdleCallback=cancel;else delete globalThis.cancelIdleCallback;
  }
});

test('an unknown or damaged local run cannot be replaced by the startup autosave',()=>{
  const store=globalThis.localStorage=storage();
  try{
    const h=session().here;
    for(const text of ['{','{"version":91,"here":{}}',JSON.stringify({version:4,here:{...h,events:[null]}})]){
      store.setItem(storageKey,text);
      const game=session('');
      assert(!game.canSave);assert.equal(game.score.bites,0);
      game.save();game.save(true);
      assert.equal(store.getItem(storageKey),text);
    }
  }finally{delete globalThis.localStorage}
});

// Stress both a long overland save and four players exploiting the
// ladle on water. The same physical stroke earns more on the latter.
for(const waterPeriod of [65,26])test('a four-player route fits local and network storage at '+(1300/waterPeriod)+'% water',()=>{
  const game=session(),perks=game.extras,goal=earth.goal*1e6;
  let clock=0;
  for(let i=0;i<22000&&game.here.volume<goal;i++){
    const e=cut(i+1);
    e.key=e.cell.key=i%waterPeriod<13?'blueberry':'matcha';
    const p=perks.stroke({cell:e.cell}),s=game.absolute,scale=biteSize(s)*p.width;
    e.stroke.biteScale=scale;e.stroke.body=s;e.stroke.tool=p.tool;
    e.vol=Math.min(goal-game.here.volume,112*scale**3*(1+p.depth));
    e.cal=Math.max(1,Math.round(e.vol/3));e.cell.x=s<9?0:120;
    clock+=((timings.ready+timings.return)/p.tempo+.22)/4;
    credit(game,e,4);
    for(const id of ['wide','quick','press','switch','layers','stride']){
      while(perks.available&&perks.levels[id]<perks.ceiling)assert(perks.take(id));
    }
    if(perks.gear.unlocked(9)&&perks.gear.current.id!=='tide')assert(perks.equip('tide'));
  }
  // Full team calories unlock the ladle sooner than team-adjusted growth.
  // The measured four-seat runs take about 117 and 96 minutes respectively.
  if(waterPeriod===65){
    assert(game.score.bites>16000&&game.score.bites<17500);
    assert(clock>=110*60&&clock<125*60,clock+' seconds');
  }else{
    assert(game.score.bites>13000&&game.score.bites<14500);
    assert(clock>=90*60&&clock<105*60,clock+' seconds');
  }
  assert.equal(game.here.ratio,1);assert.equal(perks.earned,48);
  assert(game.absolute>heightFor(goal)*.99999);
  const store=storage();biteLog(store).write(game.version,game.here);
  const chars=[...store.entries].reduce((sum,[k,v])=>sum+k.length+v.length,0);
  assert(chars<5*1024*1024,chars+' stored characters');
  assert.deepEqual(biteLog(store).read().here,game.here);
  const wire=JSON.stringify(packWorld(game.here));
  assert(wire.length<12*1024*1024);
  assert.deepEqual(unpackWorld(JSON.parse(wire)),game.here);
});
