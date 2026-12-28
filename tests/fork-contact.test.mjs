import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import Attributes from 'three/src/renderers/common/Attributes.js';
import {AttributeType} from 'three/src/renderers/common/Constants.js';
import {V} from '../src/lib.js';
import {forkStage,timings} from '../src/fork.js';
import {tools} from '../src/cutlery.js';
import {response} from '../src/pressure.js';
import {neighbors} from '../src/neighbors.js';
import {forearm,upperArm,wristLimit} from '../src/reach.js';
import {gripModel} from '../src/grip.js';

// Run the actual first-person rig without a GPU. Only the sleeve texture
// needs a canvas, and none of these measurements depend on its pixels.
function stage(t){
  const env={
    innerWidth:1440,innerHeight:900,
    OffscreenCanvas:class {
      getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}}}
    }
  };
  for(const [key,value] of Object.entries(env)){
    const old=globalThis[key];
    globalThis[key]=value;
    t.after(()=>{if(old===undefined)delete globalThis[key];else globalThis[key]=old});
  }
  const c=new T.PerspectiveCamera(54,1.6,.045,1200);
  c.position.set(0,1.4,0);c.rotation.set(-.63,.23,0,'YXZ');c.bodySize=1;c.updateMatrixWorld();
  const h=forkStage(null,{lite:true,still:false},new T.Scene(),c,new T.DirectionalLight());
  return {h,c};
}
function approach(h,c,item,d,n,mirror=false,overrides={}){
  h.equip(item);
  const normal=n.normalize().applyQuaternion(c.quaternion);
  const input={x:.5,y:.5,space:d,normal};
  const point=c.localToWorld(V(0,0,-d*c.bodySize));
  const b={point,normal,body:c.bodySize,biteScale:1,perks:{tool:item.id,tempo:1},radius:.0445,
    reaction:response(item.id,'velvet'),age:0,sliceTime:timings.slice,chew:0,seed:1509210611,
    sourceTag:{kind:'car',frame:new T.Matrix4().makeScale(mirror?-1:1,1,1)},twist:0,pullBias:0,rockX:0,rockY:0,
    ...overrides};
  for(let i=0;i<9;i++)h.move(.07,.3,null,input,0);
  h.prepare(b);
  const {elbow:e,wrist:w,shoulder:s}=h.joints,prev=h.handle.quaternion.clone();
  const neutral=V(-.33,-1,-.13).normalize();
  let peak=0,flex=0;
  for(let i=0;i<=36;i++){
    const dt=i<=24?timings.touch/24:(timings.slice-timings.touch)/12;
    b.age=i<24?i*dt:timings.touch+(i-24)*dt;
    b.touched=i>24;
    h.move(dt,.3+b.age,b,input,0);
    if(i<24)assert(b.depth<.0001,`${item.id} penetrated before contact`);
    if(i===24)assert(Math.abs(b.depth)<.0001,`${item.id} missed first contact`);
    assert(s.distanceTo(w)<wristLimit+.000001);
    assert(Math.abs(s.distanceTo(e)-upperArm)<.000001);
    assert(Math.abs(e.distanceTo(w)-forearm)<.000001);
    const q=h.handle.quaternion;
    peak=Math.max(peak,prev.angleTo(q)/dt);prev.copy(q);
    flex=Math.max(flex,neutral.clone().applyQuaternion(q).angleTo(e.clone().sub(w)));
  }
  assert(b.depth>.004&&b.reaction.punctured,item.id);
  return {b,peak,flex};
}

test('gripping at the table or in play leaves the other scene’s fingers untouched',t=>{
  const {h,c}=stage(t);
  const other=new T.Group();
  gripModel(other);
  for(const name of ['Right hand','Fingernails']){
    const a=h.handle.getObjectByName(name).geometry;
    const b=other.getObjectByName(name).geometry;
    for(const key of ['position','normal','color']){
      assert.notEqual(a.attributes[key].array.buffer,b.attributes[key].array.buffer);
      assert.deepEqual(a.attributes[key].array,b.attributes[key].array);
    }
  }
  const rest=other.getObjectByName('Right hand').geometry.attributes.position.array;
  const fixed=rest.slice();
  approach(h,c,tools[0],.5062,V(.089,.14,.986));
  assert.deepEqual(rest,fixed);
  assert(h.handle.getObjectByName('Right hand').geometry.attributes.position.array.some((x,i)=>x!==fixed[i]));
});

