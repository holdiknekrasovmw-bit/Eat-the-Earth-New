import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Quaternion,Mesh,BoxGeometry} from 'three/webgpu';
import {walkUnit} from '../src/dimensions.js';
import {walkingSurfaces} from '../src/walk-surface.js';
import {V} from '../src/lib.js';
import {B} from '../src/earth-space.js';
import {absorbed} from '../src/growth.js';
import {inReach} from '../src/reach.js';
import {Streetscape} from '../src/plan.js';
import {sphereWalk} from '../src/sphere-walk.js';
import {lookAround} from '../src/walk.js';

const close=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);
function street(s=1,pitch=-.26,low=false){
  const map=new Streetscape({start:s}),camera=new PerspectiveCamera(67,1.6,.01,500);
  camera.bodySize=s;
  const orbit=sphereWalk(map,{height:()=>B},{});
  orbit.pose(camera,[0,1.4,0,0,1.4,-1]);
  orbit.land(new Quaternion(),pitch,low);
  return {map,camera,orbit};
}

test('a close bite raises the eyes without a dip or reticle drift at any frame rate',()=>{
  // The 14.5 cm fence bite used to lower the player by 6 cm at 30 fps.
  for(const [s,gain,pitch,d] of [[1,.017503,-.26,.145],[1,.018121,-.26,.093],
    [1.4,.02067,-.35,.2],[2,.003979,-.26,.115],[6,.102,-.48,.06],[15,.255,-.68,.06]]){
    for(const hz of [16,30,60,144])for(const low of [false,true]){
      const {camera,orbit,map}=street(s,pitch,low);
      const target=camera.localToWorld(V(0,0,-d*s));
      const start=orbit.height;
      orbit.focus(target);
      orbit.afterBite(0);
      const saved=orbit.remember(s+gain);
      for(let i=1;i<=hz;i++){
        const last=camera.position.y,t=i/hz/.402;
        camera.bodySize=map.bodySize=s+gain*absorbed(t);
        orbit.scale(camera.bodySize);
        if(t>=1)orbit.focus(null);
        orbit.step(1/hz,false,0,0,low,false);
        assert.ok(camera.position.y>=last-1e-8);
        close(target.clone().project(camera).y,0);
        close(orbit.ground,B);
      }
      assert.ok(orbit.height>start);
      close(saved[4],orbit.pitch);
      close(saved[11],orbit.height);
      const end=camera.position.clone();
      orbit.recall(saved);
      close(end.distanceTo(camera.position),0);
    }
  }
});

test('looking up and down rotates in place, including on a restored save',()=>{
  for(const s of [1,1.7,4.1,6.33,20,6000])for(const low of [false,true]){
    const {orbit,camera}=street(s,-.6,low);
    for(const extra of [0,.18*s]){
      const pose=orbit.remember();
      pose[11]+=extra;
      orbit.recall(pose);
      const start=camera.position.clone();
      for(const pitch of [1.2,-.08,-.45,-1.54,.53,-.6]){
        orbit.look(0,orbit.pitch-pitch);
        for(let i=0;i<36;i++){
          orbit.step(1/30,false,0,0,low,false);
          close(camera.position.distanceTo(start),0);
          close(orbit.pitch,pitch);
        }
      }
    }
  }
});

test('a 3.5× player stands above the car, reaches the pavement and can crouch',()=>{
  const {camera,orbit}=street(3.5,0);
  close(orbit.height,3.53698828125);
  orbit.look(0,Math.PI/2);
  for(let i=0;i<45;i++)orbit.step(1/60,false,0,0,false,false);
  close(orbit.height,3.53698828125);
  assert(inReach(camera,V(0,0,0)));
  assert(!inReach(camera,V(0,0,-3)));
  for(let i=0;i<75;i++)orbit.step(1/60,false,0,0,true,false);
  assert(orbit.height<1.3);
  for(let i=0;i<75;i++)orbit.step(1/60,false,0,0,false,false);
  close(orbit.height,3.53698828125);
});

