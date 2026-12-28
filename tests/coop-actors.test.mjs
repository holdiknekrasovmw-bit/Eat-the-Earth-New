import test from 'node:test';
import assert from 'node:assert/strict';
import {Scene,PerspectiveCamera,Vector3,BoxGeometry,Mesh,Group} from 'three/webgpu';
import {coPlayers} from '../src/coop-actors.js';
import {sphereWalk} from '../src/sphere-walk.js';
import {views} from '../src/camera.js';
import {journey} from '../src/journey.js';
import {atCoordinates,B,center} from '../src/earth-space.js';
import {timings} from '../src/gesture.js';
import {neighborFor,neighbors} from '../src/neighbors.js';
import {locomotion,motion} from '../src/neighbor-motion.js';

function player(view,onCue){
  const scene=new Scene(),camera=new PerspectiveCamera(58,1.6,.04,1800);
  camera.bodySize=1;
  const map={halfX:60,halfZ:90,footing:()=>0,floor:()=>0,move(p,x,z){p.x+=x;p.z+=z}};
  const orbit=sphereWalk(map,{height:()=>B},{still:false});
  orbit.pose(camera,view);
  const level={scene,camera,world:{orbit},nav:{kneeling:false},game:{},
    route:journey(new URLSearchParams('nosave'))};
  return {...level,orbit,cast:coPlayers(level,onCue)};
}

test('co-op transmits validated compact poses without touching a save',()=>{
  const a=player(views[0]),before=JSON.stringify(a.route.here);
  const p=JSON.parse(JSON.stringify(a.cast.packet()));
  assert.equal(p.id,'hal');assert.equal(p.tool,'dessert');
  assert.equal(p.bite,null);
  assert(new Vector3(p.x,p.y,p.z).distanceTo(new Vector3(1.977,0,12.008))<.0001);
  for(const invalid of [null,{}, {...p,frame:[0,0,0,0]}, {...p,tool:'toString'},
    {...p,z:Infinity}, {...p,clearance:-3}, {...p,frame:Array(4)}, {...p,size:-1}, {...p,id:'unknown'}, {...p,bite:{k:1,u:2}}]){
    assert.equal(a.cast.receive('other',invalid),false);
  }
  // A shallow slice sitting on the right tines. Measure the shape once,
  // and keep it stable even after the parent detaches on swallowing.
  const root=new Group(),carrier=new Group(),food=new Mesh(new BoxGeometry(.064,.04,.01));
  root.add(food);root.position.x=.011;carrier.add(root);
  a.game.active={point:new Vector3(2,.85,11.75),bit:{root,volume:60,key:'velvet'},
    body:1,age:.63,sliceTime:timings.slice,chew:0,aim:true};
  const portion=a.cast.packet();
  const [width,rise,length,side]=portion.bite.form;
  assert(width>rise&&length>rise&&side>0);
  root.removeFromParent();
  assert.deepEqual(a.cast.packet().bite.form,portion.bite.form);
  assert(!a.cast.receive('a',{...portion,bite:{...portion.bite,form:0}}));
  food.geometry.dispose();food.material.dispose();
  for(const id of ['a','b','c'])assert(a.cast.receive(id,p));
  assert.equal(a.cast.receive('a',p),false,'duplicate packet');
  assert.equal(a.cast.receive('fourth guest',p),false);
  a.cast.step(1/60);
  const group=a.scene.getObjectByName('Co-op players');
  assert(!group.children.some(o=>o.visible),'another avatar obscured the local camera');
  a.cast.remove('a');assert(a.cast.receive('d',p));
  assert.equal(JSON.stringify(a.route.here),before);
  a.cast.dispose();
  assert.equal(group.parent,null);
});

test('sprinting has a flight phase and a stable foot on every landing',()=>{
  for(const c of neighbors){
    const m=motion[c.id],waist=new Group();
    const limbs=[-1,1].map(side=>({side,foot:new Group(),hip:new Vector3()}));
    const pose=locomotion(c,waist,limbs);
    const spread=2.08;
    let airborne=0;
    for(let i=0;i<=320;i++){
      const data=pose(i/(160*m.pace),1,null,0,0,0,spread);
      assert(Math.abs(waist.position.y-c.waist)<82,'hips buckled on a sprint');
      if(limbs.every(l=>l.groundClearance>2))airborne++;
      for(const l of limbs){
        assert(l.groundClearance>-.001,'shoe under the road');
        l.high=Math.max(l.high||0,l.groundClearance);
        if(!l.planted||l.roll){l.contact=null;continue}
        const z=l.foot.position.z+data.travel;
        if(l.contact!=null){
          assert(Math.abs(l.contact-z)<.001,'slipping sole');
          l.flat=(l.flat||0)+1;
        }
        l.contact=z;
      }
    }
    assert(airborne>10,'long sprint never left the ground');
    for(const l of limbs)assert(l.flat>25&&l.high>70,c.id+' did not land and push off');
  }
});

