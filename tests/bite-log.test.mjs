import test from 'node:test';
import assert from 'node:assert/strict';
import {decodePage,encodePage} from '../src/bite-log.js';

test('identical save templates keep independent stroke data and preserve numeric and literal order',()=>{
  const events=[1,2].map(i=>({key:i===1?'velvet':'cocoa',up:[-0,1,Number.MIN_VALUE],
    stroke:{body:i,light:[1,0,.24],links:[[.7,-.8,1.2,4294967295]],held:i===1},extra:null}));
  for(const mode of ['legacy','wire','storage']){
    const decoded=decodePage(encodePage(events,mode));
    assert.deepEqual(decoded,events);
    decoded[0].stroke.links[0][1]=1;
    assert.deepEqual(decoded[1],events[1]);
  }
});

test('save decoding still rejects missing fields, trailing numbers and invalid string references',()=>{
  const page=JSON.parse(encodePage([{key:'lemon',seed:3}],'storage'));
  const write=()=>JSON.stringify(page);
  page[4][0]=55;
  assert.throws(()=>decodePage(write()),/Invalid literal/);
  page[4][0]=0;
  page[0][0]='{"key":""}';
  assert.throws(()=>decodePage(write()),/Incomplete page/);
  page[0][0]='{"key":"","seed":0,"extra":0}';
  assert.throws(()=>decodePage(write()));
});
