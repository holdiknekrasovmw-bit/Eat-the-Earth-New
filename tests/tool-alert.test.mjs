import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {cabinet,toolById} from '../src/cutlery.js';

const serving=vol=>({vol,cal:Math.max(1,Math.round(vol/3)),key:'matcha',recipe:{}});
function add(visit,gear,vol){
  const event=serving(vol),bite={};
  visit.events.push(event);visit.cal+=event.cal;
  gear.award(bite,event);
  return bite.foundForks;
}

test('the alert survives a reload without taking the spoon out of your hand',()=>{
  const here={events:[],cal:0},gear=cabinet(here);
  gear.refresh();
  assert.equal(gear.latest,undefined);
  assert.deepEqual(add(here,gear,75000),[toolById.cherry]);
  assert.equal(gear.latest,toolById.cherry);
  assert(gear.choose('cherry'));
  assert.equal(gear.latest,undefined);
  add(here,gear,299997);
  assert.equal(gear.latest,undefined);
  assert.deepEqual(add(here,gear,1),[toolById.honey]);
  for(let i=0;i<32;i++)add(here,gear,1200);
  const save=structuredClone(here),restored=cabinet(save);
  restored.refresh();
  assert.equal(restored.current,toolById.cherry);
  assert.equal(restored.latest,toolById.honey);
  assert(restored.reviewed());
  assert(!restored.reviewed());
  assert.equal(restored.current,toolById.cherry);
  const reopened=cabinet(structuredClone(save));
  reopened.refresh();
  assert.equal(reopened.latest,undefined);
  assert.equal(gear.latest,toolById.honey,'review belongs to each player');
});

test('older saves highlight just the latest upgrade, and undo allows earning it again',()=>{
  const visit={events:[serving(375000)],cal:125000,fork:'cherry'};
  let trial=false;
  const gear=cabinet(visit,()=>trial);
  gear.refresh();
  assert.equal(gear.latest,toolById.honey);
  assert(!gear.unseen(toolById.cherry));
  trial=true;
  gear.refresh();
  assert.equal(gear.latest,undefined);
  assert(!gear.reviewed());
  trial=false;
  gear.refresh();
  assert(gear.choose('mint'));
  assert.equal(gear.latest,toolById.honey);
  assert(gear.choose('honey'));
  assert.equal(gear.latest,undefined);
  visit.events.pop();visit.cal=0;
  gear.refresh();
  assert.equal(gear.latest,undefined);
  add(visit,gear,400000);
  assert.equal(gear.latest,toolById.honey);
  assert(gear.unseen(toolById.cherry));
  gear.choose('honey');
  assert.equal(gear.latest,toolById.cherry);
  gear.reviewed();
  assert.equal(gear.latest,undefined);
  const equipped=cabinet({events:visit.events,cal:visit.cal,fork:'honey'});
  equipped.refresh();
  assert.equal(equipped.latest,undefined);
});
