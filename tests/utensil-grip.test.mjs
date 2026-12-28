import test from 'node:test';
import assert from 'node:assert/strict';
import {BoxGeometry,Group,Mesh,Quaternion} from 'three/webgpu';
import {spoon} from '../src/tear.js';
import {V,TAU} from '../src/lib.js';
import {gripSeat} from '../src/grip-seat.js';
import {gatheredRadius} from '../src/cradle.js';
import {forkful} from '../src/forkful.js';
import {starCenter} from '../src/star.js';
import {cabinet,tools,toolById} from '../src/cutlery.js';

test('a reviewed Golden fork in a migrated world stays selected and only the cutter is new',()=>{
  const here={events:[{vol:0},{vol:0}],goalCuts:1,goalSlot:14,fork:'golden',seenTools:(1<<14)-1,cal:20e6};
  const gear=cabinet(here);
  gear.refresh();
  assert.equal(here.goalSlot,15);
  assert.equal(gear.current.id,'golden');
  assert.deepEqual(tools.filter(gear.unseen).map(t=>t.id),['star']);
  assert(gear.choose('star'));
  gear.refresh();
  assert.equal(gear.current.id,'star');
  assert.equal(gear.latest,undefined);
  assert(gear.choose('golden'));
  assert.deepEqual(tools.slice(-3).map(t=>t.id),['whisk','star','golden']);
});

test('every point of the star is distinct from both of its valleys, including at planet scale',()=>{
  for(const span of [.05,53,90000]){
    const tool=spoon(V(),V(0,0,1),V(0,1,0),span,431,true,1,{form:'star',plunge:1.5},'matcha');
    for(let k=0;k<5;k++){
      const a=TAU*(.25+k/5);
      for(const f of [0,-.1,.1]){
        const p=tool.o.clone().addScaledVector(tool.w,tool.r*Math.cos(a+f*TAU)).addScaledVector(tool.h,tool.r*Math.sin(a+f*TAU));
        assert.equal(tool.distance(p.x,p.y,p.z)<0,f===0);
      }
    }
  }
});

test('large Whisk lifts keep the cake under a detached treetop, including beyond four sampling cells',()=>{
  for(const gap of [.22,.34,.48,.67]){
    const tool=spoon(V(),V(0,0,1),V(0,1,0),1,1862160512,false,1,{form:'whisk'},'matcha');
    const surface=(x,y,z)=>Math.max(.119-Math.hypot(x,y,z+.018),-gap-z);
    const g=forkful(tool,surface,surface,.02);
    g.computeBoundingBox();
    const size=g.boundingBox.getSize(V());
    assert(size.x>1.4&&size.y>1.4,'only the tuft at gap '+gap);
    assert(g.boundingBox.max.z>-.04,'the whisk must still touch the lifted piece');
    assert.equal(g.attributes.position.count,g.attributes.glaze.count);
    g.dispose();
  }
});

test('when only a small fragment remains, the Whisk carries that fragment',()=>{
  const tool=spoon(V(),V(0,0,1),V(0,1,0),1,1862160512,false,1,{form:'whisk'},'matcha');
  const surface=(x,y,z)=>.119-Math.hypot(x,y,z+.018);
  const g=forkful(tool,surface,surface,.02);
  g.computeBoundingBox();
  assert(g.boundingBox.getSize(V()).length()<.5);
  g.dispose();
});

function place(id,scale=V(1,1,1),dims=[.19,.20,.099]){
  const item=toolById[id],extension=(item.length-187)/1000;
  const fork={item,position:V(0,.012-extension,-.004),extension};
  const root=new Group(),mesh=new Mesh(new BoxGeometry(...dims));
  root.add(mesh);
  const tool={h:V(0,1),n:V(0,0,1),o:V()},pin=V(.008,-.006,.013);
  const rotation=new Quaternion().setFromAxisAngle(V(1),.48);
  const tracks=[-1,-1,1,1].map(x=>Array.from({length:13},(_,i)=>V(x*.014,(i-7)*.003,0)));
  const dish=gripSeat(fork,{tool,root},.10,pin,rotation,scale,tracks);
  mesh.geometry.dispose();mesh.material.dispose();
  if(!dish)return null;
  const lift=new Group();
  dish.apply(lift,0,0);
  assert(lift.position.length()<1e-8);
  assert(lift.quaternion.angleTo(rotation)<1e-6);
  dish.apply(lift,.42,0);
  assert(lift.position.distanceTo(dish.offset)<1e-8);
  const ratio=gatheredRadius(.10,id)/.10;
  const at=v=>v.sub(pin).multiply(scale).multiplyScalar(ratio).applyQuaternion(lift.quaternion).add(lift.position);
  return {dish,at};
}

test('the stamp stays aligned to the open rim on mirrored objects and leaves small chips on their contact edge',()=>{
  for(const sign of [1,-1]){
    const {at}=place('star',V(sign,1,1));
    const p=at(V());
    assert(Math.abs(p.x)<1e-8);
    assert(Math.abs(p.y+starCenter-.012)<1e-8);
    assert(at(V(0,.1)).y>p.y);
    assert(Math.abs(at(V(0,0,.0495)).z-.012)<1e-7);
  }
  assert.equal(place('star',V(1,1,1),[.006,.012,.014]),null);
});

test('the tongs accommodate the cut, the whisk winds inside the wires and the wheel intersects the strip',()=>{
  const jaws=place('tongs');
  assert(jaws.dish.spread>0&&jaws.dish.spread<1);
  assert(Math.abs(jaws.at(V()).x)<1e-7);
  const cage=place('whisk');
  const center=cage.at(V());
  assert(center.distanceTo(cage.dish.axis)<1e-7);
  assert(center.y<-.016&&center.y>-.057);
  const wheel=place('pizza');
  const axle=V(0,.012-.05,0);
  assert(wheel.at(V(0,0,.0495)).distanceTo(axle)<.05);
  assert(wheel.at(V(0,0,-.0495)).distanceTo(axle)>.05);
});
