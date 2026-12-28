import test from 'node:test';
import assert from 'node:assert/strict';
import {resumeStroke} from '../src/resume-stroke.js';
import {toolHistory} from '../src/cutlery.js';
import {tasting} from '../src/tasting.js';
import {servingSize,biteSize} from '../src/growth.js';

test('replay simplifies a tiny old interior without changing the tool or stored cut',()=>{
  const links=Object.freeze([82,91]);
  const stroke=Object.freeze({body:1.5,biteScale:3,tool:'honey',detail:24,links});
  const event=Object.freeze({stroke,vol:849});
  const expected={...stroke,unit:1.5,restoring:849};
  assert.deepEqual(resumeStroke(event,4),expected);
  assert.deepEqual(resumeStroke(event,60),{...expected,detail:6});
  assert.equal(resumeStroke(event,60).links,links);
  assert.equal(resumeStroke({stroke:{...stroke,detail:5}},60).detail,5);
  assert.equal(resumeStroke({stroke:{...stroke,links:undefined}},60).detail,24);
  assert.equal(stroke.detail,24);
});

test('tool report counts default forks and recipe cuts, estimating only missing timestamps',()=>{
  const events=[{stroke:{}},{stroke:{tool:'mint'},reachedAt:12},{recipe:{stroke:{tool:'mint'}}},
    {stroke:{tool:'cherry'}},{stroke:{tool:'dessert'},reachedAt:24}];
  const before=structuredClone(events);
  const rows=toolHistory({events,seconds:25});
  assert.deepEqual(rows.map(r=>[r.name,r.first,r.count,r.estimated,r.seconds]),[
    ['Dessert fork',1,2,true,6],['Butter knife',2,2,false,12],['Tablespoon',4,1,true,20]
  ]);
  assert.deepEqual(events,before);
});

test('first use has a real clock time, including after undo and reselecting a utensil',()=>{
  const here={events:[],seconds:3,picks:[],cal:0};
  const perks=tasting({here,absolute:1,save(){}});
  function serve(tool){
    const e={key:'matcha',vol:3,cal:1,stroke:{tool,biteScale:1}};
    here.events.push(e);here.cal++;perks.award({},e);return e;
  }
  assert.equal(serve().reachedAt,3);
  here.seconds=5;
  assert.equal(serve().reachedAt,undefined);
  assert.equal(serve('mint').reachedAt,5);
  here.events.pop();here.cal--;perks.recalc();
  here.seconds=12;
  assert.equal(serve('mint').reachedAt,12);
  assert.deepEqual(toolHistory(here).map(r=>r.seconds),[3,12]);
});

test('solo pacing leaves starter, final and multiplayer tool sizes intact',()=>{
  for(const s of [1,5,13,3280000,3400000])assert.equal(servingSize(s),biteSize(s));
  for(const s of [25,500,45000,1200000,3000000]){
    assert(servingSize(s)<biteSize(s));
    assert.equal(servingSize(s,1,2),biteSize(s));
    assert.equal(servingSize(s/4,4)*4,servingSize(s));
  }
});
