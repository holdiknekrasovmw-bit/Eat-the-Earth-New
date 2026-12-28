import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import R from '@dimforge/rapier3d-compat';
import {V,box,mat} from '../src/lib.js';
import {batch,food} from '../src/static.js';
import {plan} from '../src/portions.js';
import {carve} from '../src/carve.js';
import {previewProps,startPropReplay} from '../src/replay-props.js';
import {baker} from '../src/baker.js';
import {hollow} from '../src/scoop.js';
import {pack,encoded} from '../src/transfer.js';
import {checkpoint} from '../src/prop-checkpoint.js';
import {gravity,rapierReady} from '../src/gravity.js';
import {Streetscape} from '../src/plan.js';
import {printField,response} from '../src/pressure.js';
import {impression} from '../src/impression.js';

function house(){
  const root=new T.Group(),tag=food(root,'house',{style:0});
  box(root,mat(0x887760),0,1.5,0,4,3,4);
  box(root,mat(0x443322,.48),1.8,1.3,2,.2,.3,.2);
  batch(root);root.updateMatrixWorld(true);plan(tag);carve(tag);
  return tag.parts[0];
}
function compare(actual,expected){
  assert.equal(actual.bit.volume,expected.bit.volume);
  assert.equal(actual.bit.cal,expected.bit.cal);
  assert.equal(actual.parts.length,expected.parts.length);
  assert.equal(actual.loose.length,expected.loose.length);
  const pieces=q=>[q.bit,...q.parts,...q.loose];
  const reference=pieces(expected);
  for(const [i,p] of pieces(actual).entries()){
    const q=reference[i];
    assert.deepEqual(p.ids,q.ids);
    assert.deepEqual(p.gaps,q.gaps);
    assert.deepEqual(p.zones,q.zones);
    assert(p.bounds.equals(q.bounds));
    assert.equal(p.root.children.length,q.root.children.length);
    for(const [j,m] of p.root.children.entries()){
      const g=m.geometry,other=q.root.children[j].geometry;
      assert.deepEqual(pack(g),pack(other));
      // Only remaining, editable fragments require eager mesh bounds.
      // Loose crumbs have their own bounds and identical packed vertices.
      if(i&&i<=actual.parts.length){
        assert(g.boundingBox.equals(other.boundingBox));
        assert(g.boundingSphere.equals(other.boundingSphere));
      }
    }
  }
}

