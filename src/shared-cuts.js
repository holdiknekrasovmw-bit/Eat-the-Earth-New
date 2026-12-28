import {biteSize,validEvent} from './journey.js';
import {scoopRadius} from './portions.js';
import {R} from './earth-space.js';

// A reservation protects a fork-sized patch, not an entire car or map.
// Two friends can cut the same cake at once. Only overlapping strokes
// contend, and the losing fork has time to stop before breaking the skin.
const finiteTriple=a=>Array.isArray(a)&&a.length===3&&a.every(n=>Number.isFinite(n)&&Math.abs(n)<R*4);
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const ticket=n=>Number.isSafeInteger(n)&&n>0;
const overlap=(a,b)=>distance(a.point,b.point)<(a.radius+b.radius)*1.09;
const expired=18000;
const missed='Someone’s taking that piece';
const unavailable='That piece has already gone';
const trouble='The shared Earth stopped responding.';

export function sharedCuts(level,link,players,fail,lifts){
  const {game,route,camera,cuts}=level;
  const {id,host}=link,guest=id!==host;
  const reservations=new Map(),recent=[],waiting=[];
  let number=0,deadline=0,handling=false,closed=false;
  const send=(m,to)=>link.send(m,to);
  const count=()=>route.score.bites;
  function deny(sender,serial,message=missed){
    recall(sender,serial);
    send({type:'deny',serial,message},sender);
  }
  function recall(sender,serial){
    lifts?.remove(sender,serial);
    if(!guest&&players()>(sender===id?1:2))send({type:'withdraw',sender,serial});
  }
  function claim(sender,p){
    const {point,eye,radius,serial,base}=p;
    if(!ticket(serial)||!finiteTriple(point)||!finiteTriple(eye)||!(radius>0)||
        !Number.isSafeInteger(base)||base<0||base>count()||base<count()-recent.length||
        route.here.ratio>=1||reservations.has(sender))return false;
    const span=biteSize(route.here.size);
    if(!Number.isFinite(radius)||radius>span*.41||distance(point,eye)>route.here.size*2.2)return false;
    for(const r of reservations.values())if(overlap(r,p))return false;
    for(const r of recent)if(r.index>base&&overlap(r,p))return false;
    reservations.set(sender,{point,eye,radius,serial,until:performance.now()+expired});
    return true;
  }
  function reserve(b){
    const serial=b.serial=++number;
    const mark={type:'claim',serial,base:count(),point:b.point.toArray(),eye:camera.position.toArray(),
      radius:Math.max(.004,(b.cell?scoopRadius*b.biteScale:b.radius*b.body))};
    if(!guest)return claim(id,mark);
    b.reserved=false;
    deadline=performance.now()+expired;
    return send(mark);
  }
  function abandon(b){
    if(!b.serial||b.submitted)return;
    if(guest){deadline=0;send({type:'release',serial:b.serial})}
    else{
      if(reservations.get(id)?.lift)recall(id,b.serial);
      reservations.delete(id);
    }
  }
  function validLift(e){
    const s=e?.recipe?.stroke;
    return !!s&&validEvent(e)&&e.vol===0&&s.body>=.9&&s.body<=route.here.size*1.02&&
      !!cuts.tags[e.recipe.tag]?.parts[e.recipe.slot];
  }
  function relayLift(sender,serial,event){
    const mark=reservations.get(sender);
    if(!mark||mark.serial!==serial||mark.lift||mark.queued||!validLift(event))return;
    mark.lift=true;
    if(sender!==id)lifts?.begin(sender,serial,event);
    if(players()>(sender===id?1:2))send({type:'lift',sender,serial,event});
  }
  // A nearby observer sees the same missing patch and piece of glaze
  // immediately. The separate swallow receipt is the only scoring path.
  function lift(b){
    if(!lifts||players()<2||!b.recipe||!b.serial)return;
    const event={seed:b.seed,key:b.bit.key,cal:1,vol:0,recipe:b.recipe};
    if(guest)send({type:'lift',serial:b.serial,event});
    else relayLift(id,b.serial,event);
  }
  function submit(b,event){
    deadline=performance.now()+expired;
    if(!send({type:'submit',serial:b.serial,event}))fail(trouble);
  }
  function announce(sender,mark,event,last){
    reservations.delete(sender);
    const index=count();
    const {point,eye,serial}=mark;
    recent.push({...mark,index});
    if(recent.length>24)recent.shift();
    const {seconds,townSeconds}=route.here;
    if(link.ids.length>1)send({type:'bite',index,sender,serial,point,eye,event,last:!!last,seconds,townSeconds});
  }
  function publish(b,event){
    const mark=reservations.get(id);
    if(mark)announce(id,mark,event,b.last);
  }
  // A guest sends a cutter, never a score delta. The host reconstructs
  // the bite in its own live mesh, measures the remaining solid and
  // publishes a single complete, replayable entry to everyone.
  function proposed(sender,p){
    const mark=reservations.get(sender),e=p.event;
    if(!mark||mark.serial!==p.serial||mark.queued)return;
    const reject=()=>{
      reservations.delete(sender);
      deny(sender,p.serial,unavailable);
    };
    if(!validEvent(e)||!e.vol||!Number.isFinite(e.vol))return reject();
    const s=e.recipe?.stroke||e.stroke;
    if(!(s.body>=.9)||s.body>route.here.size*1.02||s.biteScale>biteSize(s.body)*5)return reject();
    if(e.recipe){
      const {tag,slot}=e.recipe;
      if(!cuts.tags[tag]?.parts[slot])return reject();
    }else if(distance(mark.point,[e.cell.x,e.cell.y,e.cell.z])>mark.radius*1.5)return reject();
    const event={key:e.key,cal:1,vol:0,seed:e.seed};
    if(e.recipe)event.recipe=e.recipe;
    else Object.assign(event,{cell:e.cell,stroke:e.stroke,up:e.up});
    mark.queued=true;
    waiting.push({sender,event,mark,participants:players()});
    drain();
  }
  function applyProposal({sender,event,mark,participants}){
    if(reservations.get(sender)!==mark)return;
    const preview=lifts?.remove(sender,mark.serial,event);
    const b=game.acceptCut(event,{players:participants,eye:mark.eye,point:mark.point,preview});
    if(b)announce(sender,mark,event,b.last);
    else{
      reservations.delete(sender);
      deny(sender,mark.serial,unavailable);
    }
  }
  function applyReceipt(m){
    if(m.index<=count())return;
    if(m.index!==count()+1||!validEvent(m.event)||!finiteTriple(m.point)||!finiteTriple(m.eye))return fail(trouble);
    const mine=m.sender===id;
    const echo=mine&&game.active?.serial===m.serial?game.active:null;
    if(mine)deadline=0;
    if(Number.isFinite(m.seconds))route.here.seconds=m.seconds;
    if(Number.isFinite(m.townSeconds))route.here.townSeconds=m.townSeconds;
    const preview=!mine&&lifts?.remove(m.sender,m.serial,m.event);
    const applied=game.acceptCut(m.event,{echo,point:m.point,eye:m.eye,last:m.last,players:m.event.players||1,preview});
    if(!applied)fail(trouble);
  }
  // An unpaid cut owns an undo snapshot of the previous geometry. Do
  // not interleave changes inside it. If two forks broke free together,
  // put back the prediction and replay in host order in ONE render frame.
  // This also preserves the LIFO terrain masks and the cutter index.
  function drain(){
    if(closed||handling||!waiting.length)return;
    const a=game.active;
    if(a&&!a.paid){
      if(!guest||!a.submitted)return;
      const at=waiting.findIndex(m=>m.sender===id&&m.serial===a.serial);
      if(at<0)return;
      if(at>0&&a.undo){a.undo();a.undo=null}
    }
    handling=true;
    try{
      while(waiting.length&&!closed){
        const next=waiting.shift();
        if(guest)applyReceipt(next);
        else applyProposal(next);
      }
    }finally{handling=false}
  }
  function receive(sender,p){
    if(!p||closed)return;
    if(guest){
      if(sender!==host)return;
      const a=game.active;
      if(p.type==='bite'){waiting.push(p);drain()}
      else if(p.type==='lift'&&p.sender!==id&&ticket(p.serial)&&link.ids.includes(p.sender)&&validLift(p.event)){
        lifts?.begin(p.sender,p.serial,p.event);
      }else if(p.type==='withdraw'&&ticket(p.serial))lifts?.remove(p.sender,p.serial);
      else if(a&&p.serial===a.serial){
        if(p.type==='grant'){a.reserved=true;deadline=0}
        if(p.type==='deny'){
          deadline=0;
          game.stop();game.ui.miss(p.message===missed?missed:unavailable);
          drain();
        }
      }
    }else if(sender!==id){
      if(p.type==='claim'){
        if(claim(sender,p))send({type:'grant',serial:p.serial},sender);
        else deny(sender,p.serial);
      }else if(p.type==='release'){
        const r=reservations.get(sender);
        if(r?.serial===p.serial&&!r.queued){
          if(r.lift)recall(sender,r.serial);
          reservations.delete(sender);
        }
      }else if(p.type==='lift')relayLift(sender,p.serial,p.event);
      else if(p.type==='submit')proposed(sender,p);
    }
  }
  function step(){
    const now=performance.now();
    if(guest&&deadline&&deadline<now)return fail(trouble);
    for(const [sender,r] of reservations)if(sender!==id&&!r.queued&&r.until<now){
      reservations.delete(sender);deny(sender,r.serial,unavailable);
    }
    drain();
  }
  function remove(sender){
    lifts?.remove(sender);
    const r=reservations.get(sender);
    if(!r?.queued)reservations.delete(sender);
  }
  function close(){closed=true;reservations.clear();waiting.length=0;lifts?.close()}
  return {reserve,submit,abandon,publish,lift,receive,step,remove,close,guest,
    get activity(){return !guest&&reservations.size>0},
    get count(){return players()},get canUndo(){return !guest&&link.ids.length===1&&!waiting.length},
    get blocked(){return closed||waiting.length>0}};
}
