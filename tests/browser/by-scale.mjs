// Run after any complete browser journeys. Times are active simulation seconds.
// Use the position at the first bite after leaving the lot, not an arbitrary size.
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {scoopRadius} from '../../src/portions.js';
import {marks} from '../../src/tasting.js';
import {onBlock, inValley, forks, records, qualifies} from '../../src/cutlery.js';
import {V} from '../../src/lib.js';

const get=(stem)=>JSON.parse(readFileSync(new URL(stem+'.json',import.meta.url)));
const args=process.argv.slice(2);
assert(args.length,'Pass one or more completed run prefixes');
const keys=args;
for(const key of keys){
  const {entries,seconds,ratio,bites}=get(key);
  const {here}=get(key+'save'+bites);
  assert.equal(here.events.length,bites);
  assert.equal(here.seconds,seconds);
  assert.equal(ratio,1);
  const rows=entries.filter(b=>!b.miss).map((r,i)=>{
    const event=here.events[i];
    assert.equal(event.n,i+1);
    assert.equal(event.n,r.n);
    assert.equal(event.key,r.key);
    const position=V().fromArray(r.pos);
    const outside=!onBlock(position),beyond=!inValley(position);
    // Use the width the fork started with. A thin corner, a ragged rim or
    // a cut intersecting a previous hole changes how much actually comes off.
    const stroke=event.stroke||event.recipe.stroke;
    const width=2*scoopRadius*stroke.biteScale;
    assert(width>0);
    // New runs log the size credited at the swallow. Older summaries
    // only recorded the camera's size as the utensil returned.
    const absolute=r.absolute??r.s;
    assert(Number.isFinite(absolute)&&absolute>=1);
    return {...r,snow:event.snow,outside,beyond,width,absolute,clock:r.n===bites?seconds:r.clock};
  });
  assert.equal(rows.length,bites);
  const firstWidth=n=>rows.find(r=>r.width>=n);
  const exit=rows.find(r=>r.outside),snow=rows.find(r=>r.snow);
  const [hill,ridge,region,continent]=[200,1000,100000,1000000].map(firstWidth);
  const milestones=[exit,snow,hill,ridge,region,continent,rows.at(-1)];
  assert([exit,hill,ridge,region,continent].every(Boolean),'Missing core milestone');
  assert(hill.n<=ridge.n&&ridge.n<=region.n&&region.n<=continent.n);
  const gap=rows.slice(ridge.n,continent.n),late=rows.slice(region.n,continent.n);
  const round=value=>value==null?null:+value.toFixed(2);
  const townTime=rows.reduce((t,r,i)=>t+(r.outside?0:r.clock-(rows[i-1]?.clock||0)),0);
  const splits=records(here.events);
  if(here.townSeconds!=null){
    assert(here.townSeconds>=0&&here.townSeconds<=seconds);
    for(const [width,time] of splits){
      const sample=width==='snow'?snow:firstWidth(width);
      if(time!=null)assert(time<=sample.clock+.02&&time>=0,'The clock must stop at the swallow');
    }
  }
  // The world panel timestamps the swallow, a fraction of a second
  // before the tool returns. Report that value wherever it was saved.
  const elapsed=r=>r&&(here.events[r.n-1].reachedAt??r.clock);
  const rewards={},sizes={};
  let total=0;
  const totals=here.events.map(e=>total+=e.cal);
  for(const f of forks){
    const starter=qualifies(f,0);
    const first=rows.find(r=>qualifies(f,totals[r.n-1]));
    rewards[f.id]=starter?0:round(elapsed(first));
    sizes[f.id]=starter?1:round(first?.absolute);
  }
  const valleyExit=rows.find(r=>r.beyond);
  console.log(key,JSON.stringify({
    times:milestones.map(m=>round(m===rows.at(-1)?seconds:elapsed(m))),
    counts:milestones.map(m=>m?.n??null),
    townTime:round(here.townSeconds??townTime),perBiteTownTime:round(townTime),
    personal:Object.fromEntries([...splits].map(([k,v])=>[k,round(v)])),townBites:rows.filter(e=>!e.outside).length,
    rewards,sizes,firstBeyondValley:round(elapsed(valleyExit)),exitSize:round(exit.s),valleyExitSize:round(valleyExit?.s),
    misses:entries.length-bites,tools:[...new Set(rows.map(r=>r.used))],
    snowWidth:round(snow?.width),
    gap:round(elapsed(continent)-elapsed(ridge)),
    bites:gap.length,
    upgrades:marks.filter(m=>m>ridge.s&&m<=continent.s).length,
    blueberry:late.filter(r=>r.key==='blueberry').length,
    late:late.length,
    turns:rows.filter((r,i)=>i&&r.key!==rows[i-1].key).length
  }));
}
