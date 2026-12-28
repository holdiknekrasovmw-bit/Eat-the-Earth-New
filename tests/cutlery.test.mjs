import test from 'node:test';
import assert from 'node:assert/strict';
import {cabinet,toolSlot,toolKey,forks,forkById,onBlock,inValley,widthOf,records} from '../src/cutlery.js';
import {target,toolLength} from '../src/cutlery-ui.js';
import {tasting,marks,tiers,upgrades,bonus} from '../src/tasting.js';
import {scoopRadius} from '../src/portions.js';
import {utensil,metalSurface,bend} from '../src/flatware.js';
import {Triangle,Matrix4,Box3} from 'three/webgpu';
import {actions} from '../src/fork.js';
import {bearingSurface} from '../src/cradle.js';
import {B} from '../src/earth-space.js';
import {bodyVolume,growth,heightFor} from '../src/growth.js';
import {encodePage,decodePage} from '../src/bite-log.js';
import {spoon} from '../src/tear.js';
import {measure} from '../src/serving.js';
import {V} from '../src/lib.js';
import {journey,calories} from '../src/journey.js';

const close=(v,t,e=1e-8)=>assert(Math.abs(v-t)<e, v+' ≠ '+t);
const event=(vol,width=.1,x=0)=>({key:'matcha',cell:{x,y:0,z:0},vol,stroke:{biteScale:width/(2*scoopRadius)}});
// The two sets of castings keep their physical lengths as the
// presentation order changes.
const sets=[['dessert','mint','cherry','honey','plum','tongs','scoop','tide','ember'],
  ['melon','pizza','icecream','whisk','star','golden']];
function setup(){
  const run={here:{picks:[],events:[],cal:0},absolute:1,saves:0,save(){this.saves++}};
  const b=tasting(run);
  const add=(e,point)=>{
    e.cal=e.vol>0?Math.max(1,Math.round(e.vol/3)):0;
    run.here.cal+=e.cal;
    run.here.events.push(e);
    const bite={point};b.award(bite,e);return bite.foundForks.map(f=>f.id);
  };
  const undo=()=>{run.here.cal-=run.here.events.pop().cal;b.recalc()};
  return {run,b,add,undo,g:b.gear};
}

test('tool lengths follow body size, retaining units from fork to planet',()=>{
  assert.deepEqual(forks.map(f=>toolLength(f,1)),['18.7 cm','20.6 cm','21.9 cm','24.3 cm','26.8 cm','28.4 cm','30.8 cm','28.5 cm','33.2 cm','30.8 cm','36.9 cm','31.1 cm','33.6 cm','35.2 cm','36.9 cm']);
  assert.equal(toolLength(forkById.tide,10),'3.32 m');
  assert.equal(toolLength(forkById.dessert,1000),'187 m');
  assert.equal(toolLength(forkById.dessert,1000000),'187 km');
  assert.equal(toolLength(forkById.ember,3375000),'1,245 km');
  for(const size of [1,2.68,20,88,2499,2800,4500,5350,49900,1e6,3375000]){
    const values=forks.map(f=>{
      const [n,u]=toolLength(f,size).split(' ');
      const mm=Number(n.replace(',',''))*{cm:10,m:1000,km:1e6}[u];
      close(mm/(f.length*size),1,.0051);
      return mm;
    });
    for(const ids of sets){
      const set=ids.map(id=>values[forkById[id].slot-1]);
      assert.deepEqual([...set].sort((a,b)=>a-b),set);
      assert.equal(new Set(set).size,set.length);
    }
  }
});

test('one serving advances every goal and the display never rounds up to a locked tool',()=>{
  const {g,add}=setup();
  add(event(211.98));
  assert.equal(target(forkById.cherry,g).progress,'71 / 25K');
  assert.equal(target(forkById.honey,g).progress,'71 / 125K');
  assert.equal(target(forkById.plum,g).progress,'71 / 2M');
  add(event((24999-g.total)*3));
  assert.equal(target(g.next,g).progress,'24.9K / 25K');
  assert(!g.owned(forkById.cherry));
  for(const {goal} of forks.slice(2)){
    assert.notEqual(calories(goal-1,true),calories(goal));
    assert.equal(calories(goal,true),calories(goal));
  }
});

