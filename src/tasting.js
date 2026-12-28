import {latePower} from './late-progression.js';
import {flavor,spongeOf} from './portions.js';
import {cabinet} from './cutlery.js';
import {ranks} from './ranks.js';
export {ranks};

// Each choice is one rank. No prices to keep up with an economy that
// spans more than twelve orders of magnitude. A perk changes the actual
// stroke, speed or walking distance. There is no calorie multiplier.
export const upgrades=[
  ['wide','Jaw','Each scoop takes a wider piece and clears more of the surface.',3,'width'],
  ['quick','Wrist','Scoop and swallow faster so you can scoop again sooner.',4,'speed'],
  ['stride','Legs','Move faster when you walk, run or crouch.',9,'speed'],
  ['press','Arm','Lift thicker pieces of cake. Hold to dig even deeper.',5,'depth'],
  ['switch','Palate','Switch flavors to get one wider scoop. Switch again to repeat.',2,'width','width when you switch flavors'],
  ['layers','Grip','Aim at exposed cake inside a hole to scoop out more layers.',6,'depth','depth in a previous cut']
].map(([id,name,hint,step,unit,effect=unit],i)=>({id,name,hint,step,unit,effect,i}));
// First forkful + 47 growth milestones. Every route can fill the same
// 48 ranks, with no collectibles or particular target required.
export const originalMarks=[1.4,1.8,2.25,2.7,3.2,3.8,4.5,5.25,6.25,7.5,9,11,14,18,24,
  32,45,65,95,145,220,350,560,950,1700,3200,6000,11500,22000,50000,
  125000,325000,700000,1350000,2180000,3020000];
// Two close points when rank three opens let players pair two
// specialties before the cake server. Spread the rest out again
// through the streets and foothills. At continental
// scale, several orders of magnitude pass in a few minutes. Keep a
// handful of decisions there and time to use the last rank.
export const marks=[
  1.4,1.8,2.1,2.7,2.74,3.35,4,4.65,
  5.53,6.25,6.92,7.6,8.25,8.85,9.65,10.5,
  11.45,12.45,13.55,14.8,16.2,17.8,19.5,21.5,
  23.8,26.5,29.5,33,37.5,42.5,48,55,
  64,75,90,110,140,185,255,380,
  600,1100,2400,6600,28000,160000,900000
];
export const pointsFor=(size,bites)=>Number(bites>0)+marks.filter(m=>m<=size).length;
// Keep a new rank within reach at each stage, while letting players
// mix and refund points. Already bought ranks on older saves stay active.
export const tiers=[2.7,5.25,11,24,65,145];
const amounts=[0,3,4,5,7,8,9,10,12];
export const bonus=(u,level)=>amounts[level]*u.step;
// Extra percentage points from Arm when the player holds the button.
export const holdBonus=level=>amounts[level];
const steps=Object.fromEntries(upgrades.map(u=>[u.id,u.step/100]));

