import test from 'node:test';
import assert from 'node:assert/strict';
import {heightFor,bodyVolume,growth,biteSize,servingSize,stride,posture,absorbed} from '../src/growth.js';
import {marks} from '../src/tasting.js';
import {serving} from '../src/serving.js';
import {earth,progressFor,percent} from '../src/journey.js';
import {R} from '../src/earth-space.js';

const close=(a,b,e=4e-11)=>assert.ok(Math.abs(a-b)<=e*Math.max(1,Math.abs(b)),a+' vs '+b);

test('every swallow contributes its volume from the first cm³ to Earth',()=>{
  const samples=[1,1.8,12,14,68,500,600,1000,2200,4100,6250,6357,...marks];
  for(const s of samples){
    const v=bodyVolume(s);
    close(heightFor(v),s);
    close(growth(earth,s,0),s);
    const next=growth(earth,s,.035*v);
    assert.ok(next>s);
    close(bodyVolume(next),v*1.035);
    close(growth(earth,next,.123*v),growth(earth,s,.158*v));
    close(growth(earth,s,.00000001*v)/s,1,1e-8);
  }
  const first=growth(earth,1,1);
  assert.ok(first>1&&first<1.001);
  const total=earth.goal*1e6;
  close(progressFor(earth,total*.175),.175);
  // At Earth's volume the last representable step is far more than
  // 8 litres. Check a still-representable remnant at that precision.
  assert.equal(percent(progressFor(earth,total*(1-Number.EPSILON))),'99%');
  assert.equal(percent(progressFor(earth,total)),'100%');
  const end=heightFor(total);
  assert.ok(end>.52*R&&end<.54*R);
  const height=end*posture(end,false,0);
  assert.ok(height>.085*R&&height<.1*R);
  assert.ok(stride(end,1,false,false,false)<.18*R);
  for(const v of [6,18,375,9000,1.2e15])assert.equal(serving(v).cal*2,serving(2*v).cal);
});

test('the eyes, fork and stride keep growing across every upgrade mark',()=>{
  let prev;
  const samples=8200;
  for(let i=0;i<=samples;i++){
    const s=Math.exp(Math.log(heightFor(earth.goal*1e6))*i/samples);
    const values=[biteSize(s),servingSize(s),stride(s,1,false,false,false),stride(s,1,true,true,false)];
    const mass=bodyVolume(s);
    if(i)assert.ok(mass>bodyVolume(Math.exp(Math.log(heightFor(earth.goal*1e6))*(i-1)/samples)));
    close(heightFor(mass),s);
    for(const p of [0,-.55,-1.37,-Math.PI/2])for(const low of [true,false])values.push(s*posture(s,low,p));
    if(prev)values.forEach((v,j)=>assert.ok(v>prev[j]&&v/prev[j]<1.01,s+' on channel '+j));
    prev=values;
  }
  for(let i=1;i<=500;i++){
    const delta=absorbed(i/500)-absorbed((i-1)/500);
    assert.ok(delta>0&&delta<.00248);
  }
  close(absorbed(0),0);close(absorbed(1),1);
});