test('objects and ground anywhere pay once, preserving a manual choice, save and undo',()=>{
  const {b,g,run,add,undo}=setup();
  assert(onBlock({x:-59.99,y:0,z:90}));
  assert(!onBlock({x:-60.01,y:0,z:0}));
  assert(!onBlock({x:0,y:-2*B,z:0}));
  assert.equal(g.current.id,'dessert');
  assert(!b.equip('plum')&&!b.equip('unknown'));
  assert.deepEqual(add(event(74997,125,4000)),[]);
  assert.deepEqual(add(event(0,1e6)),[]);
  assert.equal(g.local,0);close(g.widest,125);
  assert.deepEqual(add({vol:1,recipe:{stroke:{biteScale:1}}},{x:0,y:2,z:23}),['cherry']);
  assert.equal(g.current.id,'cherry');
  assert.deepEqual(add(event(300000)),['honey']);
  assert.equal(g.current.id,'honey');
  assert(b.equip('cherry'));assert.equal(run.saves,1);
  assert.deepEqual(add(event(5625000)),['plum']);
  assert.equal(g.current.id,'cherry');
  assert.equal(g.next.id,'tongs');
  assert(b.equip('plum'));b.recalc();
  assert.equal(g.current.id,'plum');assert.equal(g.total,2e6);
  const copy=cabinet({...run.here,events:decodePage(encodePage(run.here.events))});
  copy.refresh();
  assert.equal(copy.local,g.local);assert.equal(copy.current.id,'plum');
  undo();
  assert(!g.owned(forkById.plum));assert.equal(g.current.id,'honey');
  assert.equal(run.here.fork,undefined);
  assert.equal(g.next.id,'plum');
  run.here.events.length=0;run.here.cal=0;b.reset();assert.equal(g.widest,0);assert.equal(g.local,0);
});

test('the equipped tool affects each actual stroke and undo reverses distant unlocks',()=>{
  const {b,g,run,add,undo}=setup(),hit={cell:{key:'matcha'}};
  const advance=width=>event((g.next.goal-g.total)*3,width,5000);
  add(event(8e6));
  close(b.stroke(hit).width,1.25);assert(b.equip('cherry'));
  close(b.stroke(hit).tempo,1.28);assert(b.equip('plum'));
  const p=b.stroke(hit);
  close(p.extra,.7);close(p.depth,0);
  assert.equal(g.next.id,'tongs');
  assert.deepEqual(add(advance(.801)),['tongs']);
  assert(b.equip('tongs'));
  close(b.stroke(hit).tempo,1);close(b.stroke({...hit,exposed:true}).tempo,1.32);
  assert.equal(g.next.id,'scoop');
  assert.deepEqual(add(advance(1.01)),['scoop']);
  assert(b.equip('scoop'));close(b.stroke(hit).width,1.14*1.15);
  close(b.stroke({cell:{key:'cocoa'}}).width,1.14);
  assert.equal(g.next.id,'melon');
  const ridge=advance(1.31);close(widthOf(ridge),1.31);
  assert.deepEqual(add(ridge),['melon']);assert(b.equip('melon'));
  close(b.stroke(hit).width,1.11);
  run.absolute=9.6;
  assert.deepEqual(add(advance(1.40)),['tide']);assert(b.equip('tide'));
  close(b.stroke(hit).width,1.32);
  close(b.stroke({cell:{key:'blueberry'}}).width,1.32*1.27);
  close(b.stroke({cell:{key:'vanilla'}}).width,1.32*1.27);
  run.absolute=13.25;
  assert.deepEqual(add(advance(2.81)),['pizza']);assert(b.equip('pizza'));
  close(b.stroke(hit).width,1.39);
  run.absolute=22.5;
  assert.deepEqual(add(advance(4.52)),['ember']);
  assert(b.equip('ember'));assert.equal(g.next.id,'icecream');
  close(b.stroke(hit).width,1.4);close(b.stroke({...hit,exposed:true}).width,1.4*1.30);
  run.absolute=13.25;undo();assert(!b.equip('ember'));
  assert.equal(g.next.id,'ember');close(g.widest,2.81);
  assert.equal(g.local,8e6);
});

