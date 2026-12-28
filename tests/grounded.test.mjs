import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {R,center,outward,radiusAt} from '../src/earth-space.js';
import {earth,journey} from '../src/journey.js';
import {posture,growth,bodyVolume,surfaceSize,heightFor,stride} from '../src/growth.js';
import {inReach,stanceAt} from '../src/reach.js';
import {biteSize} from '../src/growth.js';
import {scoopRadius} from '../src/portions.js';
import {shape} from '../src/transfer.js';
import {spoon} from '../src/tear.js';
import {sphereWalk} from '../src/sphere-walk.js';
import {Streetscape} from '../src/plan.js';
import {walkingSurfaces} from '../src/walk-surface.js';

test('walking against a rotated, mirrored wall stops at the world-space body radius',()=>{
  const mesh=new T.Mesh(new T.BoxGeometry(1,1,1,8,10,20));
  mesh.position.set(2,2,1);
  mesh.scale.set(-.4,4,7);
  const tag={kind:'house',blocks:[[-2,-3,6,5]],regions:[
    {mesh,slot:0,start:0,end:mesh.geometry.index.count}
  ]};
  const map={bodySize:1,floor:()=>0},move=walkingSurfaces(map,[tag],[]);
  for(const angle of [0,.61,-1.23])for(const size of [1,5.36]){
    map.bodySize=size;
    mesh.rotation.y=angle;mesh.updateMatrixWorld();
    const n=V(1,0,0).applyQuaternion(mesh.quaternion);
    const stop=.2+.201*Math.min(2.35,size);
    const eye=mesh.position.clone().addScaledVector(n,stop+.15);
    const [x,z]=move(eye.x-.25*n.x,eye.z-.25*n.z,eye);
    assert(Math.abs(x-2-stop*n.x)<1e-7);
    assert(Math.abs(z-1-stop*n.z)<1e-7);
  }
});

test('a moving mirrored rail switches between shin and head clearance as it rises and falls',()=>{
  const mesh=new T.Mesh(new T.BoxGeometry(.5,2,.1,16,32,8));
  mesh.rotation.z=Math.PI/2;mesh.scale.y=-1;
  const tag={kind:'fence',blocks:[[-1,-.05,1,.05]],regions:[
    {mesh,slot:0,start:0,end:mesh.geometry.index.count}
  ]};
  const map={bodySize:1,floor:()=>0},move=walkingSurfaces(map,[tag],[]);
  for(const [y,clearance] of [[.65,.061],[1.55,.201],[.65,.061]]){
    mesh.position.y=y;mesh.updateMatrixWorld();
    const eye=V(.1,1.61,.45);
    for(let j=0;j<16;j++)[eye.x,eye.z]=move(eye.x,eye.z-.035,eye);
    assert(Math.abs(eye.z-.05-clearance)<1e-7);
  }
});

test('a pine settling over a grown player yields at the needles and still stops them at the cut trunk',()=>{
  for(const loose of [false,true])for(const size of [1,6.8]){
    const root=new T.Group(),map={bodySize:size,floor:()=>0};
    function strip(x,width){
      const m=new T.Mesh(new T.BoxGeometry(width,4,2).translate(x,2,0));
      root.add(m);
      return m;
    }
    const trunk=strip(0,.4);
    trunk.material.userData.trunk=true;
    strip(.93,.01);
    if(loose)strip(.9,.077).material.filling=true;
    root.updateMatrixWorld();
    const regions=root.children.map(mesh=>({mesh,slot:0,start:0,end:mesh.geometry.index.count}));
    const tag={kind:'tree',type:'pine',h:10,frame:root.matrixWorld,blocks:[[0,0,.2]],regions};
    const rigs=loose?[{tag,root,group:[{root}]}]:[];
    if(loose)tag.rigs=rigs;
    const move=walkingSurfaces(map,[tag],rigs),eye=V();
    function walk(){
      eye.set(1.8,size===1?1.5:3.2,.01);
      for(let i=0;i<50;i++)[eye.x,eye.z]=move(eye.x-.045,eye.z,eye);
      if(size===1)assert(eye.x>1.13&&eye.x<1.15);
      else assert(Math.abs(eye.x-.2-.201*2.35)<.00001);
    }
    walk();
    if(loose){
      trunk.material.userData.trunk=false;
      trunk.material.filling=true;
      walk();
    }
  }
});

