import test from 'node:test';
import assert from 'node:assert/strict';
import {latePower,formerWidths} from '../src/late-progression.js';
import {tools,toolById,widthOf} from '../src/cutlery.js';
import {scoopRadius} from '../src/portions.js';
import {tasting,upgrades} from '../src/tasting.js';
import {actions,timings} from '../src/fork.js';
import {V} from '../src/lib.js';
import {spoon} from '../src/tear.js';
import {measure} from '../src/serving.js';
import {servingSize,bodyVolume,growth} from '../src/growth.js';
import {earth,journey,packWorld,unpackWorld,validWorld,progressFor} from '../src/journey.js';
import {biteLog} from '../src/bite-log.js';

const ids=['melon','tide','pizza','ember','icecream','whisk','star','golden'];
const additions=['melon','pizza','icecream','whisk','star','golden'];
const close=(a,b)=>assert(Math.abs(a-b)<1e-10*b,a+' vs '+b);
const cut=(width,n=1,vol=100)=>({
  n,vol,key:'matcha',cal:Math.max(1,Math.round(vol/3)),seed:n,
  cell:{key:'matcha',x:0,y:0,z:0},up:[0,1,0],
  stroke:{biteScale:width/(2*scoopRadius)}
});

test('old town, shovel and ocean bites retain their exact growth credit',()=>{
  // Swallowed volume, size and the next serving from the nine-tool game.
  for(const [eaten,size,volume,after] of [
    [21218941.78199161,5.531202000049612,110012.61514320984,5.5363509042997805],
    [307858549.0364227,8.853285465732707,474471.6001127241,8.85660019656827],
    [22200464227.71655,30.030011086844873,112682782.02503356,30.06987408263587]
  ]){
    close(bodyVolume(size)-bodyVolume(1),eaten);
    close(growth(earth,size,volume),after);
  }
});

test('calorie goals pay once at the swallow, rewind and pay again on a new branch',()=>{
  const here={picks:[],cal:20e6,events:[cut(1,1,60e6)],fork:'scoop',seenTools:127,seconds:0};
  const run={absolute:6.58,here,save(){}},perks=tasting(run),gear=perks.gear;
  const bite=e=>{
    const result={};
    here.events.push(e);here.cal+=e.vol?e.cal:0;
    perks.award(result,e);
    return result.foundForks.map(f=>f.id);
  };
  assert.deepEqual(tools.slice(7).map(f=>f.id),ids);
  for(const id of ids){
    const tool=toolById[id],width=1.2;
    assert.equal(gear.next,tool);
    assert.deepEqual(bite(cut(5000,1,3*(tool.goal-here.cal-1))),[]);
    assert.deepEqual(bite(cut(width,1,0)),[]);
    assert(!perks.equip(id));
    const e=cut(width,1,3);
    assert.equal(widthOf(e),width);
    assert.deepEqual(bite(e),[id]);
    assert.equal(e.reachedAt,0);
    assert.equal(gear.latest,tool);
    assert(perks.equip(id));
    const p=perks.stroke({cell:e.cell});
    assert.equal(p.tool,id);
    close(p.width,latePower[id].width);
    close(p.tempo,latePower[id].tempo);
    here.cal-=here.events.pop().cal;perks.recalc();
    assert(!gear.owned(tool));
    assert(!perks.equip(id));
    assert.deepEqual(bite({vol:1,cal:1,key:e.key,recipe:{stroke:e.stroke}}),[id]);
    assert.equal(gear.latest,tool);
    assert(gear.reviewed());
  }
  assert.equal(gear.next,undefined);
});

// Compare actual portions on level ground, using the same contact angle
// and seeds for each utensil. Normalize by the cube of the bite scale.
function averageCut(tool,plunge){
  const stroke={tool,form:actions[tool].form,body:20,biteScale:40,unit:20,
    held:true,press:.69,cant:-.38,rake:.66,plunge};
  let total=0;
  for(let i=0;i<16;i++){
    const solid=spoon(V(),V(0,0,1),V(0,1,0),scoopRadius*stroke.biteScale,
      135913647*i+375918,true,1,stroke,'matcha');
    total+=measure(solid,(x,y,z)=>-z);
  }
  return total/(16*stroke.biteScale**3);
}

test('later tools lift more cake per second on fresh ground and all benefit from Arm',()=>{
  const here={picks:[],cal:150e12,events:[cut(1.3,1,450e12)]};
  const perks=tasting({absolute:900000,here,save(){}}),initial=new Map();
  for(const rank of [0,8]){
    while(perks.levels.press<rank)assert(perks.take('press'));
    let previous=0;
    for(const tool of ['scoop',...ids]){
      assert(perks.equip(tool));
      const p=perks.stroke({cell:{key:'matcha'}});
      const total=averageCut(tool,1+p.depth+p.extra)*p.width**3;
      if(rank)assert(total>initial.get(tool),tool+' ignored the depth upgrade');
      else initial.set(tool,total);
      const rate=total*p.tempo;
      assert(rate>previous,tool+' lost ground to the previous tool');
      previous=rate;
    }
  }
});

