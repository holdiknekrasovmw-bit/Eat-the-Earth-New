import {scoopRadius,spongeOf} from './portions.js';
import {toolGoals,lateWidths,lateSizes,priorWidths,formerWidths} from './late-progression.js';
import {partyCost} from './growth.js';
import {fieldUnit,baseRadius as B,planetRadius as R} from './dimensions.js';
import {town} from './watershed.js';

// The first two tools are always available, even after undoing the first bite.
// Measure from the rounded end of the handle to the lip at 1×, in mm.
// The grip and brass collars are the same on the whole set.
const finish={grip:0x086575,metal:0xe6eef8,trim:0xffcf81};
export const tools=[
  {id:'dessert',name:'Dessert fork',length:187,verb:'Pierce',hint:'Pierce the surface and lift out a piece.'},
  {id:'mint',name:'Butter knife',length:206,verb:'Spread',hint:'Skim a shallow ribbon 33% wider.'},
  {id:'cherry',name:'Tablespoon',length:219,verb:'Scoop',hint:'Scoop out an oval piece 28% faster.'},
  {id:'honey',name:'Cake server',length:243,verb:'Slice',hint:'Lift a slice 25% wider.'},
  {id:'plum',name:'Carving fork',length:268,verb:'Carve',hint:'Hold to skewer a piece 70% deeper.'},
  {id:'tongs',name:'Serving tongs',length:284,verb:'Grip',hint:'Grip exposed cake 32% faster.'},
  {id:'scoop',name:'Steel spatula',length:308,verb:'Lift',hint:'Lift a slab 15% wider on the same flavor.'},
  {id:'melon',name:'Melon baller',length:285,verb:'Round',hint:'Twist out a perfectly round ball of cake.'},
  {id:'tide',name:'Ladle',length:332,verb:'Dip',hint:'Scoop 27% wider on water, blueberry or a flavor change.'},
  {id:'pizza',name:'Pizza cutter',length:308,verb:'Roll',hint:'Hold and move forward to cut a long strip.'},
  {id:'ember',name:'Steel shovel',length:369,verb:'Dig',hint:'Dig 30% wider into exposed cake.'},
  {id:'icecream',name:'Ice cream scoop',length:311,verb:'Scoop',hint:'Roll a giant scoop into the bowl.'},
  {id:'whisk',name:'Whisk',length:336,verb:'Whip',hint:'Spin the cake around you into a swirl.'},
  {id:'star',name:'Star cookie cutter',length:352,verb:'Stamp',hint:'Stamp out a five-pointed star and lift it whole.'},
  {id:'golden',name:'Golden fork',length:369,metal:0xffbf44,verb:'Tear',hint:'Tear planet-sized chunks out of Earth.'}
].map((tool,i)=>({...finish,...tool,slot:i+1,goal:toolGoals[tool.id]}));
// Number row and keypad use the same clockwise order as the wheel.
export function toolSlot({code,shiftKey,ctrlKey,altKey,metaKey}){
  if(ctrlKey||altKey||metaKey||!/^(Digit|Numpad)\d$/.test(code))return 0;
  const digit=Number(code.at(-1));
  return shiftKey&&digit&&digit+10<=tools.length?digit+10:digit||10;
}
export function toolKey(slot){
  return slot>10?'⇧'+(slot-10):String(slot%10);
}
export const toolById=Object.fromEntries(tools.map(t=>[t.id,t]));
// Previous checkpoints and test replays call the selected tool "fork".
export const forks=tools,forkById=toolById;
export function onBlock(p){
  if(!p||p.y+B<=0)return false;
  const factor=B/((p.y+B)*fieldUnit);
  return town(p.x*factor,p.z*factor)<=0;
}
// Same footprint as the detailed farms and mountains. Test in the
// street's tangent plane at the point of contact, including high peaks.
export function inValley(p){
  return !!p&&p.y+B>0&&Math.max(Math.abs(p.x),Math.abs(p.z))*B<=108*fieldUnit*(p.y+B);
}
export function widthOf(e){
  const width=2*scoopRadius*(e.stroke?.biteScale||e.recipe?.stroke?.biteScale||0);
  // Inverting the stored scale can leave a bite one ULP short of a
  // centimetre boundary. Preserve real partial bites below each goal.
  const metres=Math.round(width*100)/100;
  return Math.abs(width-metres)<=Number.EPSILON*width?metres:width;
}
// Store only first crossings. A milestone has exactly the lifetime of
// the bite that earned it, including across undo and a new branch.
export const widths=[1,10,200,1000,50000,1000000];
export function records(events){
  const times=new Map();
  let next=0;
  for(const event of events){
    const w=widthOf(event);
    if(event.snow&&!times.has('snow'))times.set('snow',event.reachedAt??null);
    while(next<widths.length&&w>=widths[next])times.set(widths[next++],event.reachedAt??null);
  }
  return times;
}
export const qualifies=(f,total)=>total>=f.goal;