test('the right hand seats the actual working edge at the saved cut, including a mirrored prop',t=>{
  const {h,c}=stage(t);
  for(const item of tools){
    const mirror=item.id==='dessert'||item.id==='tide';
    const {b,peak,flex}=approach(h,c,item,.5062,V(.089,.14,.986),mirror);
    assert(peak<9,`${item.id} snapped ${peak} radians/second`);
    assert(flex<.87,`${item.id} over-bent the wrist`);
    const {quaternion:q,position:p}=h.handle;
    const rail=k=>h.tracks[k].at(-1).clone().applyQuaternion(q).add(p).applyMatrix4(c.matrixWorld);
    const tip=rail(1);
    if(item.id!=='dessert'&&item.id!=='plum'&&item.id!=='golden')tip.lerp(rail(2),.5);
    tip.sub(b.point);
    const width=b.up.clone().cross(b.normal).normalize();
    const edge=[(mirror?-1:1)*tip.dot(width),tip.dot(b.up),-tip.dot(b.normal),
      Math.abs(rail(3).sub(rail(0)).dot(width))];
    assert(edge.every((v,i)=>Math.abs(v-b.stroke.edge[i])<.0002),item.id);
  }
});

test('long handles clear a sloping wall before contact at player and planet scales',t=>{
  const {h,c}=stage(t);
  for(const [i,item] of tools.entries()){
    h.wear(neighbors[i%neighbors.length]);
    c.bodySize=i%2?1020000:1;
    approach(h,c,item,.3,V(-.48,.074,.85));
    h.handle.traverse(o=>{
      if(!o.isMesh||!o.visible)return;
      for(const name of ['position','normal'])
        assert(o.geometry.attributes[name].array.every(Number.isFinite),o.name);
    });
  }
  // Second bite on the exposed caramel edge of a fence. The tines
  // used to skate just 2.6 mm into this cut and cancel a valid click.
  c.bodySize=1.020294;c.rotation.x=-.33502;c.updateMatrixWorld();
  const {b}=approach(h,c,tools[0],.322216,V(-.333485,.390286,.858175),false,{
    reaction:response('dessert','caramel',true),radius:.04094,seed:3564770208,sourceTag:{kind:'fence'}
  });
  assert(b.depth>.009&&b.stroke.edge[2]>.005);
});

test('the close contact shadow of a lifted sprig has the same transparent gaps as its paint',t=>{
  const {h,c}=stage(t);
  const {b}=approach(h,c,tools[0],.3,V(-.48,.074,.85));
  const root=new T.Group(),g=new T.PlaneGeometry(.089,.076,5,5);
  const material=new T.MeshStandardMaterial({name:'Folded leaves',map:new T.Texture(),alphaTest:.37,shadowSide:T.DoubleSide});
  root.add(new T.Mesh(g,material));
  b.bit={root,amount:.35,key:'matcha',tool:{
    o:V(),w:V(1),h:V(0,1),n:V(0,0,1),r:b.radius,seed:b.seed
  }};
  b.state={position:b.point.clone(),rotation:new T.Quaternion().setFromUnitVectors(V(0,0,1),b.normal),scale:V(1,1,1)};
  assert(h.grab(b));
  let caster;
  h.reaching.traverse(o=>{if(o.geometry===g&&o.castShadow&&o.layers.isEnabled(3))caster=o});
  assert(caster&&!caster.layers.isEnabled(0));
  assert.equal(caster.material.map,material.map);
  assert.equal(caster.material.alphaTest,material.alphaTest);
  assert.equal(caster.material.shadowSide,material.shadowSide);
  h.consume();
});