test('a worker can skip distant paint, replay old strokes and recover the full shell for a split',async t=>{
  // Exercise both sides of the message protocol with real buffer transfers.
  // The only missing part of the dedicated worker here is its event loop.
  const globals=['self','Worker','__SCOOP_WORKER__'];
  const original=globals.map(k=>Object.getOwnPropertyDescriptor(globalThis,k));
  t.after(()=>globals.forEach((k,i)=>{
    if(original[i])Object.defineProperty(globalThis,k,original[i]);else delete globalThis[k];
  }));
  const requests=[],errors=[];
  globalThis.self={performance};
  await import('../src/scoop-worker.js');
  globalThis.__SCOOP_WORKER__='';
  globalThis.Worker=class {
    constructor(){
      self.postMessage=(payload,transfer)=>{
        if(payload.error)errors.push(payload.error);
        this.onmessage({data:structuredClone(payload,{transfer})});
      };
    }
    postMessage(packet){
      if(packet.data?.preload)return;
      const data=structuredClone(packet);
      if(data.data?.source)requests.push(data.data.source);
      self.onmessage({data});
    }
    terminate(){}
  };
  const oven=baker(true,{geo:{land:{}}});
  t.after(()=>oven.dispose());
  assert(oven.enabled);
  let source=house();
  const n=V(0,1,0),u=V(0,0,1);
  const stroke={body:3.755,biteScale:4.405,press:.86,plunge:1.15,edge:[.007,.001,.021,.006]};
  // A long run should need just one worker job for this roof. Colliders
  // see all four steps, while only the final piece needs painted meshes.
  const steps=[-1.12,-.98,-.87,-.73].map((x,i)=>({
    seed:417+i,vol:12+i,recipe:{slot:0,p:[x,3,.17],n:n.toArray(),u:u.toArray(),stroke}
  }));
  const raw=[encoded(house())];
  const partial=checkpoint(raw,steps.slice(0,3));
  const resumed=checkpoint(raw,steps,structuredClone(partial));
  assert.equal(resumed.reused,3);
  const uninterrupted=checkpoint(raw,steps);
  assert.deepEqual(resumed.history,uninterrupted.history);
  const target=house();
  const ordered=await oven.sequence(target.tag,{version:'test',steps,slot:0});
  assert.equal(ordered.length,steps.length);
  let before=target,prior=target;
  for(const [i,item] of ordered.entries()){
    const {recipe,seed,vol}=steps[i];
    const direct=oven.local(prior,V().fromArray(recipe.p),n,u,seed,stroke,vol);
    assert.equal(item.source,before);
    assert.deepEqual(item.result.parts[0].ids,direct.parts[0].ids);
    assert(item.result.bit.bounds.equals(direct.bit.bounds));
    assert(item.result.parts[0].bounds.equals(direct.parts[0].bounds));
    if(i<steps.length-1)assert.equal(item.result.parts[0].root.children.length,0);
    else compare(item.result,{...direct,loose:[]});
    assert.equal(item.result.crumbs,!!direct.loose.length);
    before=item.result.parts[0];prior=direct.parts[0];
  }
  async function exercise(x,seed){
    const p=V(x,3,.17),recipe={p:p.toArray(),n:n.toArray(),u:u.toArray(),stroke};
    const result=await oven.preview(source,recipe,seed,()=>true);
    assert.deepEqual(errors,[]);
    compare(result,hollow(source,p,n,u,seed,{filling:true},stroke));
    return result;
  }
  // Replaying a committed bite keeps the cavity, support cells and
  // exact saved volume without reconstructing the swallowed surface.
  const p=V(-1.12,3,.17),recipe={p:p.toArray(),n:n.toArray(),u:u.toArray(),stroke};
  const saved=await oven.preview(source,recipe,301,()=>true,122.375);
  compare(saved,hollow(source,p,n,u,301,{filling:true},stroke,122.375));
  assert.equal(saved.bit.volume,122.375);
  source=house();
  source=(await exercise(-1.12,301)).parts[0];
  const trim=source.root.children[1].geometry;
  source=(await exercise(-.93,302)).parts[0];
  assert(requests[0].partial);
  assert(!requests[0].meshes[1].index);
  assert.equal(source.root.children[1].geometry,trim);
  await exercise(-.74,303);
  assert.equal(requests.at(-1).older.ids.length,2);
  assert.equal(requests.at(-1).older.additions.length,1);
  oven.clearHistory();
  await exercise(-.74,303);
  assert.equal(requests.at(-1).older.additions.length,2);
  // Two disconnected support groups require classifying every painted
  // face, including the untouched trim on the far wall.
  const {nx}=source.form;
  source={...source,ids:source.ids.filter(id=>id%nx!==(nx>>1))};
  const split=await exercise(-.74,303);
  assert.equal(split.parts.length,2);
  assert(requests.at(-2).partial);
  assert(!requests.at(-1).partial);

  // Continue can precompute several cuts to one detailed object on a
  // dedicated worker, even while the shared one is busy with terrain.
  const root=new T.Group(),tag=food(root,'house',{style:0});
  const wall=box(root,mat(0x887760),0,1.5,0,4,3,4);
  wall.geometry=new T.BoxGeometry(1,1,1,30,30,30);
  batch(root);root.updateMatrixWorld(true);plan(tag);
  const events=[-1.12,-.93].map((x,i)=>({
    recipe:{p:[x,3,.17],n:n.toArray(),u:u.toArray(),stroke,slot:0,tag:0},
    seed:420+i,vol:122.375+i
  }));
  // At eight cores a single worker must start the second object with
  // its own base, even when both strokes have the same coordinates.
  const hedge=new T.Group(),bush=food(hedge,'bush',{});
  box(hedge,mat(0x305629),0,1.5,0,3,3,2);
  batch(hedge);hedge.updateMatrixWorld(true);plan(bush);
  const leaves=events.map(e=>({...e,seed:e.seed+10,recipe:{...e.recipe,tag:1}}));
  const staged=previewProps([...events,...leaves],[tag,bush],{enabled:false},8);
  for(const [object,series] of [[tag,events],[bush,leaves]]){
    let parent=object.parts[0];
    for(const event of series){
      const item=await staged.get(event);
      assert(item);
      assert.equal(item.source,parent);
      compare(item.result,oven.local(parent,V().fromArray(event.recipe.p),n,u,event.seed,stroke,event.vol));
      staged.applied(event);
      assert.equal(await staged.get(event),undefined);
      parent=item.result.parts[0];
    }
  }
  // A vehicle can have disconnected wheels and a chassis in the same
  // saved object. Start their shell preparation before the shared cutter
  // exists and check that subsequent cuts keep their own slot.
  const model=new T.Group(),car=food(model,'car',{type:'hatch'});
  box(model,mat(0x553300),0,1.5,0,4,3,4);
  box(model,mat(0x112233),2.1,.5,0,.4,1,1).foodSlot=1;
  batch(model);model.updateMatrixWorld(true);plan(car);
  const wheel={...events[1],seed:553,recipe:{...events[1].recipe,slot:1,p:[2.1,1,.17]}};
  const log=[events[0],wheel,events[1],...Array.from({length:96},()=>({cell:{},stroke:{biteScale:3}}))];
  assert.equal(startPropReplay(log,[car],8),undefined);
  assert.equal(startPropReplay([...log,{cell:{},stroke:{biteScale:12000}}],[car],14),undefined);
  assert(!car.carved);
  const early=startPropReplay(log,[car],14);
  const first=await early.jobs.get(log[0]);
  assert.equal(first.source,car.parts[0]);
  const moving=previewProps(log,[car],{enabled:false},14,early);
  assert.equal(await moving.get(log[0]),first);
  moving.applied(log[0]);
  const rim=await moving.get(wheel);
  assert.equal(rim.source,car.parts[1]);
  compare(rim.result,oven.local(rim.source,V().fromArray(wheel.recipe.p),n,u,wheel.seed,stroke,wheel.vol));
  moving.applied(wheel);
  assert.equal((await moving.get(log[2])).source,first.result.parts[0]);
  car.largeCut=true;
  assert.equal(await moving.get(log[2]),undefined);
  moving.applied(log[2]);
  assert.deepEqual(errors,[]);
});

