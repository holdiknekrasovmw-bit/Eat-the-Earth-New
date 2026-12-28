import test from 'node:test';
import assert from 'node:assert/strict';
import {V} from '../src/lib.js';
import {Streetscape} from '../src/plan.js';
import {geography,R,B,fieldUnit,center,outward,onEarth,coordinates,atCoordinates} from '../src/earth-space.js';
import {innerBlend,outerBlend,strip,shoreRows,shoreWidth,atlasWidth,atlasRows} from '../src/shore-grid.js';
import {elevations} from '../src/elevations.js';
import {earth,distanceText} from '../src/journey.js';
import {heightFor,posture} from '../src/growth.js';
import {storageKey,biteLog} from '../src/bite-log.js';

const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} vs ${b}`);
const geo=geography();
geo.heights=await elevations();

test('the walkable district occupies 120 by 180 metres of a 40,030 km great circle',()=>{
  const lane=new Streetscape(earth);
  assert.equal(R,6_371_000);
  assert.equal(Math.round(Math.PI*2*R/1000),40030);
  assert.equal(2*lane.halfX,120);
  assert.equal(2*lane.halfZ,180);
  // Project both pairs of exits onto the globe and measure along the surface.
  const point=(x,z)=>onEarth(x/fieldUnit,(B-R)/fieldUnit,z/fieldUnit);
  for(const [x,z,extent] of [[lane.halfX,0,120],[0,lane.halfZ,180]]){
    const a=point(-x,-z),b=point(x,z);
    near(a.distanceTo(b),extent);
    const u=outward(a),v=outward(b);
    near(B*Math.atan2(u.clone().cross(v).length(),u.dot(v)),extent);
    assert.ok(extent/(2*R)<1/70000);
  }
  near(earth.goal,4*Math.PI*R**3/3,1e6);
  const size=heightFor(earth.goal*1e6);
  const eyes=posture(size,false,-Math.PI/2)*size;
  assert.ok(eyes>585000&&eyes<610000);
  // Downward projection for a 4K display at a conservative vertical FOV.
  const view=2*eyes*Math.tan(54*Math.PI/360);
  assert.ok(2160*2*lane.halfZ/view<1);
});

test('drawing, standing and tasting share the same packed coastal relief',()=>{
  const {shore,levels}=geo.heights;
  assert.equal(shore.length,shoreRows*shoreWidth);
  assert.equal(levels.length,atlasWidth*atlasRows);
  const [lon,lat]=coordinates(V(0,0,0));
  near(lon,-121.558);near(lat,36.0444);
  for(const [x,y,low,high,flavor] of [
    [-122,36,0,.01,'blueberry'],[-121.46,36.16,90,200,'matcha'],
    [-119.48,37.82,2000,3200,'forest'],[-107,40,2000,3600,'far'],[179,0,0,.01,'far']
  ]){
    const n=V(0,1,0).applyQuaternion(atCoordinates(x,y));
    const h=geo.height(n)-R,p=n.clone().multiplyScalar(R+h).add(center);
    assert.ok(h>=low&&h<high,'Elevation '+h);
    near(geo.depth(p.x,p.y,p.z),0);
    near(geo.depth(p.x-n.x,p.y-n.y,p.z-n.z),1);
    assert.equal(geo.flavor(p,()=> 'far'),flavor);
    const [a,b]=coordinates(p);near(a,x);near(b,y);
  }
});

test('the Pacific river, both banks and the mountains are edible at the painted height',()=>{
  for(const [x,z,lo,hi] of [
    [5320,-4000,0,1],[7510,-6000,0,1],[8520,-10000,0,1],
    [6000,-9200,150,500],[11000,-10000,300,750],[18000,-14000,1400,2400]
  ]){
    const h=geo.continent(x,B,z);
    assert.ok(h>=lo&&h<hi,'Elevation '+h);
    const p=onEarth(x/fieldUnit,h/fieldUnit,z/fieldUnit);
    near(geo.depth(p.x,p.y,p.z),0);
    const normal=outward(p);
    near(geo.depth(p.x-normal.x,p.y-normal.y,p.z-normal.z),1);
  }
});

test('coastal strip wraps continuously and joins the wider world on a radius',()=>{
  for(const edge of [6000,innerBlend,outerBlend,630000]){
    for(let i=0;i<96;i++){
      const angle=2*Math.PI*i/96,u=Math.sin(angle),v=Math.cos(angle);
      const h=d=>geo.continent(u*d,B,v*d);
      // Match the heights extrapolated to the seam from both sides,
      // even on a steep cliff that gains more than a metre per metre.
      near(2*h(edge-.001)-h(edge-.002),h(edge));
      near(2*h(edge+.001)-h(edge+.002),h(edge));
      const p=onEarth(u*edge/fieldUnit,h(edge)/fieldUnit,v*edge/fieldUnit);
      near(geo.depth(p.x,p.y,p.z),0);
    }
    near(geo.continent(-edge+.001,B,-edge),geo.continent(-edge-.001,B,-edge),.003);
  }
  near(strip(-1,-1),0);
  near(strip(1,-1),.25);
  near(strip(1,1),.5);
  near(strip(-1,1),.75);
});

test('height readout retains metre precision near the car and uses kilometres at altitude',()=>{
  for(const [value,label] of [[1.149,'1.1 m'],[1.459,'1.5 m'],[980,'980 m'],[999.7,'1 km'],
    [10300,'10.3 km'],[596379,'596 km'],[2*R,'12,742 km']])assert.equal(distanceText(value),label);
});

test('starting and resetting a full-size game leaves the smaller planet save alone',()=>{
  const other='earth-cake.planet.v1',items=new Map([[other,'original'],[other+'.cuts.data','page']]);
  const store={getItem:key=>items.get(key)??null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)};
  assert.equal(storageKey,'earth-cake.scale.v1');
  const run=biteLog(store);
  assert.ok(!run.read());
  run.write(3,{events:[],seconds:0});
  assert.ok(items.has(storageKey));
  run.clear();
  assert.deepEqual([...items],[[other,'original'],[other+'.cuts.data','page']]);
});