const cap=heightFor(earth.goal*1e6);
function rig(s=cap){
  const camera=new T.PerspectiveCamera(76,16/9,.1,R*2.5),map=new Streetscape(earth);
  camera.bodySize=map.bodySize=s;
  const geo={height:()=>R},walk=sphereWalk(map,geo,{});
  walk.pose(camera,[0,1,1,0,0,0]);walk.locate(-66,5);
  return {camera,walk};
}

test('planet-scale scoops move to a nearby rim instead of dropping into the crater',()=>{
  const {walk,camera}=rig(2100000),up=camera.footing.up.clone();
  walk.bind({support:n=>n.dot(up)>.999?R*.51:R,edge:()=>null});
  walk.afterBite(.08,true);
  assert(walk.settling);
  for(let i=0;i<100;i++){
    walk.step(1/50,false,0,0,false,false);
    assert(!walk.falling);
    assert(walk.ground>R*.99);
  }
  assert(walk.supported&&camera.footing.up.dot(up)<.999);
});

test('undo restores automatic pitch while a player turn or step always wins',()=>{
  for(const action of ['wait','turn','step']){
    const {walk,camera}=rig(2);
    const mark=walk.sight();
    walk.focus(camera.position.clone().addScaledVector(camera.footing.back,-.22)
      .addScaledVector(camera.footing.up,-.43));
    camera.bodySize=2.2;walk.scale(2.2);
    assert(Math.abs(walk.pitch-mark.pitch)>.01);
    if(action==='turn')walk.look(.001,.0001);
    if(action==='step')walk.step(.016,false,0,-3,false,true);
    const desired=action==='wait'?mark.pitch:walk.pitch;
    walk.sync(0,mark);
    camera.bodySize=2;walk.scale(2);
    assert.equal(walk.pitch,desired);
  }
});

test('the horizon and reachable ground stay in the first-person view',()=>{
  const planet=new T.Sphere(center,R);
  for(const s of [.23*R,.26*R,.32*R,.375*R,.425*R,.49*R,cap]){
    const {camera,walk}=rig(s);
    assert.ok(radiusAt(camera.position)<1.116*R);
    const ray=new T.Raycaster();
    const touch=(x,y)=>{
      ray.setFromCamera({x,y},camera);
      return ray.ray.intersectSphere(planet,V());
    };
    assert.ok(!touch(0,.94));
    assert.ok(inReach(camera,touch(0,0)));
    for(const x of [-.99,-.5,0,.5,.99])assert.ok(touch(x,-.99));
    walk.look(0,2);
    for(let i=0;i<24;i++)walk.step(.03,false,0,0,false,false);
    assert.ok(touch(0,0)&&inReach(camera,touch(0,0)));
    for(const x of [-.965,.965])for(const y of [-.965,.965])assert.ok(touch(x,y));
  }
  const lap=Math.PI*2*R/stride(cap,1,false,false,false);
  assert.ok(lap>35&&lap<45);
});

