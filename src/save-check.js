import {keys as flavors} from './flavors.js';
import {biteSize} from './growth.js';
import {toolById,tools} from './cutlery.js';
import {totalVolume,planetRadius as R} from './dimensions.js';
import {pageSize,tail,encodePage,decodePage} from './bite-log.js';

// Room packets are data supplied by another browser. Accept only small,
// finite cutting parameters before a packet can enter the terrain worker,
// the real-time mesh, or the host's saved world.
const maxVolume=totalVolume*1e6,maxBites=32768;
const bounded=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi;
const integer=(n,lo,hi)=>Number.isInteger(n)&&n>=lo&&n<=hi;
const flag=v=>v===undefined||typeof v==='boolean';
const name=v=>flavors.includes(v);
const tool=id=>typeof id==='string'&&Object.hasOwn(toolById,id);
const count=n=>integer(n,1,4);
const seconds=v=>bounded(v,0,1e10);
function vector(a,length,bound){
  if(!Array.isArray(a)||a.length!==length)return false;
  for(let i=0;i<length;i++)if(!bounded(a[i],-bound,bound))return false;
  return true;
}
const direction=v=>vector(v,3,1.001)&&bounded(Math.hypot(...v),.995,1.005);
function record(fields){
  const allowed=new Set(fields.split(' '));
  return o=>o!==null&&typeof o==='object'&&Object.getPrototypeOf(o)===Object.prototype&&
    Object.keys(o).every(k=>allowed.has(k));
}
const stroke=record('press cant rake pull twist held body biteScale light edge tool form detail stance plunge extraDepth pitchScale links closed flavor surfaceOnly');
const forms=['knife','spoon','carve','grip','slab','ladle','spade','melon','pizza','icecream','whisk','star','golden'];
function validStroke(s){
  if(!stroke(s)||!bounded(s.biteScale,.01,2e8)||!flag(s.held)||!flag(s.closed)||!flag(s.surfaceOnly))return false;
  for(const k of ['press','cant','rake','pull','twist']){
    if(s[k]!==undefined&&!bounded(s[k],-1.01,1.01))return false;
  }
  if(s.body!==undefined&&(!bounded(s.body,.01,R)||s.biteScale>3.5*biteSize(s.body)))return false;
  if(s.plunge!==undefined&&!bounded(s.plunge,.1,6))return false;
  if(s.extraDepth!==undefined&&!bounded(s.extraDepth,0,5))return false;
  if(s.pitchScale!==undefined&&!bounded(s.pitchScale,.05,10))return false;
  if(s.detail!==undefined&&!integer(s.detail,6,32))return false;
  if(s.light!==undefined&&!direction(s.light))return false;
  if(s.edge!==undefined&&!vector(s.edge,4,1))return false;
  if(s.tool!==undefined&&!tool(s.tool)||s.form!==undefined&&!forms.includes(s.form))return false;
  if(s.flavor!==undefined&&!name(s.flavor))return false;
  if(s.stance!==undefined&&(!vector(s.stance,5,R)||!direction(s.stance.slice(0,3))||
      !bounded(s.stance[3],0,R)||!bounded(s.stance[4],0,1)))return false;
  if(s.links!==undefined){
    if(!Array.isArray(s.links)||s.links.length>3)return false;
    for(const v of s.links){
      if(!vector(v,4,0xffffffff)||!bounded(v[0],-1.001,1.001)||!bounded(v[1],-1.001,1.001)||
        !bounded(v[2],0,2)||!integer(v[3],0,0xffffffff))return false;
    }
  }
  return true;
}
const bite=record('key cal vol seed recipe cell up stroke n players snow outside beyondValley reachedAt');
const terrain=record('x y z key entry');
const object=record('tag slot p n u stroke');
export function validEvent(e){
  if(!bite(e)||!name(e.key)||!integer(e.seed,0,0xffffffff)||!bounded(e.vol,0,maxVolume)||
    !integer(e.cal,1,maxVolume)||!flag(e.snow)||!flag(e.outside)||!flag(e.beyondValley))return false;
  if(e.players!==undefined&&!count(e.players)||e.n!==undefined&&!integer(e.n,1,maxBites)||
     e.reachedAt!==undefined&&!seconds(e.reachedAt))return false;
  const {cell:c,recipe:r}=e;
  if(c!==undefined)return r===undefined&&terrain(c)&&name(c.key)&&c.key===e.key&&
    bounded(c.x,-2*R,2*R)&&bounded(c.z,-2*R,2*R)&&bounded(c.y,-3*R,R)&&
    (c.entry===undefined||direction(c.entry))&&direction(e.up)&&validStroke(e.stroke);
  return e.up===undefined&&e.stroke===undefined&&object(r)&&integer(r.tag,0,100000)&&
    integer(r.slot,0,4)&&vector(r.p,3,2*R)&&direction(r.n)&&direction(r.u)&&validStroke(r.stroke);
}
const world=record('events size ratio cal volume view picks seconds townSeconds partialTownTime legacyPoints priorRun character fork seenTools classicCuts widthCuts goalCuts goalSlot');
function validView(v){
  // Body and sky are independent rotations. Both propagate to the next
  // recorded stroke, so a malformed frame must not enter a guest camera.
  return vector(v,13,R*3)&&bounded(Math.hypot(...v.slice(0,4)),.995,1.005)&&
    bounded(v[4],-1.58,1.58)&&integer(v[5],0,1)&&bounded(Math.hypot(...v.slice(6,10)),.995,1.005)&&
    bounded(v[10],0,R*2)&&bounded(v[11],0,R)&&bounded(v[12],1,179);
}
function validHeader(here,count=here?.events?.length){
  if(!world(here)||!bounded(here.size,1,R)||!bounded(here.ratio,0,1)||
    !bounded(here.cal,0,maxVolume)||!bounded(here.volume,0,maxVolume*1.001)||
    !Array.isArray(here.events)||here.events.length>maxBites)return false;
  if(here.view!=null&&!validView(here.view))return false;
  if(here.picks!==undefined&&(!Array.isArray(here.picks)||here.picks.length>48||
    !here.picks.every(p=>['wide','quick','stride','press','switch','layers'].includes(p))))return false;
  if(here.classicCuts!==undefined&&!integer(here.classicCuts,0,count))return false;
  if(here.widthCuts!==undefined&&!integer(here.widthCuts,0,count))return false;
  if(here.goalCuts!==undefined&&!integer(here.goalCuts,0,count))return false;
  if(here.goalSlot!==undefined&&(!here.goalCuts||!integer(here.goalSlot,0,tools.length)))return false;
  if(here.seenTools!==undefined&&!integer(here.seenTools,0,(1<<tools.length)-1))return false;
  if(here.fork!==undefined&&!tool(here.fork)||here.character!==undefined&&
    !['hal','nia','mack','dot'].includes(here.character))return false;
  if(!flag(here.priorRun)||!flag(here.partialTownTime)||
    here.legacyPoints!==undefined&&!integer(here.legacyPoints,0,1000)||
    here.seconds!==undefined&&!seconds(here.seconds)||here.townSeconds!==undefined&&!seconds(here.townSeconds))return false;
  return true;
}
export function validWorld(here){
  if(!validHeader(here))return false;
  for(const event of here.events)if(!validEvent(event))return false;
  return true;
}