test('one upgrade is tangible, refunding is free and old high ranks survive',()=>{
  const {run,b,add}=setup();
  run.absolute=2.69;add(event(25));
  assert.equal(b.available,4);assert.equal(b.ceiling,2);
  const hit={cell:{key:'matcha'}};
  assert(b.take('wide'));close(b.stroke(hit).width,1.09);
  assert(b.take('wide'));assert(!b.take('wide'));assert(b.refund('wide'));
  assert(b.take('quick'));close(b.stroke(hit).tempo,1.12);
  assert(b.take('stride'));close(b.speed,1.27);
  for(const [i,s] of tiers.entries()){
    assert.equal(b.nextRank,s);run.absolute=s;b.recalc();assert.equal(b.ceiling,i+3);
  }
  for(const u of upgrades)for(let i=1;i<=8;i++)assert(bonus(u,i)>bonus(u,i-1));
  run.absolute=5;run.here.picks=Array(6).fill('press');b.recalc();
  assert.equal(b.levels.press,6);assert.equal(b.ceiling,3);
  close(b.stroke(hit).depth,.45);
});

test('two starter tools, stable numbers, shared body ranks and reversible unlocks',()=>{
  const {run,b,g,add,undo}=setup();
  assert.deepEqual(forks.filter(g.owned).map(f=>f.id),['dessert','mint']);
  assert.deepEqual(forks.map(f=>f.slot),[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]);
  assert(b.equip('mint'));close(b.stroke({cell:{key:'berry'}}).width,1.33);
  run.absolute=1000;
  const earned=add(event(450e12,60000));
  assert.equal(earned.length,13);
  assert.equal(g.current.id,'mint');
  b.recalc();
  for(const u of upgrades)assert(b.take(u.id));
  const ranks={...b.levels};
  for(const f of forks){
    assert(b.equip(f.id));assert.equal(b.stroke({cell:{key:'velvet'}}).tool,f.id);
    assert.deepEqual(b.levels,ranks);
  }
  assert(b.equip('mint'));run.absolute=1;undo();
  assert.equal(g.current.id,'mint');assert.equal(forks.filter(g.owned).length,2);
  assert.equal(run.here.picks.length,0);
});

test('the ice cream scoop can earn all three final tools without switching',()=>{
  const {run,g,b,add}=setup();
  run.absolute=40;
  add(event(23e9*3,500));
  assert(b.equip('icecream'));
  for(const [id,goal] of [['whisk',400e9],['star',4e12],['golden',150e12]]){
    assert.equal(g.next.id,id);
    assert.equal(target(g.next,g).hint,'Reach '+calories(goal)+' calories');
    assert.deepEqual(add(event((goal-g.total-1)*3,500)),[]);
    assert(!b.equip(id));
    assert.deepEqual(add(event(1,2)),[id]);
    assert.equal(g.current.id,'icecream');
  }
  assert(!g.next);
});

test('each closed rail reaches the fitted metal, with the same handle and no stale moving part',()=>{
  const fork=utensil(),primary=fork.children[0],mesh=primary.geometry;
  const initial=mesh.attributes.position.array.slice(),handle=fork.children[1].geometry;
  const fittings=new Set(),rails=new Set(),tri=new Triangle(),out=V();
  function distances(){
    const samples=fork.rails.flat();
    const d=samples.map(()=>Infinity),inverse=new Matrix4(),q=V();
    for(const child of fork.children){
      if(!child.visible||child===fork.children[1]||!child.isMesh)continue;
      const g=child.geometry,{position:p}=g.attributes,ix=g.index.array;
      inverse.copy(child.matrix).invert();
      for(let i=0;i<samples.length;i++){
        q.copy(samples[i]).applyMatrix4(inverse);
        if(g.boundingBox&&g.boundingBox.distanceToPoint(q)>6)continue;
        for(let j=0;j<ix.length;j+=3){
          tri.a.fromBufferAttribute(p,ix[j]);tri.b.fromBufferAttribute(p,ix[j+1]);tri.c.fromBufferAttribute(p,ix[j+2]);
          if(tri.a.y>q.y+6&&tri.b.y>q.y+6&&tri.c.y>q.y+6||tri.a.y<q.y-6&&tri.b.y<q.y-6&&tri.c.y<q.y-6)continue;
          tri.closestPointToPoint(q,out);
          d[i]=Math.min(d[i],out.distanceTo(q));
        }
      }
    }
    return d;
  }
  for(const f of forks){
    assert(fork.fit(f));assert(!fork.fit(f));
    fork.animate(1,0,0);fork.updateMatrixWorld(true);
    assert.equal(fork.rails.length,4);assert(fork.rails.every(path=>path.length===13));
    const worst=Math.max(...distances());
    assert(worst<5.65,f.id+' has a rail outside the metal by '+worst);
    assert.equal(fork.children[1].geometry,handle);
    fittings.add(primary.geometry);rails.add(JSON.stringify(fork.rails));
    for(const m of fork.children.filter(m=>m.visible)){
      assert(m.matrix.elements.every(Number.isFinite));
      assert(m.geometry.attributes.normal.array.every(Number.isFinite));
    }
  }
  assert.equal(fittings.size,forks.length);assert.equal(rails.size,forks.length);
  fork.fit(forks[0]);assert.equal(primary.geometry,mesh);
  const sample=metalSurface(mesh);
  for(const y of [-60,-36,-21.6,-6,-1.6])for(const x of [-28.5,-9.5,9.5,28.5])assert(sample(x,y).height>bend(x,y));
  assert.equal(fork.children.filter(c=>c.visible).length,4);
  assert.deepEqual(mesh.attributes.position.array,initial);
});