test('remote metal seats in walls, a hood and the road through uneven packet intervals',()=>{
  const dt=1/60;
  for(const [name,id,y,z,low,wall]of [
    ['wall','hal',1.415,.245,false,true],['high wall','dot',1.59,.241,false,true],
    ['car hood','nia',.854,.249,false,false],['road','mack',0,.126,true,false]
  ]){
    let released=false;
    const local=player(views[1],e=>{if(e.type==='tear')released=true});
    const guest=player([0,low?.512:wall?1.459:1.149,0,0,y,z]);
    const point=new Vector3(0,y,z),normal=wall?new Vector3(0,0,-1):new Vector3(0,1,0);
    guest.route.here.character=id;guest.nav.kneeling=low;
    guest.game.clearance=guest.camera.position.distanceTo(point);
    const b={body:1,point,normal,sliceTime:timings.slice,bit:{key:'velvet',volume:40}};
    const end=new Vector3(),tip=new Vector3(),prior=new Vector3(),speed=new Vector3(),delta=new Vector3();
    let count=0,jump=0;
    for(let i=-40;i<=84;i++){
      if(!i)guest.game.active=b;
      b.age=Math.max(0,i*dt);b.chew=Math.max(0,b.age-timings.ready);b.aim=b.age>=b.sliceTime;
      guest.cast.step(dt);
      // Alternate four and six frames per packet at a 60 Hz render rate.
      if((i+40)%10===0||(i+40)%10===4)assert(local.cast.receive('guest',guest.cast.packet()));
      local.cast.step(dt);
      const {tool}=local.cast.peerFor('guest').actor,{fork}=tool;
      fork.updateWorldMatrix(true,false);
      let gap=Infinity;tip.set(0,0,0);
      for(let j=0;j<fork.rails.length;j++){
        fork.railPoint(end,j,10).applyMatrix4(fork.matrixWorld).sub(point);
        gap=Math.min(gap,end.dot(normal));tip.add(end);
      }
      tip.divideScalar(fork.rails.length);
      if(wall&&i===-1)assert(gap>.005,name+' intersects the idle fork');
      if(released){
        released=false;count++;
        assert(tool.bite.visible);
        assert(gap<0&&gap>-.038&&tip.length()<.024,name+' missed by '+tip.length());
      }
      delta.subVectors(tip,prior);
      if(i>=58&&i<74)jump=Math.max(jump,delta.distanceTo(speed));
      prior.copy(tip);speed.copy(delta);
    }
    assert.equal(count,1);
    assert(jump<.019,name+' jumped between the lift and bite: '+jump);
    guest.cast.dispose();local.cast.dispose();
  }
});