test('repeated roof edits leave the collision grid untouched until release and Undo restores it',async()=>{
  await rapierReady;
  for(const mirror of [1,-1]){
    const scene=new T.Group(),map=new Streetscape({id:'planet',index:0});
    const tag={kind:'house',regions:[],blocks:[],frame:new T.Matrix4().makeScale(mirror,1,1)};
    const form={count:64,nx:4,ny:4,nz:4,edge:V(1,1,1),min:V(),xyz:new Float32Array(192)};
    for(let i=0;i<64;i++)form.xyz.set([i%4+.5,(i>>2)%4+.5,(i>>4)+.5],3*i);
    const part=ids=>({root:new T.Group(),tag,slot:0,fixed:true,form,ids});
    const base=part(Int32Array.from({length:64},(_,i)=>i));
    tag.parts=[base];
    const world=gravity({map,scene,tags:[tag],lights:{sun:{shadow:{}}}});
    const cut=p=>({bit:{center:V(1,4,1),tool:{r:.2}},parts:[p]});
    const camera={position:V(0,5,0)};
    const ray=new R.Ray({x:1.5*mirror,y:6,z:1.5},{x:0,y:-1,z:0});
    const hit=p=>p.rig.body.collider(0).castRay(ray,10,true);
    try{
      const first=part(base.ids.slice());
      const firstCut=world.detach(base,camera,cut(first));
      world.update(1/60);
      const body=first.rig.body;
      assert.equal(hit(first),2);
      const next=part(first.ids.filter(i=>(i>>2)%4!==3));
      const second=cut(next);
      for(let i=0;i<4;i++)world.prepare({bit:first,result:second});
      assert.equal(world.w.bodies.len(),1);
      assert.equal(hit(first),2);
      world.discard();
      assert.equal(hit(first),2);
      world.prepare({bit:first,result:second});
      const secondCut=world.detach(first,camera,second);
      world.update(1/60);
      assert.equal(next.rig.body,body);
      assert.equal(hit(next),3);
      assert.equal(next.rig.shapes[0].bounds.max.y,3);
      assert.equal(next.rig.body.collider(0).shape.data.length,48*3);
      secondCut.undo();world.update(1/60);
      assert.equal(hit(first),2);
      assert.equal(first.rig.shapes[0].bounds.max.y,4);
      // A prop can land between planning and release. Use the ordinary
      // body replacement in this case, so the prop wakes and drops.
      const supported=first.rig.body,again=cut(part(next.ids.slice()));
      world.prepare({bit:first,result:again});
      const ball=world.w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(1.5*mirror,4.24,1.5));
      world.w.createCollider(R.ColliderDesc.ball(.25),ball);
      for(let i=0;i<12;i++)world.w.step();
      ball.sleep();
      const release=world.detach(first,camera,again);
      assert.notEqual(again.parts[0].rig.body,supported);
      for(let i=0;i<48;i++)world.w.step();
      assert(ball.translation().y<3.7);
      world.w.removeRigidBody(ball);release.undo();
      firstCut.undo();assert.equal(world.rigs.size,0);
    }finally{world.w.free()}
  }
});