test('each set of castings gets longer and uses its declared finish on the same grip',()=>{
  const tool=utensil();
  const lengths={};
  for(const f of forks){
    tool.fit(f);tool.animate(1,0);tool.updateMatrixWorld(true);
    const bounds=new Box3();
    for(const m of tool.children)if(m.visible){
      const vertices=m.geometry.attributes.position.clone().applyMatrix4(m.matrix);
      bounds.union(new Box3().setFromBufferAttribute(vertices));
    }
    const mm=(bounds.max.y-bounds.min.y)*.570;
    lengths[f.id]=mm;
    close(mm,f.length,.55);
    close(tool.extension,(f.length-forks[0].length)*.001);
    assert.equal(tool.children[0].material.color.getHex(),f.id==='golden'?0xffbf44:0xe6eef8);
    assert.equal(tool.children[1].material.color.getHex(),0x086575);
    assert.equal(tool.children[2].material.color.getHex(),0xffcf81);
  }
  for(const [set,ids] of sets.entries()){
    let last=0;
    for(const id of ids){
      assert(lengths[id]>last+(set?0:10),id);
      last=lengths[id];
    }
  }
});

test('the carrying surface follows the rim of each casting while slots stay open',()=>{
  const tool=utensil(),contacts=new Map();
  tool.scale.set(.000394,.00057,.000443);
  for(const f of forks){
    tool.fit(f);
    tool.position.set(0,-21.6,bend(-9.5,-21.6)).multiply(tool.scale).negate();
    tool.position.y-=tool.extension;
    const sample=metalSurface(tool.children[0].geometry);
    const top=bearingSurface(tool,sample);
    if(['dessert','plum','tongs','pizza','whisk','star','golden'].includes(f.id)){
      assert.equal(top,null);continue;
    }
    contacts.set(f.id,top);
    assert.equal(bearingSurface(tool,sample),top);
    assert.equal(top(.12,0,true),-1);
    let seated=0;
    for(let j=-115;j<=8;j+=3)for(let i=-66;i<=66;i+=3){
      const x=i/1000,y=j/1000,z=top(x,y,true);
      if(z===-1)continue;
      const hit=sample((x-tool.position.x)/tool.scale.x,(y-tool.position.y)/tool.scale.y);
      assert(hit,f.id+' contact above empty space');
      const actual=hit.height*tool.scale.z+tool.position.z;
      assert(z>=actual-.000001,'support below metal');
      seated++;
    }
    assert(seated>80,f.name);
  }
  assert.equal(contacts.size,8);
  const turner=contacts.get('scoop'),bowl=contacts.get('tide');
  assert.equal(turner(0,-.035,true),-1);
  assert(turner(.011,-.035,true)>-1);
  assert(bowl(0,-.035,true)+.018<bowl(.049,-.035,true));
  assert(contacts.get('ember')(.06,-.047,true)>contacts.get('ember')(0,-.047,true)+.008);
});

