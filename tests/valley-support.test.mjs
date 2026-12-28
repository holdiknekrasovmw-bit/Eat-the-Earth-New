import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,Group,PerspectiveCamera,Raycaster} from 'three/webgpu';
import {V} from '../src/lib.js';
import {geography,onEarth} from '../src/earth-space.js';
import {sailing} from '../src/coast.js';
import {homesteads} from '../src/homesteads.js';
import {bendGeometry,placeLandscape} from '../src/valley-curve.js';
import {edibleGround} from '../src/ground.js';
import {requestCut} from '../src/terrain-cut.js';
import {biteSize} from '../src/growth.js';
import {latePower} from '../src/late-progression.js';
import {crumbs} from '../src/crumbs.js';

function fixture(build){
  const scene=new Scene(),geo=geography();
  build(scene,geo.land);
  for(const m of scene.children)bendGeometry(m.geometry);
  placeLandscape(scene,null);
  const ground=edibleGround({scene,map:{halfX:60,halfZ:90,base:()=>0},world:{geo},tags:[]});
  return {geo,scene,ground};
}
test('a small nick holds the mast, severing it drops the pennant and undo restores it',()=>{
  const {scene,ground,geo}=fixture(sailing);
  const x=3.913,z=42.167,y=geo.land.altitude(x,z),a=.131;
  const point=(h,d)=>onEarth(x+.523*(.105*Math.cos(a)-d*Math.sin(a)),y+h*.523,
    z+.523*(.105*Math.sin(a)+d*Math.cos(a)));
  const hit=h=>new Raycaster(point(h,.33),point(h,0).sub(point(h,.33)).normalize(),.03,2.8)
    .intersectObject(scene)[0];
  const probe=hit(1.77),up=V(0,1,0);
  const cell=ground.hit(hit(1.426),8.95);
  cell.entry=point(1.426,.33).sub(point(1.426,0)).normalize();
  assert.equal(cell.landmark.name,'Sloop');
  const settings=body=>({body,form:'melon',biteScale:biteSize(body)*latePower.melon.width,
    press:.86,plunge:1.7,edge:[.007,.001,.021,.006]});
  const nick=ground.take(cell,713,up,settings(1.5));
  assert.equal(nick.loose.length,0);
  assert(hit(1.77));nick.undo();nick.release();
  // Two smaller cuts from opposite sides also release the last support.
  const front=ground.take(cell,713,up,settings(3.2));
  assert.equal(front.loose.length,0);
  const back=new Raycaster(point(1.426,-.33),cell.entry).intersectObject(scene)[0];
  const opposite=ground.hit(back,3.2);
  opposite.entry=cell.entry.clone().negate();
  const last=ground.take(opposite,713,up,settings(3.2));
  assert.equal(last.loose.length,1);assert(!hit(1.77));
  last.undo();last.release();assert(hit(1.77));
  front.undo();front.release();
  const stroke=settings(8.95),cut=ground.take(cell,713,up,stroke);
  assert.equal(cut.loose.length,1);
  const [piece]=cut.loose;
  assert(piece.landing<piece.bounds.min.y);
  assert(piece.root.children.length>=2,'preserve paint and cake on the falling mast');
  assert(!hit(1.77));assert(hit(1.25));
  const vol=cut.bit.volume,original=ground.shells[0].freeHeights;
  assert.equal(original.length,1);
  cut.undo();cut.release();
  assert(piece.cancelled);assert.equal(hit(1.77).distance,probe.distance);
  assert(!ground.shells[0].freeHeights);
  const restored=ground.take(cell,713,up,{...stroke,restoring:vol});
  assert.equal(restored.loose.length,0);
  assert(!hit(1.77));assert(hit(1.25));
  assert.deepEqual(ground.shells[0].freeHeights,original);
  restored.release();
});

test('a broad cut through a silo releases only the top and retires its filling on the worker',()=>{
  const {scene,ground}=fixture(homesteads);
  const silo=ground.shells[0].o.landmarks.find(r=>r.tag.name==='Silo');
  const p=V().setFromMatrixPosition(silo.tag.frame);
  const hit=h=>new Raycaster(p.clone().add(V(0,h,14)),V(0,0,-1),0,21).intersectObject(scene)[0];
  const cell=ground.hit(hit(.67*15),100);
  assert.equal(cell.landmark.name,'Silo');
  const high=hit(23).distance;
  const stroke={form:'spoon',biteScale:236,body:236*.72,press:.86,plunge:1.7,edge:[.007,.001,.021,.006]};
  cell.entry=V(0,0,1);
  const up=V(0,1,0),cut=ground.take(cell,713,up,stroke);
  assert.equal(cut.loose.length,1);assert(!hit(23));assert(hit(1));
  const work=requestCut(ground.plan(cell,714,up,stroke,true),new Set());
  const caps=structuredClone(work.state).flatMap(r=>r.freeHeights||[]);
  assert.equal(caps.length,1);
  assert.deepEqual(caps[0].slice(0,2),[silo.start,silo.end]);
  // At this height a regular crumb's lifetime expires before impact.
  const fx=crumbs(scene,{scene:new Scene(),fork:new Group()},{},new PerspectiveCamera(),{still:true});
  fx.breakOff({...cut,cell,body:stroke.body,normal:cell.entry,radius:cut.bit.tool.r/stroke.body});
  const chunk=scene.getObjectByName('Loose cake'),y=chunk.position.y;
  for(let i=0;i<96;i++)fx.update(1/60,null);
  assert(chunk.parent&&chunk.position.y<y-9&&chunk.scale.x===1);
  assert(chunk.position.y>=cut.loose[0].landing+.5*cut.loose[0].size.y);
  cut.undo();cut.release();fx.update(1/60,null);
  assert(!chunk.parent);
  assert.equal(hit(23).distance,high);
  assert(!ground.shells[0].freeHeights);
});