// Older worlds recorded only discoveries and width milestones. Recover
// the actual tool from each stroke, even if the order has since changed.
// Interpolate only between known active times and label that estimate.
export function toolHistory({events,seconds}){
  const rows=new Map();
  let start=0,time=0;
  const pending=[];
  function close(end,at){
    if(!Number.isFinite(at)||at<time||end<=start)return;
    for(const row of pending){
      row.estimated=row.first!==end;
      row.seconds=time+(at-time)*(row.first-start)/(end-start);
    }
    pending.length=0;start=end;time=at;
  }
  for(let i=0;i<events.length;i++){
    const e=events[i],id=(e.stroke??e.recipe?.stroke)?.tool??'dessert';
    if(Object.hasOwn(toolById,id)){
      if(!rows.has(id)){
        const row={name:toolById[id].name,first:i+1,count:0};
        rows.set(id,row);pending.push(row);
      }
      rows.get(id).count++;
    }
    if(e.reachedAt!=null)close(i+1,e.reachedAt);
  }
  if(seconds>0)close(events.length,seconds);
  return [...rows.values()];
}
// Retain the entire sequence through the highest previously earned slot.
// A wide cut made after migration must never bypass a calorie goal.
function legacyThrough(local,valley,widest,size,prior,former){
  const localGoals={cherry:80e3,honey:400e3,plum:6e6,tongs:18e6};
  return tools.findLast(({id})=>local>=localGoals[id]||(id==='scoop'&&valley>=60e6)||
    widest>=lateWidths[id]||size>=lateSizes[id]||prior>=priorWidths[id]||former>=formerWidths[id])?.slot??0;
}
// Keep the save bits attached to the original tool IDs when moving
// shortcuts. A player who inspected the ladle hasn't seen the baller.
const reviewOrder=['dessert','mint','cherry','honey','plum','tongs','scoop',
  'tide','ember','melon','pizza','icecream','whisk','golden','star'];
const flags=Object.fromEntries(reviewOrder.map((id,i)=>[id,1<<i]));
const flag=f=>flags[f.id];

