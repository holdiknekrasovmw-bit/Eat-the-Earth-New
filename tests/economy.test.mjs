import assert from 'node:assert/strict';
import test from 'node:test';
import {journey} from '../src/journey.js';
import {tasting,marks,pointsFor,upgrades,ranks,originalMarks,tiers} from '../src/tasting.js';

test('all ranks, refunds, size milestones and conditional perks share one save',()=>{
  const here={events:[],picks:[]};
  const run={here,absolute:1,save(){}};
  const game=tasting(run);
  assert.equal(game.available,0);
  assert.ok(!game.take('wide'));
  assert.ok(!game.refund('wide'));
  const first={key:'berry'},bite1={};
  here.events.push(first);game.award(bite1,first);
  assert.equal(bite1.earned,1);
  assert.equal(Object.hasOwn(first,'sweet'),false);
  assert.equal(game.available,1);
  for(const [i,mark] of marks.entries()){
    assert.equal(game.next,mark);
    run.absolute=mark;
    const event={key:'vanilla'},bite={};
    here.events.push(event);
    game.award(bite,event);
    assert.deepEqual([event.n,bite.earned],[i+2,1]);
    game.recalc();
    assert.equal(game.earned,i+2);
    assert.equal(game.earned,pointsFor(run.absolute,here.events.length));
  }
  assert.equal(game.next,undefined);
  assert.equal(game.available,ranks*upgrades.length);
  for(const u of upgrades){
    for(let n=0;n<ranks;n++)assert.ok(game.take(u.id));
    assert.ok(!game.take(u.id));
  }
  assert.equal(game.available,0);
  assert.equal(game.speed,2.08);
  const flat=game.stroke({cell:{key:'vanilla'}});
  const exposed=game.stroke({cell:{key:'matcha'},exposed:true});
  const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-8);
  close(flat.width,1.36);
  close(flat.depth,.60);
  close(flat.tempo,1.48);
  close(exposed.width,1.60);
  close(exposed.depth,1.32);
  close(exposed.extra,.12);
  assert.ok(game.refund('stride')&&game.available===1);
  assert.ok(!game.take('any')&&!game.take('press')&&game.take('stride'));
  const restored=tasting({...run,here:structuredClone(here)});
  assert.equal(restored.available,0);
  assert.deepEqual(restored.levels,game.levels);
  here.events.pop();
  run.absolute=marks.at(-2);
  game.recalc();
  assert.equal(game.earned,ranks*upgrades.length-1);
  assert.equal(game.levels.stride,ranks-1);
  assert.equal(game.available,0);
  here.events.length=0;
  run.absolute=1;
  game.reset();
  assert.ok(game.earned===0&&game.speed===1);
});

test('any first bite earns one point, undo reverses it and repeated small bites cannot farm it',()=>{
  for(const key of ['matcha','velvet','caramel','lemon','blueberry','vanilla']){
    const here={events:[],picks:[]};
    const run={here,absolute:1,save(){}};
    const game=tasting(run);
    function bite(){
      const b={},e={key,vol:.002,cell:{x:0,y:0,z:0}};
      here.events.push(e);game.award(b,e);
      assert(!('sweet' in b||'sweet' in e));
      return b.earned;
    }
    assert.equal(bite(),1);assert(game.take('quick'));
    here.events.pop();game.recalc();
    assert.equal(game.available,0);assert.equal(game.levels.quick,0);
    assert.equal(bite(),1);
    for(let i=0;i<20;i++)assert.equal(bite(),0);
    run.absolute=1.8;
    assert.equal(bite(),2);
    assert.equal(game.available,3);
  }
});

test('test mode cannot change the saved world or the player position',()=>{
  const storage=new Map();
  globalThis.localStorage={
    getItem:k=>storage.get(k)??null,
    setItem:(k,v)=>storage.set(k,v),
    removeItem:k=>storage.delete(k)
  };
  try{
    const current=journey(new URLSearchParams());
    Object.assign(current.here,{size:4.789,ratio:1e-10,cal:804,volume:2412,
      events:[{n:1,seed:793,key:'berry'}],view:[0,0,0,1,-1,0,0,0,0,1,12016,3,65]});
    current.extras.recalc();
    assert.equal(current.extras.earned,9);
    assert.ok(current.extras.take('wide'));
    current.save();
    const raw=JSON.stringify([...storage]);
    for(const query of ['preview','size=45000','frames','lab','nosave']){
      const demo=journey(new URLSearchParams(query));
      assert.equal(demo.canSave,false);
      assert.equal(demo.here.events.length,0);
      demo.save();demo.clear();
      assert.equal(JSON.stringify([...storage]),raw);
    }
    const loaded=journey(new URLSearchParams());
    assert.deepEqual(loaded.here,current.here);
    assert.equal(loaded.extras.earned,current.extras.earned);
    assert.equal(loaded.extras.available,8);
    assert.equal(loaded.extras.previous,'berry');
    assert.equal(loaded.book.get('berry'),1);
    assert.equal(loaded.extras.levels.wide,1);
    loaded.clear();
    assert.equal(storage.size,0);
    current.save(true);
    assert.equal(storage.size,0);
  }finally{delete globalThis.localStorage}
});

test('the town and hills offer usable upgrades without taking a point from a previous save',()=>{
  const previous=[...originalMarks,6.85,10,12.5,78,4400,8500,34000,80000,200000,975000,1730000]
    .sort((a,b)=>a-b);
  assert.equal(marks.length+1,upgrades.length*ranks);
  assert.equal(previous.length,marks.length);
  for(const [i,at] of previous.entries()){
    assert(pointsFor(at,1)>=i+2,'old purchase lost at '+at);
    const s=marks[i],cap=2+tiers.filter(t=>s>=t).length;
    assert(s>(marks[i-1]??1));
    assert(pointsFor(s,1)<=upgrades.length*cap,'no open rank at '+s);
  }
  assert.equal(pointsFor(1,0),0);
  assert.equal(pointsFor(1,1),1);
  for(const [i,at] of [3.15,3.75,4.28,4.8].entries()){
    assert(pointsFor(at,1)>=6+i,'lost point from the previous town curve at '+at);
  }
  assert.equal(pointsFor(10,1),16);
  assert.equal(pointsFor(65,1),34);
  assert.equal(pointsFor(1000,1),42);
  assert.equal(pointsFor(900000,1),48);
});