test('a networked neighbor walks between samples, takes a real bite and leaves cleanly',()=>{
  const cues=[];
  const local=player(views[1],e=>cues.push(e)),guest=player(views[0]);
  guest.route.here.character='nia';
  const group=local.scene.getObjectByName('Co-op players');
  const dt=1/60;
  const update=i=>{
    guest.cast.step(dt);
    if(i%4===0)assert(local.cast.receive('test',JSON.parse(JSON.stringify(guest.cast.packet()))));
    local.cast.step(dt);
  };
  update(0);
  const [body]=group.children;
  assert.equal(body.name,'Nia');
  const start=body.position.clone(),prev=body.position.clone();
  let moved=0;
  for(let i=1;i<=48;i++){
    guest.orbit.step(dt,false,0,-1.45,false,false);
    update(i);
    const distance=body.position.distanceTo(prev);
    assert(distance<.042,'walk jumped when a network pose arrived');
    if(distance>.002)moved++;
    prev.copy(body.position);
  }
  assert(moved>32&&start.distanceTo(body.position)>.83);
  assert.equal(body.userData.peerId,'test');
  // A crouched cut directly in the street. The cake must stay on the
  // same fork from release until the tines meet the opening in the face.
  guest.nav.kneeling=true;
  guest.orbit.pose(guest.camera,[.1,.512,20.45,.1,0,20.7]);
  const face=body.getObjectByName('Face'),head=face.parent;
  const piece=body.getObjectByName('Forkful').parent,tip=piece.parent;
  for(let i=0;i<32;i++)update(i);
  assert(head.position.y<1250,'knees did not bend');
  const b=guest.game.active={body:1,point:new Vector3(.1,0,20.7),sliceTime:timings.slice,
    bit:{key:'lemon',volume:110},age:0,chew:0};
  // A friend reserved the same spot just before the cut. Recover from
  // a fully crouched lean without a jump or an unearned forkful.
  let jump=0;
  const tipAt=tip.getWorldPosition(new Vector3());
  for(let i=0;i<57;i++){
    if(i===25)guest.game.active=null;
    b.age=i*dt;
    update(i);
    const next=tip.getWorldPosition(new Vector3());
    if(i>=25)jump=Math.max(jump,next.distanceTo(tipAt));
    tipAt.copy(next);
    assert(!piece.visible);
  }
  assert(jump<.111,'the fork jumped back when a reach was canceled');
  assert(!cues.some(e=>e.type!=='contact'),'aborted grip triggered bite effects');
  cues.length=0;
  b.serial=27;b.normal=new Vector3(0,1,0);
  guest.game.active=b;
  let strikes=0,nearest=10,nearMouth=10,prior=false;
  for(let i=0;i<140;i++){
    b.age=i*dt;b.chew=Math.max(0,b.age-timings.ready);
    b.aim=b.age>=b.sliceTime;
    if(b.chew>=timings.return)guest.game.active=null;
    update(i);
    const edge=tip.getWorldPosition(new Vector3());
    nearest=Math.min(nearest,edge.distanceTo(b.point));
    if(piece.visible){
      if(!prior){
        strikes++;
        assert(piece.scale.x>.6,'the cake grew from nothing after release');
      }
      const mouth=head.localToWorld(new Vector3(...neighborFor('nia').mouth));
      nearMouth=Math.min(nearMouth,edge.distanceTo(mouth));
      assert(b.aim,'cake appeared before the cut');
    }
    prior=piece.visible;
  }
  assert(nearest<.036,'working edge missed the intended cut');
  assert(nearMouth<.006,'cake never reached the mouth');
  assert.equal(strikes,1);assert(!piece.visible);
  assert.deepEqual(cues.map(e=>e.type),['contact','tear','crunch']);
  for(const event of cues){
    assert.equal(event.id,'test');assert.equal(event.serial,27);
    assert.equal(event.key,'lemon');assert.equal(event.character,'nia');
    assert(event.normal.equals(b.normal));assert(Number.isFinite(event.distance));
  }
  assert(cues[1].point.distanceTo(b.point)<.001);
  assert(cues[2].point.distanceTo(b.point)>.2,'crunch sound came from the road');
  const crumbs=body.getObjectByName('Loose sponge');
  assert(crumbs&&!crumbs.visible,'particles outlived the release');
  let recycled=0;
  crumbs.geometry.addEventListener('dispose',()=>recycled++);
  assert.equal(local.route.score.bites,0,'a pose credited an unconfirmed bite');
  // Transport the player over the pole. The rig's up must follow the
  // tangent frame even when the observer stands on another continent.
  guest.camera.bodySize=240000;
  guest.orbit.land(atCoordinates(175,89.8),-.49);
  guest.nav.kneeling=false;
  for(let i=0;i<12;i++)update(i);
  const up=new Vector3(0,1,0).applyQuaternion(body.quaternion);
  assert(up.dot(guest.camera.footing.up)>.999999);
  assert(body.scale.x>35000);
  assert(Math.abs(body.position.distanceTo(center)-B)<.01*body.scale.x);
  // A giant's walking unit is shorter than the size shown on the HUD.
  // A player standing at the neighboring spawn must remain visible.
  guest.camera.bodySize=local.camera.bodySize=2200000;
  const heading=atCoordinates(-90,42);
  guest.orbit.land(heading,-.48);local.orbit.land(heading,-.48);
  local.orbit.joinBeside(1,0);
  for(let i=0;i<16;i++)update(i);
  assert(body.visible,'camera proximity hid a neighboring giant');
  let disposed=0;
  face.geometry.addEventListener('dispose',()=>disposed++);
  local.cast.remove('test');
  assert.equal(group.children.length,0);assert.equal(disposed,1);assert.equal(recycled,1);
  guest.cast.dispose();local.cast.dispose();
  assert.equal(disposed,1);
});