for(const legacy of [false,true])test((legacy?'Old saves':'New tools')+' | distinct cuts replay at every scale without double counting',()=>{
  const signatures=new Set(),volumes={};
  for(const {id} of forks){
    const stroke={held:true,press:.79,cant:-.15,pull:.03,plunge:id==='plum'?1.7:1};
    if(id!=='dessert')stroke.tool=id;
    if(!legacy&&actions[id].form)stroke.form=actions[id].form;
    const normal=V(0,0,1),p=V(),v=V(),fn=(s,r)=>spoon(p,normal,V(0,1,0),r,8299,false,1,{...s,biteScale:r/.05,unit:r/.05},'cocoa');
    const cut=fn(stroke,.05),wide=fn(stroke,25000);
    const saved=decodePage(encodePage([{stroke}]))[0].stroke;
    assert.equal(saved.form,stroke.form);
    assert.equal(saved.tool,stroke.tool);
    const copy=fn(saved,.05),radial=[];
    for(let i=0;i<192;i++){
      const d=V(Math.cos(i*.76),Math.sin(i*1.244),Math.sin(i*.986)).normalize();
      for(const tool of [cut,wide]){
        tool.shell(d.x,d.y,d.z,v);assert(tool.box.containsPoint(v));
        close(tool.distance(v.x,v.y,v.z),0,Math.max(1e-10,1e-10*tool.r));
      }
      radial.push(cut.project(d.x,d.y,d.z,v));
      close(radial.at(-1),copy.project(d.x,d.y,d.z,v));
    }
    assert.equal(measure(cut,(x,y,z)=>cut.distance(x,y,z)),0);
    volumes[id]=measure(cut,(x,y,z)=>-z);assert(volumes[id]>20);
    signatures.add(JSON.stringify(radial));
  }
  assert.equal(signatures.size,forks.length);
  assert(volumes.mint<volumes.cherry);assert(volumes.plum>volumes.cherry);
  const old={press:.8,plunge:1.45,pitchScale:1.15};
  const replay=tool=>measure(spoon(V(),V(0,0,1),V(0,1,0),.05,109,false,1,tool,'vanilla'),(x,y,z)=>-z);
  close(replay(old),replay({...old,tool:'dessert'}));
});

test('a small addition crosses every growth control smoothly, including the first point',()=>{
  for(const s of new Set([...marks,1.4,2.4,5,12,60,260,900,3500,30000,300000,900000,1700000,3250000])){
    const d=bodyVolume(s),q=heightFor(d*1.000001);
    assert(q>s&&q/s<1.000001);
    close(bodyVolume(q)/d,1.000001);
    close(growth({unit:1},s,d*1e-6),q,s*1e-12);
    assert(bodyVolume(s*(1+1e-7))/d<1.000003);
  }
});

test('the full depth bonus survives the rim and only new sponge counts',()=>{
  const normal=V(.25,.91,-.36).normalize(),zero=V(),tip=V();
  const make=plunge=>spoon(zero,normal,V(0,0,1),.0445,5392,true,1,{held:true,plunge},'cocoa');
  const base=make(1),capacity=measure(base,()=>1);
  for(const plunge of [1.15,1.60,1.7,2.924,4.148]){
    const tool=make(plunge);
    close(measure(tool,()=>1)/capacity,plunge);
    assert.equal(measure(tool,(x,y,z)=>tool.distance(x,y,z)),0);
    const rest=measure(tool,(x,y,z)=>base.distance(x,y,z));
    assert(rest>0&&rest<measure(tool,()=>1));
    const depth=t=>t.shell(0,0,-1,tip).sub(t.o).dot(normal);
    close(depth(tool)/depth(base),plunge);
    for(let i=0;i<128;i++){
      const d=V(Math.sin(i*1.21),Math.cos(i*5.23),Math.sin(i*3.24)).normalize();
      tool.shell(d.x,d.y,d.z,tip);
      assert(tool.box.containsPoint(tip));
      close(tool.distance(tip.x,tip.y,tip.z),0);
    }
  }
});

test('gear testing is confined to the scale preview and never fabricates a bite',()=>{
  const game=journey(new URLSearchParams('frames'));
  assert.equal(game.extras.testGear(),false);
  const trial=journey(new URLSearchParams('preview&size=5'));
  const b=trial.extras;assert(b.take('quick'));
  const before=structuredClone(trial.here);
  assert(b.testGear()&&b.testing);assert.equal(b.ceiling,8);
  assert.equal(b.available,47);assert(b.equip('ember'));
  for(let i=0;i<8;i++)assert(b.take('stride'));
  assert.equal(b.gear.current.id,'ember');
  assert.equal(b.gear.local,0);assert.equal(b.gear.widest,0);
  assert(b.testGear()&&!b.testing);assert.equal(b.ceiling,3);
  assert.deepEqual(trial.here,before);
  assert(!b.equip('ember'));assert(!trial.canSave);
  b.testGear();trial.clear();assert(!b.testing);
});