export function cabinet(visit,testing=()=>false,body=()=>visit.size??1){
  let local=0,valley=0,widest=0,snow=false,total=0,retained=0;
  const earned=f=>f.slot<=retained||qualifies(f,total);
  const owned=f=>!!f&&(testing()||earned(f));
  function add(e){
    if(e.snow)snow=true;
    if(!(e.vol>0))return;
    // Credit the size of the party that actually ate this piece. A
    // later join, departure or reload cannot move an earlier milestone.
    const credit=e.vol/partyCost(e.players);
    if(e.cell?onBlock(e.cell):e.recipe&&!e.outside)local+=credit;
    if(e.cell?inValley(e.cell):e.recipe&&!e.beyondValley)valley+=credit;
    widest=Math.max(widest,widthOf(e));
  }
  function selected(){
    const choice=Object.hasOwn(forkById,visit.fork)&&forkById[visit.fork];
    if(owned(choice))return choice;
    // Filling a gap in a legacy collection isn't an equip action.
    return qualifies(forkById.honey,total)?forkById.honey:
      qualifies(forkById.cherry,total)?forkById.cherry:forkById.dessert;
  }
  // Only the owner can acknowledge tools, even in a shared world.
  const available=()=>tools.reduce((bits,f)=>earned(f)?bits|flag(f):bits,0);
  const unseen=f=>f.slot>2&&!testing()&&earned(f)&&!(visit.seenTools&flag(f));
  function reviewed(){
    if(testing()||!tools.some(unseen))return false;
    visit.seenTools=available();
    return true;
  }
  function refresh(){
    local=valley=widest=retained=0;snow=false;
    total=visit.cal??0;
    // Undo can shorten the migrated history. Later servings never extend it.
    for(const key of ['classicCuts','widthCuts','goalCuts']){
      if(visit[key]>visit.events.length)visit[key]=visit.events.length;
    }
    if(!visit.goalCuts)delete visit.goalSlot;
    let i=0,prior=0,former=0;
    for(const e of visit.events){
      add(e);
      if(++i===visit.classicCuts)prior=widest;
      if(i===visit.widthCuts)former=widest;
      if(i===visit.goalCuts){
        // Freeze the old entitlement when migrating. Undoing into the old
        // history recomputes it at the restored size, never at a later one.
        if(i===visit.events.length)visit.goalSlot=legacyThrough(local,valley,widest,body(),prior,former);
        // Before the cutter, a retained slot 14 was the Golden fork.
        if(visit.goalSlot===14)visit.goalSlot=toolById.golden.slot;
        retained=visit.goalSlot??0;
      }
    }
    if(visit.fork&&!owned(forkById[visit.fork]))delete visit.fork;
    if(!testing()){
      const mask=available();
      if(!Number.isInteger(visit.seenTools)){
        // Older saves may have missed the last alert. Point to just
        // the newest upgrade past the utensil currently in hand.
        const latest=tools.findLast(f=>earned(f));
        visit.seenTools=latest.slot>selected().slot&&latest.slot>2?mask&~flag(latest):mask;
      }else visit.seenTools&=mask;
    }
  }
  function award(b,event){
    const locked=testing()?[]:forks.filter(f=>!earned(f)),span=widest;
    if(event.recipe&&b.point&&!onBlock(b.point))event.outside=true;
    if(event.recipe&&b.point&&!inValley(b.point))event.beyondValley=true;
    // Snow is a location on the time sheet, with no reward or object.
    if(!snow&&spongeOf(event.key)==='vanilla'&&b.point&&b.point.y> -R*.5){
      // valleyPoint() in earth-space.js, without a vector.
      const p=b.point,k=B/(fieldUnit*Math.max(.00001,p.y+B));
      const x=p.x*k,y=(Math.hypot(p.x,p.y+B,p.z)-R)/fieldUnit,z=p.z*k;
      if(y>8&&Math.max(Math.abs(x),Math.abs(z))<108)event.snow=true;
    }
    add(event);
    // credit() has already updated the HUD total. Compare against the
    // previous total above so a large piece announces each crossing once.
    total=visit.cal??0;
    b.foundForks=locked.filter(earned);
    if(event.snow||b.foundForks.length||widths.some(n=>span<n&&widest>=n))event.reachedAt=visit.seconds??0;
  }
  function choose(id){
    if(!forks.some(f=>f.id===id&&owned(f)))return false;
    if(!testing())visit.seenTools|=flag(forkById[id]);
    visit.fork=id;
    return true;
  }
  return {choose,owned,unseen,reviewed,get latest(){return tools.findLast(unseen)},unlocked:slot=>owned(tools[slot-1]),award,refresh,get current(){return selected()},
    get total(){return total},get local(){return local},get valley(){return valley},get widest(){return widest},
    get next(){return tools.find(f=>!owned(f))}};
}