for(const players of [1,2])test('tool intervals with the '+(players===1?'solo':'shared')+' serving size',()=>{
  // Start at the spatula and switch as each new implement arrives.
  // Use the held stroke cadence plus a brief step between bites. This
  // model leaves out misses, rough terrain and changes of flavor.
  const here={cal:20e6,events:[cut(.93,1,60e6)],picks:[],fork:'scoop'};
  const run={absolute:6.58,here,save(){}},perks=tasting(run);
  const order=['wide','quick','stride','switch','press','layers'];
  const gaps=[],samples=new Map();
  let elapsed=0;
  for(let n=0;n<4000&&gaps.length<ids.length;n++){
    for(const id of order)while(perks.available&&perks.levels[id]<perks.ceiling)assert(perks.take(id));
    const p=perks.stroke({cell:{key:'matcha'}}),plunge=1+p.depth+p.extra;
    const key=p.tool+' '+plunge;
    if(!samples.has(key))samples.set(key,averageCut(p.tool,plunge));
    const scale=servingSize(run.absolute,1,players)*p.width,vol=samples.get(key)*scale**3;
    const e=cut(2*scoopRadius*scale,n+2,vol),b={};
    e.cell.x=4000;
    elapsed+=(1.411+timings.return)/p.tempo+.22;
    run.absolute=growth(earth,run.absolute,vol);
    here.events.push(e);here.cal+=e.cal;perks.award(b,e);
    for(const tool of b.foundForks){
      assert.equal(tool.id,ids[gaps.length]);
      assert(perks.equip(tool.id));
      gaps.push(elapsed/60);elapsed=0;
    }
  }
  assert.equal(gaps.length,ids.length);
  // The solo curve slows down through the mountains. The shared
  // curve still uses the original sizes and cadence. Check the existing
  // Whisk-to-fork budget as well as the new split within it.
  const final=gaps.splice(-2);
  const interval=final[0]+final[1];
  if(players===1){
    assert(final.every(m=>m>10&&m<15),final+' min for the two star intervals');
    assert(interval>20&&interval<26);
    assert(gaps.slice(3).every(m=>m>15&&m<23),gaps+' min in the mountains');
    gaps.splice(3);
  }else{
    assert(final.every(m=>m>3&&m<6));
    gaps.push(interval);
  }
  assert(gaps.every(m=>m>7&&m<17),gaps.join(', ')+' min between tools');
  const mean=gaps.reduce((sum,m)=>sum+m,0)/gaps.length;
  assert(mean>=10&&mean<=15,mean+' min on average');
});

test('nine-tool saves unlock past widths from sealed pages and keep purchases, selection and review state',()=>{
  const entries=new Map(),prior=globalThis.localStorage;
  const store=globalThis.localStorage={
    getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)
  };
  try{
    const size=900000,volume=bodyVolume(size)-bodyVolume(1);
    const events=Array.from({length:240},(_,i)=>cut(i===140?formerWidths.golden:1.8,i+1,volume/240));
    const picks=upgrades.flatMap(u=>Array(8).fill(u.id));
    const saved={events,size,volume,ratio:progressFor(earth,volume),picks,legacyPoints:2,
      cal:events.reduce((sum,e)=>sum+e.cal,0),seconds:8241,fork:'ember',seenTools:511};
    biteLog(store).write(4,saved);
    const live=journey(new URLSearchParams()),{gear}=live.extras;
    assert.deepEqual(live.here.events,events);
    assert.equal(live.here.size,size);
    assert.equal(live.here.legacyPoints,2);
    assert.deepEqual(live.here.picks,picks);
    assert.equal(live.extras.available,0);
    assert.equal(gear.current.id,'ember');
    assert.deepEqual(tools.filter(gear.unseen).map(f=>f.id),additions);
    assert(gear.reviewed());
    assert(live.extras.equip('golden'));
    const resumed=journey(new URLSearchParams());
    assert.deepEqual(resumed.here,live.here);
    assert.equal(resumed.extras.gear.latest,undefined);
    assert.equal(resumed.extras.gear.current.id,'golden');
    assert(!validWorld({...live.here,seenTools:1<<tools.length}));
    const guest=journey(new URLSearchParams('frames'));
    guest.setGuest();
    guest.adopt(unpackWorld(packWorld(resumed.here)));
    assert(guest.extras.equip('golden'));
    assert.equal(guest.extras.gear.widest,gear.widest);
    assert.equal(guest.extras.earned,48);
  }finally{
    if(prior===undefined)delete globalThis.localStorage;
    else globalThis.localStorage=prior;
  }
});

