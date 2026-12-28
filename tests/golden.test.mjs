import test from 'node:test';
import assert from 'node:assert/strict';
import {utensil,metalSurface} from '../src/flatware.js';
import {toolById} from '../src/cutlery.js';

test('Golden fork contact stays inside all four swept points and leaves three open slots',()=>{
  const fork=utensil();
  fork.fit(toolById.golden);
  const head=fork.children[0].geometry;
  const face=metalSurface(head),back=metalSurface(head.clone().rotateY(Math.PI));
  // A driven bite also samples between stations. Check both faces,
  // since a rail passing under a curved point could still hit its shadow.
  for(let i=0;i<=48;i++){
    const j=Math.min(11,Math.floor(i/4));
    let last;
    for(const line of fork.rails){
      const {x,y,z}=line[j].clone().lerp(line[j+1],i/4-j);
      assert(face(x,y)?.height>z&&back(-x,y)?.height> -z);
      if(last!==undefined)assert.equal(face((x+last)/2,y),null);
      last=x;
    }
  }
  // The pair of shoulder arches are open through the entire casting.
  const dial=fork.extension/.00057-231;
  assert(face(0,dial)&&back(0,dial));
  for(const side of [-1,1]){
    assert.equal(face(side*70,dial),null);
    assert.equal(back(side*70,dial),null);
    assert(face(side*100,dial));
  }
});