test('a forward cut preserves the stance and a downward one opens underfoot',()=>{
  const planet=new T.Sphere(center,R),ray=new T.Raycaster();
  for(const s of [3750,4350,5100,5800,50000,150000,.31*R,.36*R,.425*R,.48*R,cap])for(const bonus of [1,1.32]){
    const {camera,walk}=rig(s);
    const {back,up,right}=camera.footing;
    const scale=biteSize(s)*bonus,r=scoopRadius*scale;
    for(const downward of [false,true]){
      if(downward){
        walk.look(0,2);
        for(let i=0;i<30;i++)walk.step(.025,false,0,0,false,false);
      }
      ray.setFromCamera({x:0,y:0},camera);
      const p=ray.ray.intersectSphere(planet,V()),tangent=outward(p);
      const stance=stanceAt(camera,p,r);
      const floor=up.clone().multiplyScalar(R).add(center);
      assert.ok(inReach(camera,p));
      if(downward)assert.equal(stance,null);
      const drive={stance,body:s,unit:s,biteScale:scale,held:true,extraDepth:.32};
      for(const seed of [17,441,30491,2021007]){
        const a=spoon(p,tangent,back,r,seed,true,1,drive,'blueberry');
        const b=shape(JSON.parse(JSON.stringify(a.params)));
        const d=v=>a.distance(v.x,v.y,v.z);
        assert.ok(d(p)<0);
        assert.ok(Math.abs(d(floor)-b.distance(floor.x,floor.y,floor.z))<1e-5);
        if(downward)assert.ok(d(floor)<0);
        else{
          assert.ok(d(floor)>0);
          for(const side of [-1,1]){
            const foot=up.clone().multiplyScalar(R).addScaledVector(back,.43*walk.height)
              .addScaledVector(right,.15*side*walk.height).setLength(R).add(center);
            assert.ok(d(foot)>0);
          }
        }
      }
    }
  }
});

test('walking stops at a hole and a lost foothold is replaced without aiming the camera',()=>{
  const {camera,walk}=rig(),feet=camera.footing;
  const start=feet.up.clone(),forward=feet.back.clone().negate();
  const pitch=walk.pitch;
  let opened=false;
  const edge=start.clone().addScaledVector(forward,-.27).normalize();
  const support=n=>n.dot(forward)<(opened?-.23:.078)?R:0;
  walk.bind({support,edge:()=>edge});
  for(let i=0;i<110;i++){
    walk.step(1/50,false,0,-stride(cap,1,false,false,false),false,false);
    assert.ok(support(feet.up)>0);
  }
  assert.ok(feet.up.dot(forward)>.069);
  opened=true;walk.afterBite(.975,false);
  assert.ok(walk.settling);
  walk.look(.124,-.135);
  assert.ok(walk.settling);
  for(let i=0;i<90;i++)walk.step(1/50,false,0,0,false,false);
  assert.ok(walk.supported&&!walk.settling);
  assert.ok(outward(camera.position).distanceTo(edge)<1e-7);
  assert.ok(Math.abs(walk.pitch-(pitch+.135))<1e-8);
  const before=camera.position.clone();
  walk.afterBite(.998,false);
  for(let i=0;i<60;i++)walk.step(1/50,false,0,0,false,false);
  assert.ok(camera.position.distanceTo(before)<.001);
});

test('old planet saves keep their cake, viewpoint and upgrade credit',()=>{
  const original={version:1,here:{events:[{key:'forest',sweet:'acorn',n:1}],size:52108.3,
    ratio:.313,cal:224,volume:934,picks:['quick','stride'],
    view:[0,0,0,1,-1.37,0,0,0,0,1,12000,15163,76]}};
  let raw=JSON.stringify(original);
  globalThis.localStorage={getItem:()=>raw,setItem:(key,str)=>{raw=str}};
  try{
    const state=journey(new URLSearchParams()),s=state.here.size;
    assert.equal(s,surfaceSize(original.here.size));
    assert.deepEqual(state.here.events,[{key:'forest',n:1}]);
    assert(!state.extras.found);
    assert.deepEqual(state.here.picks,['quick','quick','stride','stride']);
    assert.equal(state.here.view[11],s*posture(s,false,-1.37));
    assert.ok(state.here.view[11]<R*.12);
    assert.ok(growth(earth,s,bodyVolume(s)*.08)>s);
    state.save();
    assert.equal(JSON.parse(raw).version,4);
    assert.equal(journey(new URLSearchParams()).here.size,s);
  }finally{delete globalThis.localStorage}
});