test('personal times pause during menus, distinguish town and preserve first crossings',()=>{
  const r=journey(new URLSearchParams('frames')),b=r.extras;
  const pavement=V(3,0,4),road=V(0,0,108);
  r.tick(14,true,false,pavement);r.tick(15,false,false,pavement);
  r.tick(3,true,true,pavement);
  r.tick(4,true,false,road);
  assert.equal(r.here.seconds,16);assert.equal(r.here.townSeconds,12);
  const add=(width,point,cal=24)=>{
    const e=event(3*cal,width);e.cal=cal;r.here.cal+=cal;
    if(point)e.key='vanilla';
    r.here.events.push(e);b.award({point},e);
  };
  add(1.1);r.tick(4,true,false,road);add(2,V(160,193,15));
  r.here.size=9.6;add(3.8,V(160,193,15),25000);
  assert.equal(r.here.events.at(-1).reachedAt,20);
  add(3.8,V(160,193,15));
  assert.equal(r.here.events.at(-1).reachedAt,undefined);
  r.tick(4,true,false,pavement);add(210);
  const times=records(decodePage(encodePage(r.here.events)));
  assert.deepEqual([...times],[[1,16],['snow',20],[10,24],[200,24]]);
  assert.equal(r.here.townSeconds,16);
  r.here.events.pop();b.recalc();assert(!records(r.here.events).has(10));
  assert.equal(records([event(72,1.2)]).get(1),null);
  r.clear();assert.equal(r.here.townSeconds,0);
});

test('regional stats stay local but all parts of Earth count toward the same utensil',()=>{
  const {run,g,b,add,undo}=setup();
  const {tongs,scoop}=forkById;
  assert(inValley({x:1620,y:0,z:-1620}));
  assert(inValley({x:1620.01,y:100,z:100}));
  assert(!inValley({x:1620.01,y:0,z:0}));
  assert(!inValley({x:0,y:-2*B,z:0}));
  add(event(9e6));
  assert.equal(g.next,tongs);
  add(event(3e6,.61,600));
  assert(!g.owned(tongs));
  assert.equal(target(tongs,g).progress,'4M / 6M');
  const far={vol:6e6,recipe:{stroke:{biteScale:1}}};
  assert.deepEqual(add(far,{x:2200,y:0,z:0}),['tongs']);
  assert(far.beyondValley&&far.outside);
  assert(b.equip('tongs'));
  assert.equal(g.local,9e6);assert.equal(g.valley,12e6);
  assert.equal(target(scoop,g).progress,'6M / 20M');
  assert.deepEqual(add(event(42e6,.9,40000)),['scoop']);
  assert(b.equip('scoop'));
  const copy=cabinet({...run.here,events:decodePage(encodePage(run.here.events))});
  copy.refresh();
  assert.equal(copy.valley,g.valley);assert.equal(copy.local,g.local);
  assert.equal(copy.current.id,'scoop');
  undo();assert.equal(g.next,scoop);
  undo();assert.equal(g.next,tongs);
});

test('every tool unlocks in wheel order at its exact calorie threshold even far from town',()=>{
  const {add,g,b,run,undo}=setup();
  assert(g.unlocked(1)&&g.unlocked(2));
  run.absolute=10000;
  const thresholds=[25e3,125e3,2e6,6e6,20e6,52e6,140e6,450e6,2.5e9,23e9,400e9,4e12,150e12];
  for(const [index,goal] of thresholds.entries()){
    const {id,slot}=forks[index+2];
    assert.equal(g.next.id,id);
    assert.deepEqual(add(event(3*(goal-g.total-1),650,40000)),[]);
    assert(!g.unlocked(slot));
    assert.deepEqual(add(event(1,.1,40000)),[id]);
    assert(g.unlocked(slot));
    assert.equal(g.total,goal);
    assert(b.equip(id));
    undo();
    assert(!g.unlocked(slot));assert(!b.equip(id));
    assert.deepEqual(add(event(1,.1,40000)),[id]);
  }
  b.recalc();
  assert.equal(g.valley,0);assert.equal(g.local,0);assert.equal(g.next,undefined);
  assert(!g.unlocked(0)&&!g.unlocked(16));
});