test('only walking moves the feet while cutting, carrying and turning',t=>{
  const {map,camera,orbit}=street();
  const element=()=>Object.assign(new EventTarget(),{classList:{remove(){}}});
  const doc=Object.assign(element(),{getElementById:element});
  const win=element();
  for(const [name,value] of Object.entries({document:doc,window:win,matchMedia:()=>({matches:false})})){
    const prior=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,value});
    t.after(()=>prior?Object.defineProperty(globalThis,name,prior):delete globalThis[name]);
  }
  const nav=lookAround(camera,element(),map,new URLSearchParams(),{orbit},
    {size:()=>1,here:{ratio:0},extras:{speed:1}});
  let braced=true,travelled=0;
  nav.bind({blocked:()=>false,braced:()=>braced,travel:()=>travelled++});
  const key=type=>win.dispatchEvent(Object.assign(new Event(type),{code:'KeyW'}));
  const initial=camera.position.clone();
  key('keydown');
  nav.step(.05);
  assert(camera.position.z<-.01);
  braced=false;
  for(let i=0;i<60;i++)nav.step(1/60);
  assert(camera.position.z< -1.4);
  assert.equal(travelled,61);
  key('keyup');
  for(let i=0;i<60;i++)nav.step(1/60);
  orbit.land(new Quaternion(),-.26);
  orbit.look(.25,.37);
  for(let i=0;i<60;i++)nav.step(1/60);
  close(camera.position.x,0);
  close(camera.position.z,0);
  close(orbit.height,orbit.eye(1));
  close(camera.position.y,initial.y);
  const lifted=camera.position.y;
  nav.grow(1.015);
  for(let i=0;i<60;i++){
    nav.step(1/60);
    assert.ok(camera.position.y>=lifted);
    close(orbit.pitch,-.63);
  }
});

test('jump arcs scale with stride, reject retriggers and save the landing instead of midair',()=>{
  for(const s of [1,3.86,140,42000])for(const quiet of [false,true])for(const hz of [25,50,100]){
    const {orbit,camera}=street(s);
    assert(orbit.jump());
    for(let i=0;i<.32*hz;i++)orbit.step(1/hz,false,0,0,false,quiet);
    assert(!orbit.supported&&!orbit.jump());
    close(orbit.ground-B,.5952*walkUnit(s));
    close(orbit.remember()[10],B);
    orbit.look(.23,-.12);
    camera.bodySize=s*1.012;
    for(let i=0;i<.32*hz+1;i++)orbit.step(1/hz,false,0,0,false,quiet);
    assert(orbit.supported&&!orbit.jumping);
    close(orbit.ground,B);
    close(orbit.height,orbit.eye(camera.bodySize));
    assert(orbit.jump());
  }
});

test('the head stops below a ceiling, shoes land on props and fall after eating the support',()=>{
  const {map,orbit}=street();
  const slab=new Mesh(new BoxGeometry(2,.2,2));
  const setY=y=>{slab.position.y=y;slab.updateMatrixWorld()};
  const region={mesh:slab,slot:0,start:0,end:slab.geometry.index.count};
  map.obstacles=walkingSurfaces(map,[{kind:'house',blocks:[[-1,-1,1,1]],regions:[region]}],[]);
  const frames=n=>{for(let i=0;i<n;i++)orbit.step(1/60,false,0,0,false,false)};
  setY(orbit.height+.4);
  assert(orbit.jump());
  frames(6);
  assert(orbit.ground-B>.1&&orbit.ground-B<.21);
  frames(50);
  close(orbit.ground,B);
  setY(-2);
  assert(orbit.jump());
  frames(18);
  setY(.25);
  frames(36);
  close(orbit.ground,B+.35);
  assert(orbit.supported);
  orbit.recall(orbit.remember());
  frames(2);
  close(orbit.ground,B+.35);
  setY(-2);
  orbit.afterBite(0);
  frames(2);
  assert(orbit.falling);
  frames(45);
  close(orbit.ground,B);
  assert(orbit.supported);
});

test('a small dent fits between the heels and losing both supports still lowers the player',()=>{
  const {map,orbit}=street();
  let size=.045;
  map.drop=(x,z)=>Math.hypot(x,z)<size ? .11 : 0;
  const advance=()=>{
    orbit.afterBite(0);
    for(let i=0;i<60;i++)orbit.step(1/60,false,0,0,false,false);
  };
  advance();
  close(orbit.ground,B);
  size=.55;
  advance();
  close(orbit.ground,B-.11);
  for(let i=0;i<20;i++)orbit.step(.02,false,0,1.7,false,true);
  close(orbit.ground,B);
});