// Reuse the save page format for large join snapshots. It preserves the
// original doubles and avoids transmitting long field names for every cut.
const packet=record('meta count pages');
const warm=new WeakMap();
function wirePage(events,at,cache){
  // As in the save log, only sealed pages are immutable. Recheck their
  // references in case this is a new branch of the same event array.
  const slot=at/pageSize,old=cache?.pages[slot];
  if(old&&old.rows.every((e,i)=>e===events[at+i]))return old.text;
  const rows=events.slice(at,at+pageSize);
  for(const e of rows)if(!validEvent(e))throw Error('This world cannot be shared.');
  const text=encodePage(rows,'wire');
  if(cache&&at+pageSize+tail<=events.length)cache.pages[slot]={rows,text};
  return text;
}
// While hosting, prepare old strokes in short idle slices, before a
// guest needs them. The live tail is always encoded at the join instant.
export function warmWorld({events}){
  warm.get(events)?.release();
  const cache={pages:[],queue,release};
  const idle=typeof requestIdleCallback==='function'&&typeof cancelIdleCallback==='function';
  let handle=null;
  function queue(){
    if(handle!==null||(cache.pages.length+1)*pageSize+tail>events.length)return;
    handle=idle?requestIdleCallback(prepare,{timeout:90}):setTimeout(prepare,16);
  }
  function prepare(deadline){
    if(warm.get(events)!==cache)return;
    handle=null;
    const until=performance.now()+Math.min(3,deadline?.timeRemaining()??2);
    try{
      while((cache.pages.length+1)*pageSize+tail<=events.length){
        wirePage(events,cache.pages.length*pageSize,cache);
        if(performance.now()>=until)break;
      }
    }catch{
      // A malformed record is reported to the joining guest by packWorld.
      // It must never stop a host already playing their own world.
      release();return;
    }
    queue();
  }
  function release(){
    if(warm.get(events)!==cache)return;
    if(handle!==null){
      if(idle)cancelIdleCallback(handle);else clearTimeout(handle);
    }
    cache.pages.length=0;
    warm.delete(events);
  }
  warm.set(events,cache);
  queue();
  return release;
}
export function queueWorld({events}){warm.get(events)?.queue()}
export function packWorld(here){
  if(!validHeader(here))throw Error('This world cannot be shared.');
  const {events,...meta}=here,pages=[];
  const cache=warm.get(events);
  for(let i=0;i<events.length;i+=pageSize)pages.push(wirePage(events,i,cache));
  return {meta:structuredClone(meta),count:events.length,pages};
}
export function unpackWorld(data){
  if(!packet(data)||!world(data.meta)||'events' in data.meta||
    !integer(data.count,0,maxBites)||!Array.isArray(data.pages)||data.pages.length!==Math.ceil(data.count/pageSize))
    throw Error('Invalid shared world.');
  const events=[],state={...data.meta,events};
  if(!validHeader(state,data.count))throw Error('Invalid shared world.');
  for(const page of data.pages){
    const cuts=decodePage(page);
    if(cuts.length!==Math.min(pageSize,data.count-events.length))throw Error('Incomplete shared world.');
    if(!cuts.every(validEvent))throw Error('Invalid shared cut.');
    events.push(...cuts);
  }
  return state;
}