test('a migrated save keeps its whole sequence, but future wide cuts cannot skip goals',()=>{
  const shot=cut(1.3,1,6e6);
  const old={events:[shot],cal:shot.cal,size:4,volume:shot.vol,ratio:progressFor(earth,shot.vol),
    classicCuts:0,widthCuts:0,seconds:20,picks:[]};
  const guest=journey(new URLSearchParams('frames'));
  guest.setGuest();
  guest.adopt(unpackWorld(packWorld(old)));
  const {here,extras}=guest;
  assert.equal(here.goalCuts,1);
  assert.equal(here.goalSlot,8);
  assert.deepEqual(tools.filter(extras.gear.owned),tools.slice(0,8));
  assert.equal(extras.gear.next.id,'tide');
  assert(!validWorld({...here,goalCuts:2}));
  assert(!validWorld({...here,goalSlot:tools.length+1}));
  const wide=cut(500,2);
  here.events.push(wide);here.cal+=wide.cal;extras.award({},wide);
  guest.adopt(unpackWorld(packWorld(here)));
  assert.equal(extras.gear.next.id,'tide');
  assert(extras.equip('melon'));
  here.events.length=0;here.cal=0;here.size=1;extras.recalc();
  assert.equal(here.goalCuts,0);
  assert.equal(here.goalSlot,undefined);
  here.events.push(shot);here.cal=shot.cal;extras.award({},shot);
  assert.equal(extras.gear.next.id,'tongs');
  assert(!extras.equip('melon'));
});

test('pre-size saves keep earned tools in co-op but rewinding and replaying a wide scoop uses calories',()=>{
  for(const [fork,size,width] of [['whisk',70,30],['golden',950,450]]){
    const volume=bodyVolume(size)-bodyVolume(1),events=[cut(width,1,volume)];
    const saved={events,size,volume,ratio:progressFor(earth,volume),cal:events[0].cal,
      fork,classicCuts:0,seconds:3400,picks:[]};
    const guest=journey(new URLSearchParams('frames'));
    guest.setGuest();
    guest.adopt(unpackWorld(packWorld(saved)));
    assert.equal(guest.here.classicCuts,0);
    assert.equal(guest.here.widthCuts,1);
    assert(guest.extras.equip(fork));
    assert.equal(unpackWorld(packWorld(guest.here)).widthCuts,1);
    assert(!validWorld({...guest.here,widthCuts:2}));
    guest.here.events.pop();guest.here.cal=0;guest.extras.recalc();
    assert.equal(guest.here.widthCuts,0);
    guest.here.events.push(events[0]);guest.here.cal=events[0].cal;guest.extras.recalc();
    assert(!guest.extras.equip(fork));
  }
});

test('saved bits follow each utensil and only the migrated cuts count toward the former goals',()=>{
  const entries=new Map(),prior=globalThis.localStorage;
  const store=globalThis.localStorage={
    getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)
  };
  try{
    for(const [width,size,selected,seen,unseen] of [
      [1.3,7.74,'tide',255,['melon']],
      [1.8,8.68,'ember',511,['melon','pizza']],
      [2.25,12,'melon',1023,['pizza']],
      [4.1,19,'pizza',2047,[]],
      [12,38,'icecream',4095,[]]
    ]){
      entries.clear();
      const volume=bodyVolume(size)-bodyVolume(1),events=[cut(width,1,volume)];
      const before={events,size,volume,ratio:progressFor(earth,volume),cal:events[0].cal,
        fork:selected,seenTools:seen,seconds:2180,picks:['wide','press']};
      biteLog(store).write(4,before);
      const live=journey(new URLSearchParams()),{gear}=live.extras;
      assert.equal(gear.current.id,selected);
      assert.equal(live.here.classicCuts,1);
      assert.deepEqual(live.here.events,events);
      assert.deepEqual(tools.filter(gear.unseen).map(f=>f.id),unseen);
      assert(gear.unlocked(8)&&gear.unlocked(9));
      if(width>=1.8)assert(gear.unlocked(11));
      gear.reviewed();
      live.save(true);
      const resumed=journey(new URLSearchParams());
      assert.deepEqual(resumed.here,live.here);
      assert(!resumed.extras.gear.latest);
      // A guest inherits the room's earned tools, then returns to their own.
      const guest=journey(new URLSearchParams('frames'));
      guest.setGuest();guest.adopt(unpackWorld(packWorld(resumed.here)));
      assert(guest.extras.equip(selected));
      guest.setGuest(false);
      assert(!guest.extras.equip(selected));
      const packet=packWorld(live.here);
      packet.meta.classicCuts=2;
      assert.throws(()=>unpackWorld(packet));
      assert.throws(()=>packWorld({...live.here,classicCuts:2}));
      if(width===1.3){
        // An ordinary new, wide ladle bite doesn't jump to the shovel.
        const other=cut(1.85,2);
        live.here.events.push(other);live.here.cal+=other.cal;live.extras.award({},other);
        live.save(true);
        const next=journey(new URLSearchParams());
        assert.equal(next.here.classicCuts,1);
        assert(!next.extras.equip('ember'));
        assert(next.extras.equip('tide'));
      }
      live.clear();
      assert.equal(live.here.classicCuts,0);
      live.here.size=8.68;
      const current=cut(1.8,1,bodyVolume(8.68)-bodyVolume(1));live.here.cal=current.cal;
      live.here.events.push(current);live.extras.award({},current);
      live.save(true);
      const fresh=journey(new URLSearchParams()).extras;
      assert(fresh.equip('melon'));
      assert(!fresh.equip('tide')&&!fresh.equip('ember'));
    }
  }finally{
    if(prior===undefined)delete globalThis.localStorage;
    else globalThis.localStorage=prior;
  }
});
