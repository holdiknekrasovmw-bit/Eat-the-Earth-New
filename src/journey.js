import {posture,surfaceSize,heightFor,growth} from './growth.js';
import {clamp} from './scalar.js';
import {totalVolume} from './dimensions.js';
export {growth,biteSize} from './growth.js';
import {originalMarks,pointsFor,tasting} from './tasting.js';
import {biteLog} from './bite-log.js';
import {onBlock} from './cutlery.js';
import {validWorld,queueWorld} from './save-check.js';
import {neighbors} from './neighbors.js';
import {store} from './keep.js';
export {validWorld,validEvent,packWorld,unpackWorld,warmWorld} from './save-check.js';

// A single event stream and coordinate system, from the first bite to
// the last. A footprint or cut never needs reprojecting on a new map.
export const earth={id:'planet',name:'Earth',index:0,unit:1,start:1,goal:totalVolume};
const sizeFormat=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
export function sizeText(n){
  // Don't show the next upgrade as reached a few bites before it unlocks.
  const factor=n<100?100:n<1000?10:1;
  return sizeFormat.format(Math.floor(n*factor+1e-8)/factor)+'×';
}
// Eye clearance changes with posture. Keep it distinct from game size.
export function distanceText(metres){
  if(metres<999.5){
    const factor=metres<9.95?10:1;
    return sizeFormat.format(Math.round(metres*factor)/factor)+' m';
  }
  const factor=metres<99950?100:1000;
  return sizeFormat.format(Math.round(metres/factor)*factor/1000)+' km';
}
export const percent=f=>f>=1?'100%':f>0&&f<.001?'<0.1%':f>0&&f<.01?(Math.floor(f*1000)/10)+'%':Math.min(99,Math.floor(f*100+1e-8))+'%';
export function calories(n,roundDown=false){
  if(n<10000)return n.toLocaleString('en-US');
  let q=n,k=0;
  while(q>=(roundDown?1000:999.5)&&k<10){q/=1000;k++}
  // A running score one calorie below a tool goal must still read below it.
  const places=q>=100?0:q>=10?1:2;
  const amount=roundDown?Math.floor(n/10**(3*k-places))/10**places:+q.toFixed(places);
  return amount+['','K','M','B','T','Qa','Qi','Sx','Sp','Oc','No'][k];
}
const fresh=()=>({events:[],size:1,ratio:0,cal:0,volume:0,view:null,picks:[],seconds:0,
  townSeconds:0,partialTownTime:false,legacyPoints:0,classicCuts:0,widthCuts:0,goalCuts:0});
// Each generation of unlock rules applies only to a saved prefix.
const resume=v=>({...fresh(),...v,classicCuts:v.classicCuts??v.events.length,
  widthCuts:v.widthCuts??v.events.length,goalCuts:v.goalCuts??v.events.length});
