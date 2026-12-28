()=>{
const {camera:c,game:g,nav:n,world:w,cuts:k,route:r}=lane;
const o=w.orbit,A=r.extras,dt=location.search.includes('sixty')?1/60:.05;
const key=(code,down=true,shiftKey=false)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,shiftKey,bubbles:true,cancelable:true}));
const tap=(code,shift=false)=>{key(code,true,shift);key(code,false,shift)};
tap('KeyM');
let lastAttempt=null;
const seen=new WeakMap();
const moveTool=g.hand.move;
g.hand.move=(...args)=>{
  const b=args[2];
  if(b)lastAttempt=b;
  moveTool(...args);
};
const grip=g.hand.grab;
g.hand.grab=b=>{
  const ok=grip(b);
  seen.set(b,(seen.get(b)||0)+1);
  return ok;
};
const entries=[],scenes=new Set(),cameras=new Set();
let failed=0,failChain=0,clock=0,peak=0,stepMax=0,traveled=0,checks=0;
function run(t){
  while(t>.00001){
    let x=Math.min(dt,t);t-=x;clock+=x;
    let stamp=performance.now();lane.step(x);
    let ms=performance.now()-stamp;
    if(ms>peak)peak=ms;
    if(ms>stepMax)stepMax=ms;
    if(o.walked)traveled+=o.walked;
    checks++;scenes.add(lane.scene);cameras.add(lane.camera);
    if(!(Number.isFinite(c.position.length()+o.pitch+c.bodySize)))throw Error('invalid frame');
  }
}
function hold(time,...codes){
  for(const code of codes)key(code);
  run(time);
  for(const code of codes)key(code,false);
}
const directions=[['KeyW'],['KeyW','KeyD'],['KeyD'],['KeyD','KeyS'],['KeyS'],['KeyA','KeyS'],['KeyA'],['KeyW','KeyA']];
const rapid=location.search.includes('rapid');
const cycle=['wide','quick','switch','stride','wide','layers','switch','quick','wide','quick','switch','wide','quick','layers','switch','stride','layers','stride','layers','stride','press','press','press','press'];
const perks=rapid?['wide','wide','quick','wide','quick','wide','wide','wide','quick','wide','wide','quick',...Array(4).fill('quick'),...Array(8).fill('switch'),...Array(8).fill('layers'),...Array(8).fill('stride'),...Array(8).fill('press')]:[...cycle.slice(0,14),...cycle.slice(0,14),...cycle.slice(14),...cycle.slice(14)];
const headUp=location.search.includes('ahead');
const noPerks=location.search.includes('plain');
const repeat=location.search.includes('repeat');
const fullHold=repeat&&location.search.includes('fullHold');
if(repeat)perks.splice(16,32,...['press','stride','switch','layers'].flatMap(id=>Array(8).fill(id)));
const depthFirst=repeat&&location.search.includes('depthFirst');
if(depthFirst)perks.splice(0,48,...['wide','press','quick','switch','layers','stride'].flatMap(id=>Array(8).fill(id)));
const params=new URLSearchParams(location.search);
if(params.has('timings')){
  for(const [owner,keys] of [[g,['tick','flush']],[g.prep,['prepare']],[k.ground,['take']],
    [g.hand,['move','grab']],[g.pick,['edge','support']],[w.orbit,['afterBite']],[k.physics,['update']],
    [n,['step']],[w.shoes,['update']],[r,['save']]]){
    for(const name of keys){
      const fn=owner?.[name];
      if(!fn)continue;
      owner[name]=function(...args){
        const at=performance.now(),result=fn.apply(this,args),elapsed=performance.now()-at;
        if(elapsed>65){
          const label=owner===k.physics?'physics.'+name:owner===w.shoes?'shoes.'+name:name;
          console.info('FRAME',r.score.bites,label,Math.round(elapsed),g.active?.age);
        }
        return result;
      };
    }
  }
}
const shopping=!params.has('rush'),strong=params.has('strong'),camp=params.has('camp');
if(strong||rapid&&!repeat)perks.splice(0,48,...(strong?['wide','press','quick','switch','layers','stride']:['wide','quick','press','layers','switch','stride']).flatMap(id=>Array(8).fill(id)));
if(params.has('rim'))perks.splice(0,48,...['wide','press','quick','layers','switch','stride'].flatMap(id=>Array(8).fill(id)));
// Real keyboard directions only. Cross the street and explore side lanes
// for the town rewards. A 'rush' run keeps walking towards the mountains.
const streets=[[1,-43],[35,-46],[5,-48],[3,44],[-36,47],[-3,46],[-2,-46],[-37,-47],[2,-48],[1,46],[38,46],[-1,48]];
// A turn past the barn and the windmill, over the snow and back along
// the other river bank. Walk and eat the same way as on the street.
const valley=[[-122,-126],[-478,-218],[-590,-640],[-236,-974],[110,-1480],
  [574,-941],[448,-191],[624,243],[91,422],[-303,262],[-676,72]];
