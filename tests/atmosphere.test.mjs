import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Vector3} from 'three/webgpu';
import {airProfile,horizonMask,diffuseHorizon,maxRecession} from '../src/atmosphere.js';
import {R,center,atCoordinates} from '../src/earth-space.js';
import {spoon} from '../src/tear.js';

test('atmospheric scattering wraps at the seam and softens narrow gaps without moving the crust',()=>{
  const raw=new Uint8Array(768).fill(255),sky=diffuseHorizon(raw);
  assert.deepEqual(sky.values,raw);
  raw[0]=0;sky.update();
  assert.equal(raw[0],0);
  assert(sky.values[0]>245&&sky.values[0]<255);
  assert.equal(sky.values[1],sky.values.at(-1));
  raw.fill(0,0,200);sky.update();
  assert.equal(sky.values[100],0);
  for(let i=0;i<raw.length;i++)assert(Math.abs(sky.values[i]-sky.values.at(i-1))<=6);
  raw.fill(255);sky.update();assert.deepEqual(sky.values,raw);
});

test('the street retains its original sky and colour grade, even at the bottom of a cut',()=>{
  for(const height of [-100,0,1.15,84,400]){
    const day=airProfile(height,1);
    assert.deepEqual([day.air,day.clear,day.stars,day.grade],[1,0,0,0]);
    assert(Number.isFinite(day.dip)&&day.dip>=0);
  }
  assert.equal(airProfile(50,85).grade,.48);
  assert.equal(airProfile(596000,3374990).grade,.345);
});

test('clouds pass below the observer before stars emerge, with no jumps from street to space',()=>{
  let prior=airProfile(0,1);
  for(let i=1;i<=8000;i++){
    const height=Math.exp(i/8000*Math.log(610000));
    const p=airProfile(height,1+height*2);
    for(const key of Object.keys(prior))assert(Math.abs(prior[key]-p[key])<.005,key+' at '+height);
    assert(p.air<=prior.air&&p.width<=prior.width&&p.dip>=prior.dip);
    assert(p.stars>=prior.stars&&p.clear>=prior.clear);
    if(p.stars>0)assert.equal(p.clear,1);
    prior=p;
  }
  assert(prior.air<.00001&&prior.stars===1&&prior.dip>.4);
  const end=airProfile(3,3400000,true);
  assert.deepEqual([end.air,end.stars,end.clear],[0,1,1]);
});

// Tangent points on the real sphere at the same three azimuths as the sky shader.
function surface(frame=new Quaternion(),altitude=510000){
  const eye=new Vector3(0,R+altitude,0).applyQuaternion(frame).add(center);
  const y=R*R/(R+altitude),radius=Math.sqrt(R*R-y*y);
  const up=new Vector3(0,1,0).applyQuaternion(frame);
  const bite=(angle,rad=680000)=>{
    const normal=new Vector3(radius*Math.sin(angle),y,-radius*Math.cos(angle))
      .applyQuaternion(frame).normalize();
    const contact=center.clone().addScaledVector(normal,R);
    const tool=spoon(contact,normal,up,rad,343121,true,1,
      {tool:'tide',form:'ladle',biteScale:rad*8,unit:2500000},'blueberry');
    return {tool};
  };
  return {eye,bite};
}

test('a real cut lowers only the relevant part of the halo in either hemisphere, including the azimuth seam',()=>{
  for(const frame of [new Quaternion(),atCoordinates(150,-53,1.6),atCoordinates(-120,30,-.5)]){
    const {eye,bite}=surface(frame),ring=horizonMask(),n=ring.values.length;
    const cells=new Set([bite(0),bite(Math.PI)]);
    assert(ring.update(eye,frame,cells));
    for(const i of [n/2,0,n-1])assert(ring.values[i]>0&&ring.values[i]<255);
    assert.equal(ring.values[n/4],255);
    assert.equal(ring.values[3*n/4],255);
    assert(ring.values.some(k=>k>0&&k<255));
    assert(!ring.update(eye,frame,cells));
    cells.clear();
    assert(ring.update(eye,frame,cells));
    assert(ring.values.every(k=>k===255));
    assert(!ring.update(eye,frame,cells));
  }
});

test('an undo and new cut in one frame move the gap even when the bite count stays the same',()=>{
  const frame=new Quaternion(),{eye,bite}=surface(frame),ring=horizonMask();
  const cells=new Set([bite(0)]);
  assert(ring.update(eye,frame,cells,1));
  cells.clear();cells.add(bite(Math.PI/2));
  assert(ring.update(eye,frame,cells,3));
  assert.equal(ring.values[384],255);
  assert(ring.values[576]>0&&ring.values[576]<255);
  const low=surface(frame,15000).eye;
  assert(ring.update(low,frame,cells,3));
  assert(ring.values.every(k=>k===255));
  assert(ring.update(eye,frame,cells,3));
  assert(ring.update(surface(frame,0).eye,frame,cells,3));
  assert(ring.values.every(k=>k===255));
});

test('a nearby unbroken shore determines the apparent edge even with the tangent gone',()=>{
  const frame=new Quaternion(),altitude=510000,{eye}=surface(frame,altitude);
  const b=R-maxRecession*.36;
  const a=Math.acos(b/(R+altitude))-Math.acos(b/R);
  const h=R*Math.cos(a),ring=horizonMask();
  const tool={r:R,max:2*R,o:center,distance:(_,y)=>y-center.y-h-.017*R};
  const cells=new Set([{tool}]);
  assert(ring.update(eye,frame,cells,1));
  assert(ring.values.every(k=>Math.abs(k-102)<=1));
  tool.distance=()=>-R;
  assert(ring.update(eye,frame,cells,2));
  assert(ring.values.every(k=>k===0));
  cells.clear();
  assert(ring.update(eye,frame,cells,3));
  assert(ring.values.every(k=>k===255));
});

test('local bites and cuts outside the tangent circle do not trigger a sky texture upload',()=>{
  const frame=new Quaternion(),{eye,bite}=surface(frame),ring=horizonMask();
  const cells=new Set([bite(0,1),surface(frame,84000).bite(Math.PI/2,30000)]);
  assert(!ring.update(eye,frame,cells));
  assert(ring.values.every(k=>k===255));
});
