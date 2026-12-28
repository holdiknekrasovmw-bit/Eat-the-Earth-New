// Summarize real checkpoint data after one or more browser journeys.
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {biteLog} from '../../src/bite-log.js';
import {duration} from '../../src/journey.js';
import {marks,pointsFor} from '../../src/tasting.js';

const load=file=>JSON.parse(readFileSync(new URL(file+'.json',import.meta.url)));
const tags=process.argv.slice(2);
assert(tags.length,'Pass one or more journey prefixes such as tour_ hold_');
const results=[];
for(const tag of tags){
  const {entries,bites,seconds,scenes,cameras,ratio,upgrades}=load(tag);
  assert.equal(ratio,1,'Complete the journey before checking its timing');
  assert.equal(cameras,1);
  assert.equal(scenes,1);
  assert.equal(entries.filter(e=>!e.miss).length,bites);
  const {here,version}=load(tag+'save'+bites);
  assert.equal(here.events.length,bites);
  assert.equal(here.seconds,seconds);
  assert.equal(here.picks.length,upgrades.length);
  assert.equal(here.ratio,1);
  assert.equal(here.picks.length,1+marks.filter(m=>here.size>=m).length);
  assert(!here.events.some(e=>'sweet' in e));
  const pages=new Map();
  const storage={getItem:k=>pages.get(k)??null,setItem:(k,v)=>pages.set(k,v),removeItem:k=>pages.delete(k)};
  biteLog(storage).write(version,here);
  assert.deepEqual(biteLog(storage).read().here,here);
  const kb=Math.ceil([...pages].reduce((n,[k,v])=>n+k.length+v.length,0)/1024);
  assert(kb<5*1024,'Save exceeded the storage budget');
  // Use the recorded earning time even if the player banked a point.
  // Older runs spent every point on the bite that earned it.
  const paid=entries.filter(e=>!e.miss);
  const stamps=[];
  for(const e of paid){
    const n=e.earned??e.pts??pointsFor(e.s,e.n);
    assert(n>=stamps.length&&n<=marks.length+1,'Upgrade history out of order');
    while(stamps.length<n)stamps.push(e.n===bites?seconds:e.clock);
  }
  assert.equal(stamps.length,upgrades.length);
  const first=stamps[1];
  const gap=Math.max(...stamps.slice(1).map((t,i)=>t-stamps[i]));
  const last8=stamps.filter(t=>t>=seconds-480).length;
  const mins=s=>Math.round(s/60);
  // Reference heights remain useful after an upgrade is moved earlier.
  const when=m=>mins(entries.find(e=>!e.miss&&e.s>=m).clock);
  results.push({tag,bites,held:entries.filter(e=>e.chain&&!e.miss).length,
    points:upgrades.length,first:Math.round(first)+'s',longestGap:duration(Math.round(gap)),last8,
    '9×':when(9),'65×':when(65),'950×':when(950),'22,000×':when(22000),
    '1,350,000×':when(1350000),finish:duration(seconds),seconds:Math.floor(seconds),KiChars:kb});
}
console.log('First growth point in seconds. Size columns in minutes. Longest gap between points and number earned in the last eight minutes. Save size includes all keys.');
console.table(results);