let waypoint=0,stuck=0,at=null,path=streets;
function explore(s,fields){
  if(fields&&path!==valley){path=valley;waypoint=0}
  const p=c.position;
  const alongStreet=params.has('avenue')&&s>6.2;
  if(at&&p.distanceTo(at)<Math.min(.15,s*.09))stuck++;else stuck=0;
  at=p.clone();
  const [x,z]=path[waypoint%path.length];
  if((Math.hypot(p.x-x,p.z-z)<Math.max(2,s*(fields?1.1:.79))||stuck>4)){
    waypoint++;stuck=0;
  }
  let [xx,zz]=path[waypoint%path.length];
  // Follow an open street to the fields, instead of cutting a diagonal
  // through the row of houses to reach the next landmark.
  if(alongStreet&&Math.abs(p.x)<60&&Math.abs(p.z)<85){
    if(fields){
      if(Math.abs(p.z)<43&&Math.abs(p.x)<10){xx=0;zz=-66}
      else if(p.z<0){xx=-85;zz=-47}
      else{xx=-85;zz=47}
    }else if(Math.abs(p.z)<41&&Math.abs(p.x)<10){
      xx=0;zz=zz<0?-46:46;
    }else if(Math.abs(p.x)>=10&&Math.sign(p.z)!==Math.sign(zz)){
      xx=0;zz=p.z<0?-46:46;
    }
  }
  const h=c.footing,d=at.clone().set(xx-p.x,0,zz-p.z);
  return (8+Math.round(Math.atan2(d.dot(h.right),-d.dot(h.back))*4/Math.PI)+(stuck>=2?stuck-1:0))%8;
}
function purchase(){
  if(noPerks)return;
  const used={};
  for(const u of perks){
    if(!A.available)break;
    used[u]=(used[u]||0)+1;
    if(A.levels[u]<used[u]&&A.levels[u]<A.ceiling)A.take(u);
  }
  // Use the whole set with the real number keys. Prefer tongs on
  // exposed cake, then try each new implement as soon as it opens.
  if(params.has('kitchen')&&r.here.ratio<1){
    const {gear}=A,hit=g.pick(.5,.5),n=r.score.bites;
    let slot=1;
    if(n>=10)slot=2;
    if(gear.unlocked(3))slot=3;
    if(gear.unlocked(4))slot=4;
    if(gear.unlocked(5)&&repeat)slot=5;
    if(gear.unlocked(6)&&(hit?.exposed||n%6===1))slot=6;
    if(gear.unlocked(7)&&(!hit?.exposed||n%4===2))slot=7;
    for(let i=8;i<=14;i++)if(gear.unlocked(i))slot=i;
    if(slot!==gear.current.slot)tap('Digit'+(slot%10),slot>10);
    return;
  }
  if(!strong||r.here.ratio>=1)return;
  const {gear}=A;
  let use=gear.current.id;
  if(gear.unlocked(5)&&repeat)use='plum';
  if(gear.unlocked(9))use='tide';
  if(gear.unlocked(11)&&r.here.ratio>.002&&g.pick(.5,.5)?.exposed)use='ember';
  if(gear.current.id!==use)A.equip(use);
}
let continuing=false;
async function attempt(){
  const t=performance.now(),s=c.bodySize,before=r.score.bites;
  stepMax=0;
  const limit=fullHold?2700000:depthFirst?1400000:1150000;
  // Follow the same scenic route even though all regions now give credit.
  const town=shopping&&!A.gear.unlocked(params.has('street')?5:6)&&s<14;
  const fields=shopping&&!town&&params.has('scenic')&&!A.gear.unlocked(7)&&s<70;
  const local=town||fields;
  const chain=repeat&&(continuing||s>=(params.has('early')?1.4:5)&&s<limit&&!failChain);
  const heading=local?explore(s,fields):null;
  if(!continuing&&(before||s>1||failed)){
    if((s<3.7||failChain>=2&&s<25)!==n.kneeling)tap('KeyC');
    if(s>.200*w.radius&&headUp&&r.here.ratio<.76&&!failChain){
      const delta=o.pitch-o.ahead(s);
      if(Math.abs(delta)>.03)hold(Math.abs(delta)*.58,delta>0?'ArrowDown':'ArrowUp');
    }else if(o.pitch>-1.54)hold(.074+Math.max(0,(1.57+o.pitch)*.60),'ArrowDown');
    let dir;
    if(local)dir=heading;
    else if(s<20&&Math.abs(c.position.z)<100&&Math.abs(c.position.x)<65)dir=c.position.x>1.7?6:7;
    else if(s<20)dir=before%83<72?0:1;
    else if(s<50)dir=2;
    else if(s<120)dir=3;
    else if(s<420)dir=0;
    else if(s<1300)dir=5;
    else dir=before%29<16?0:before%29<21?1:7;
    if(failChain)dir=(dir+[0,2,6,4,1,5,7,3][failChain%8])%8;
    if(failChain>=4&&s<1500){
      hold(.37,'ArrowRight');
      if(failChain%3===0)hold(.23,'ArrowUp');
    }
    const proportion=s/w.radius;
    const walkTime=(s<20?.48:s<200?.40:proportion<.18?.39:proportion<.29?.50:proportion<.375?.88:proportion<.437?1.03:1.26)+.036*(before%4)+.11*Math.min(failChain,5);
    if(failChain&&r.here.ratio>.72&&!g.allowed(g.pick(.5,.5)))run(2.2);
    // A visible wafer can sit between two tines. After a missed bite
    // move to fresh cake, even on the final stretch of the planet.
    if(failChain||(!camp||s>=1100000)&&r.here.ratio<.69){
      const go=rapid&&!failChain?Math.min(walkTime,s<30?.255:s<900?.31:proportion<.217?.39:.68):walkTime;
      hold(go,...directions[dir]);
    }
    run(rapid?.045:.23);
  }
  const h=g.pick(.5,.5),d=h?.point.distanceTo(c.position)/s;
  const valid=g.allowed(h);
  const walk=chain&&(!camp||s>=1100000)?directions[local?heading:s<20?7:s<45?1:s<275?4:s<700?3:before%52<40?0:7]:[];
  for(const code of walk)key(code);
  if(!continuing){
    if(chain)key('KeyE');else tap('KeyE');
  }
  const started=!!g.active;
  lastAttempt=g.active;
  run(chain?.16:.08);
  if(chain&&s>=limit)key('KeyE',false);
  if(g.active?.pending)while(g.active?.pending&&performance.now()-t<12000)await new Promise(r=>setTimeout(r,4));
  const wait=performance.now()-t,patches=g.active?.paving?.prepared?.patches?.size;
  const reach=g.active?.biteScale;
  let calls=0;
  const current=g.active;
  const effect=current?.perks.effect,exposed=!!h?.exposed;
  while(g.active===current&&current&&calls++<6/dt)run(dt);
  if(g.active===current&&current)throw Error('stalled active bite');
  for(const code of walk)key(code,false);
  continuing=chain&&!!g.active;
  if(chain&&!continuing)key('KeyE',false);
  if(!rapid)for(let i=0;i<.5/dt&&!n.settled;i++)run(dt);
  if(o.settling&&r.here.ratio>.65)for(let i=0;i<2.2/dt&&o.settling;i++)run(dt);
  if(r.score.bites===before){failed++;failChain++}
  else{
    failChain=0;
    purchase();
  }
  const e=r.here.events.at(-1);
  const info={n:r.score.bites,key:e?.key,wall:Math.round(performance.now()-t),peak:Math.round(stepMax),
    prep:Math.round(wait),patches,clock:+clock.toFixed(2),s:c.bodySize,ratio:r.here.ratio,h:o.height,floor:o.ground,pitch:o.pitch,supported:o.supported,settling:o.settling,cell:!!h?.cell,
    object:h?.bit?.tag?.kind,nearest:h?.cell?.key,d,valid,started,reach,miss:failChain,chain,
    pos:c.position.toArray(),fee:e?.cal,actual:e?.vol,grams:r.here.volume,
    effect,exposed,used:current?.perks.tool,tool:A.gear.current.id,absolute:r.absolute,local:A.gear.local,valley:A.gear.valley,span:A.gear.widest,earned:A.earned,pts:r.here.picks.length};
  if(failChain){
    const b=lastAttempt;
    info.reason=!started?'no target':!b?'lost':b.aim?'mouth':seen.has(b)?'purchase':b.touched?'shallow':'approach';
    if(b)info.contact=[b.age,b.depth,b.reaction?.dent,b.chew,b.firstContact,b.taken,b.slip,seen.get(b)];
    console.info('MISS',before,info.reason,b?.perks?.tool,JSON.stringify(info.contact));
  }
  entries.push(info);
  return info;
}
function summary(){return {failed,clock,seconds:r.here.seconds,peak,checks,traveled,entries,scenes:scenes.size,cameras:cameras.size,
  cells:k.ground.cells.size,upgrades:r.here.picks,bites:r.score.bites,size:r.here.size,ratio:r.here.ratio}}
window.roam={attempt,run,summary};
}