export function tasting(route){
  const v=route.here,levels={};
  let trial=null;
  const gear=cabinet(v,()=>!!trial,()=>route.absolute);
  const used=new Set();
  const milestones=marks,capacity=upgrades.length*ranks;
  let earned=0,next=null,previous=null,seq=0;
  function count(){
    if(trial){next=undefined;earned=capacity;return}
    const size=route.absolute;
    next=milestones.find(m=>m>size);
    earned=Math.min(capacity,pointsFor(size,v.events.length)+(v.legacyPoints||0));
  }
  function recalc(){
    used.clear();
    previous=null;seq=0;gear.refresh();
    // Undo restores both the rewards and the last swallowed flavour.
    for(const event of v.events){
      used.add((event.stroke??event.recipe?.stroke)?.tool??'dessert');
      if(event.n>seq){seq=event.n;previous=event.key}
    }
    count();
    // Visiting an earlier point in another player's run can put us
    // below a tier reached at home. Keep legal picks in purchase order.
    const valid=[],maxRank=route.guest?limit():ranks;
    for(const u of upgrades)levels[u.id]=0;
    if(Array.isArray(v.picks))for(const id of v.picks){
      if(valid.length>=earned)break;
      if(upgrades.some(u=>u.id===id)&&levels[id]<maxRank){
        valid.push(id);levels[id]++;
      }
    }
    v.picks=valid;
  }
  function take(id){
    if(!upgrades.some(u=>u.id===id)||levels[id]>=limit()||v.picks.length>=earned)return false;
    v.picks.push(id);levels[id]++;route.save();return true;
  }
  function refund(id){
    const i=v.picks.lastIndexOf(id);
    if(i<0)return false;
    v.picks.splice(i,1);levels[id]--;route.save();return true;
  }
  function filling(hit){
    if(hit.cell)return hit.cell.key;
    const part=hit.bit;
    if(!part)return '';
    const p=hit.point.clone().applyMatrix4((part.rig?.root.matrixWorld||part.tag.frame).clone().invert());
    return part.tag.recipeAt?.(p)||flavor(part,p).key;
  }
  function stroke(hit){
    const key=filling(hit),swap=!!previous&&previous!==key;
    const id=gear.current.id;
    const width=1+steps.wide*amounts[levels.wide]+(swap?steps.switch*amounts[levels.switch]:0);
    const repeat=!!previous&&previous===key;
    const ladleBonus=id==='tide'&&(swap||spongeOf(key)==='blueberry');
    // Each larger head has its own ordinary cut, even on a fresh
    // surface. Apply conditional bonuses to that tool's full stroke.
    const multiplier=id==='mint'?1.33:id==='honey'?1.25:id==='plum'?1.06:id==='tongs'?1.12:
      id==='scoop'?1.14*(repeat?1.15:1):id==='tide'?latePower.tide.width*(ladleBonus?1.27:1):
      id==='ember'?latePower.ember.width*(hit.exposed?1.30:1):latePower[id]?.width??1;
    const depth=steps.press*amounts[levels.press]+(hit.exposed?steps.layers*amounts[levels.layers]:0);
    const extra=.01*holdBonus(levels.press);
    const effect=id==='ember'&&hit.exposed?'Shovel · +30% width':
      id==='tongs'&&hit.exposed?'Tongs · +32% speed':
      id==='scoop'&&repeat?'Same flavor · +15% width':
      ladleBonus?'Ladle · +27% width':
      swap&&levels.switch?'Flavor change · +'+bonus(upgrades[4],levels.switch)+'% width':
      hit.exposed&&levels.layers?'Filling · +'+bonus(upgrades[5],levels.layers)+'% depth':'';
    return {
      effect,tool:id,
      width:width*multiplier,depth,
      extra:id==='plum'?(1+extra+depth)*1.7-1-depth:extra,
      tempo:(1+steps.quick*amounts[levels.quick])*(id==='cherry'?1.28:id==='tongs'&&hit.exposed?1.32:latePower[id]?.tempo??1)
    };
  }
  function award(b,event){
    gear.award(b,event);
    // Exact first-use splits for future reports. Undo and replay use
    // the same retained events, without a separate clock or save slot.
    const tool=(event.stroke??event.recipe?.stroke)?.tool??'dessert';
    if(!used.has(tool)){used.add(tool);event.reachedAt=v.seconds??0}
    event.n=++seq;previous=event.key;
    const before=earned;
    count();b.earned=earned-before;
  }
  recalc();
  function limit(){return trial?ranks:2+tiers.filter(s=>s<=route.absolute).length}
  // Only available in the separate, non-saving Scale Test. Never forge
  // eaten volume or events to demonstrate a fork at a smaller size.
  function testGear(){
    if(!route.preview||!route.lab)return false;
    if(!trial)trial={picks:v.picks.slice(),fork:v.fork};
    else{
      v.picks=trial.picks;
      if(trial.fork)v.fork=trial.fork;else delete v.fork;
      trial=null;
    }
    recalc();return true;
  }
  return {levels,filling,stroke,take,refund,recalc,award,gear,
    get ceiling(){return limit()},get nextRank(){return tiers[limit()-2]},
    equip(id){if(!gear.choose(id))return false;route.save();return true},
    get testing(){return !!trial},testGear,
    reset(){v.picks=[];delete v.fork;trial=null;recalc()},
    get previous(){return previous},get earned(){return earned},get next(){return next},
    // Converted credit can finish the upgrade track before the last size.
    get allPoints(){return earned===capacity},
    get available(){return earned-v.picks.length},get speed(){return 1+steps.stride*amounts[levels.stride]}
  };
}