test('successive bites stream the moving grip and cake once for all views',t=>{
  const {h,c}=stage(t);
  // Use Three's actual version tracking and substitute CPU storage for
  // the backend. Compare what each view received to the live vertices.
  const sent=new Map();
  let transfers=0;
  function upload(a){transfers++;sent.set(a,a.array.slice())}
  const attributes=new Attributes({createAttribute:upload,updateAttribute:upload},{createAttribute(){}});
  function draw(b){
    h.impression(b)?.restore();
    const visible=new Set();
    h.scene.traverse(o=>{
      if(o.isMesh)for(const a of Object.values(o.geometry.attributes)){
        if(a.usage!==T.StaticDrawUsage)visible.add(a);
      }
    });
    for(const a of visible){
      attributes.update(a,AttributeType.VERTEX);
      assert.deepEqual(sent.get(a),a.array);
    }
    const before=transfers;
    for(const a of visible)attributes.update(a,AttributeType.VERTEX);
    assert.equal(transfers,before);
  }
  const hand=h.handle.getObjectByName('Right hand').geometry.attributes.position;
  draw(null);
  const idle=sent.get(hand);
  assert(idle);
  for(let cut=0;cut<2;cut++){
    const {b}=approach(h,c,tools[0],.3,V(-.48,.074,.85));
    draw(b);
    assert.notDeepEqual(sent.get(hand),idle);
    const root=new T.Group(),g=new T.BoxGeometry(.066,.05,.031,4,4,4).translate(0,0,-.0155);
    root.add(new T.Mesh(g));
    b.bit={root,amount:.61,key:'velvet',tool:{o:V(),w:V(1),h:V(0,1),n:V(0,0,1),r:b.radius,seed:b.seed}};
    b.state={position:b.point.clone(),rotation:new T.Quaternion().setFromUnitVectors(V(0,0,1),b.normal),scale:V(1,1,1)};
    assert(h.grab(b));draw(b);
    const first=sent.get(g.attributes.position);
    assert(first);
    for(let i=1;i<=17;i++){
      b.age=b.sliceTime+i/60;
      h.move(1/60,b.age,b,{x:.5,y:.5,space:Infinity},0);draw(b);
    }
    assert.notDeepEqual(sent.get(g.attributes.position),first);
    h.consume();
  }
});

test('a partial grip turns about loaded rails, keeps the cake through a turn and clears the new view',t=>{
  const {h,c}=stage(t);
  const {b}=approach(h,c,tools[0],.3,V(-.48,.074,.85));
  const root=new T.Group(),g=new T.BoxGeometry(.066,.05,.031,4,4,4);
  root.add(new T.Mesh(g.translate(0,0,-.0155)));
  b.bit={root,amount:.61,key:'velvet',tool:{
    o:V(),w:V(1),h:V(0,1),n:V(0,0,1),r:b.radius,seed:b.seed
  }};
  b.state={position:b.point.clone(),rotation:new T.Quaternion().setFromUnitVectors(V(0,0,1),b.normal),scale:V(1,1,1)};
  assert(h.grab(b));
  const engaged=h.tracks.filter((_,k)=>b.aim.locked[k]);
  assert(engaged.length>0&&engaged.length<4);
  const meanX=engaged.reduce((s,path)=>s+path[0].x,0)/engaged.length;
  assert(Math.abs(b.aim.pivot.x-meanX)<1e-6);
  const dt=1/60,p=h.handle.position.clone(),q=h.handle.quaternion.clone(),input={x:.5,y:.5,space:Infinity};
  for(let i=0;i<96;i++){
    b.age=b.sliceTime+dt*i;
    b.chew=Math.max(0,b.age-timings.ready);
    if(b.chew>timings.return)break;
    if(i===8){
      c.rotation.y+=1.38;c.rotation.x=.22;c.updateMatrixWorld();
      b.aim.latched=b.looked=true;
    }
    if(!b.paid&&b.chew>=timings.bite&&b.taken){h.consume();b.paid=true}
    h.move(dt,b.age,b,input,0);
    assert.equal(h.hasFood,!b.paid);
    assert(p.distanceTo(h.handle.position)<.032&&q.angleTo(h.handle.quaternion)<.16);
    p.copy(h.handle.position);q.copy(h.handle.quaternion);
  }
  assert(b.paid&&b.reaction.broken&&b.firstContact);
  h.move(dt,b.age+dt,null,input,0);
  assert(p.distanceTo(h.handle.position)<.001&&q.angleTo(h.handle.quaternion)<.004);
});