const version=4;
const characterKey='earth-cake.character.v1';
const knownCharacter=id=>neighbors.some(n=>n.id===id);
export function duration(seconds){
  const t=Math.max(0,Math.floor(seconds)),m=Math.floor(t/60),h=Math.floor(m/60);
  return h?h+'h '+(m%60)+'m':m?m+'m '+(t%60)+'s':t+'s';
}
export function journey(query){
  const preview=query.has('preview');
  const lab=preview||['frames','lab','tour','nosave','size'].some(key=>query.has(key));
  let here=fresh(),canSave=!lab,storage=null,awake=0;
  if(canSave)try{
    storage=biteLog(store);
    const raw=storage.read();
    const v=raw?.here;
    if([1,2,3,version].includes(raw?.version)&&v&&Array.isArray(v.events)&&v.size>=1&&
      [v.size,v.ratio,v.cal,v.volume].every(Number.isFinite)&&
      v.events.every(e=>e&&typeof e.key==='string')){
      here=resume(v);
      if(v.townSeconds===undefined&&v.events.length)here.partialTownTime=true;
      if(raw.version===1){
        const s=here.size=surfaceSize(here.size);
        if(s>400&&here.view?.length===13){
          here.view[11]=s*posture(s,!!here.view[5]);
        }
      }
      if(raw.version<3){
        // Each old purchase is worth two new ranks. Honor it without
        // moving the player, resizing the original cut or changing score.
        const old=[1.65,3.5,8,20,46,110,260,680,1600,2700,3800,5100];
        const passed=list=>list.filter(s=>s<=here.size).length;
        here.legacyPoints=Math.max(0,2*passed(old)-passed(originalMarks));
        here.picks=Array.isArray(here.picks)?here.picks.flatMap(id=>[id,id]):[];
        here.priorRun=!!here.events.length;
      }
      if(raw.version<4){
        // Retain every old point, purchase and timestamp. Old, sealed
        // storage pages may still carry the original discovery field.
        const history=new Set(here.events.map(e=>e.sweet).filter(Boolean));
        const prior=originalMarks.filter(s=>s<=here.size).length+history.size+(here.legacyPoints||0);
        here.legacyPoints=Math.max(0,prior-pointsFor(here.size,here.events.length));
      }
      for(const event of here.events)if(event.sweet){
        if(event.sweet==='cone')event.snow=true;
        delete event.sweet;
      }
    }else if(raw!=null)canSave=false;
  }catch{here=fresh();canSave=false}
  // A guest may be picking a character in a second tab while their host
  // is still playing. Never touch the world's save just to choose a look.
  if(canSave)try{
    const id=store.getItem(characterKey);
    if(knownCharacter(id))here.character=id;
  }catch{}
  const initial=lab?clamp(+query.get('size')||1,1,heightFor(earth.goal*1e6)):1;
  if(lab)here.size=initial;
  const book=new Map();
  function recount(){
    book.clear();
    for(const e of here.events)book.set(e.key,(book.get(e.key)||0)+1);
  }
  recount();
  // The camera, picker, HUD and cutting code retain these two objects.
  // Swap their contents together, and keep the exact solo event references
  // so a guest visit cannot invalidate already-sealed local pages.
  let personal=null;
  function replace(state){
    for(const key of Object.keys(here))delete here[key];
    Object.assign(here,state);
    awake=0;
    recount();route.extras.recalc();
    return here;
  }
  const score={book,get cal(){return here.cal},get bites(){return here.events.length}};
  const route={here,book,score,lab,preview,version,place:earth,
    get canSave(){return !personal&&canSave},
    get temporary(){return !!store.temporary||!!globalThis.__cakeTabSave&&!globalThis.__cakeKept},
    get stale(){return storage&&!storage.current()},
    get guest(){return !!personal},
    selectCharacter(id){
      if(!knownCharacter(id))return;
      here.character=id;
      if(route.canSave)try{store.setItem(characterKey,id)}catch{}
    },
    setGuest(enabled=true){
      if(!!personal===!!enabled)return here;
      if(enabled){
        personal={...here};
        here.events=here.events.slice();
        here.picks=here.picks.slice();
        if(here.view)here.view=here.view.slice();
        return here;
      }
      const solo=personal;
      personal=null;
      return replace(solo);
    },
    adopt(hostHere){
      if(!personal)throw Error('Join the room before loading its world.');
      if(!validWorld(hostHere))throw Error('Unable to load this shared world.');
      const shared=structuredClone(hostHere);
      // Size, history, flavors and earned points belong to the room.
      // A character, equipped utensil and point allocation belong to
      // their player. Refreshing the cabinet removes any unavailable tool.
      for(const key of ['character','fork','picks','seenTools']){
        if(Object.hasOwn(here,key))shared[key]=here[key];
        else delete shared[key];
      }
      return replace(resume(shared));
    },
    grow(event,players=event.players??1){
      if(players!==1&&players!==2&&players!==3&&players!==4)throw Error('Invalid party size');
      if(players>1)event.players=players;
      else if(event.players!=null)delete event.players;
      return growth(earth,here.size,event.vol,players);
    },
    get absolute(){return here.size},
    size(){return here.size},
    // Only measure active play. No countdown, lockout or idle growth.
    tick(dt,busy,paused,eye){
      if(paused||here.ratio>=1||dt<=0){awake=0;return}
      if(busy)awake=12;
      const active=Math.min(dt,awake);
      here.seconds+=active;
      // Follow the player's feet. Reaching across a boundary still earns
      // a fork based on where the cake itself was, independently of time.
      if(active&&onBlock(eye))here.townSeconds+=active;
      awake=Math.max(0,awake-dt);
    },
    save(onExit=false){
      if(!onExit)queueWorld(here);
      if(!route.canSave)return;
      try{storage.write(version,here,onExit)}catch{canSave=false}
    },
    clear(){
      if(personal)return false;
      // Refuse a stale tab before changing the live world or the player's
      // score. Keep the character and settings, but no per-run flags.
      if(canSave)try{
        if(!storage.clear())return false;
      }catch{return false}
      for(const key of Object.keys(here))if(key!=='character')delete here[key];
      Object.assign(here,fresh(),{size:initial});
      awake=0;book.clear();
      route.extras.reset();
      return true;
    }
  };
  route.extras=tasting(route);
  return route;
}
export const progressFor=(place,volume)=>clamp(volume/(1e6*place.goal),0,1);