test('planning during the reach preserves the live pressure mark and rechecks a moving surface',()=>{
  function press(early,shift){
    const field=printField(),camera=new T.PerspectiveCamera(),surface=impression(camera,field);
    const skin=new T.Mesh(new T.PlaneGeometry(.3,.3,5,5));
    const indices=skin.geometry.index.array.slice();
    let probes=0;
    const tool={r:.045,n:V(0,0,1),h:V(0,1),w:V(1),o:V(),
      distance(x,y,z){probes++;return Math.hypot(x,y,z)-.045}};
    const b={skin,point:V(),body:1,radius:.045,travel:.84,cell:{},paving:{tool},
      reaction:response('dessert','velvet')};
    if(early)for(let i=0;i<5;i++){
      assert.equal(surface.show(b),null);
      assert.deepEqual(skin.geometry.index.array,indices);
      assert.equal(skin.children.length,0);
    }
    const tracks=[-.009,-.003,.003,.009].map(x=>[V(x,0,.023),V(x,0,-.014)]);
    for(let i=0;i<8;i++)field.measure(tracks,new T.Group(),b.point,tool.n,.014,1/60,b);
    b.touched=true;skin.position.x=shift;skin.updateMatrixWorld(true);
    probes=0;
    const draw=surface.show(b),g=skin.children[0].geometry;
    assert.equal(probes===0,early&&!shift);
    const result=[g.index.array.slice(),...Object.values(g.attributes).map(a=>a.array.slice())];
    draw.restore();surface.clear();
    assert.deepEqual(skin.geometry.index.array,indices);
    skin.geometry.dispose();skin.material.dispose();
    return result;
  }
  for(const shift of [0,.02])assert.deepEqual(press(true,shift),press(false,shift));
});
