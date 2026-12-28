import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {B,R} from '../src/earth-space.js';
import {Streetscape} from '../src/plan.js';
import {sphereWalk} from '../src/sphere-walk.js';
import {walkingSurfaces} from '../src/walk-surface.js';
import {relocate} from '../src/unstuck.js';

function setup(s=1){
  const camera=new T.PerspectiveCamera(70,1,.01,R*3),map=new Streetscape({start:s});
  camera.bodySize=s;
  const orbit=sphereWalk(map,{height:()=>B},{});
  orbit.pose(camera,[0,1.5,0,0,1.5,-1]);
  orbit.land(new T.Quaternion(),-.5);
  return {map,camera,orbit,ratio:.25};
}

test('unstuck avoids a trunk, a wall, a fresh hole and a low overhang',()=>{
  const game=setup(),{camera,map,orbit}=game;
  map.blocks.push([0,0,.69],[-4,-4,-.1,4]);
  map.drop=(x,z)=>z<-.1?2:0;
  const mesh=new T.Mesh(new T.BoxGeometry(2,.25,2));
  mesh.position.set(.5,1.15,1);
  mesh.updateMatrixWorld();
  map.obstacles=walkingSurfaces(map,[{kind:'house',blocks:[[0,0,.05,.05]],
    regions:[{mesh,slot:0,start:0,end:mesh.geometry.index.count}]}],[]);
  assert.equal(relocate(game),true);
  const {x,z}=camera.position;
  assert(x>1.5&&z>-.1&&Math.hypot(x,z)<5);
  assert.equal(orbit.supported,true);
  assert.equal(orbit.pitch,-.5);
  assert.equal(camera.bodySize,1);
  const saved=orbit.remember(),next=setup();
  next.orbit.recall(saved);
  assert(next.camera.position.distanceTo(camera.position)<1e-6);
});

test('recovery cancels a jump and keeps the view, crouch and body size',()=>{
  const state=setup(3.86),{camera,orbit}=state;
  orbit.look(1.7,.36);
  orbit.place(camera,true);
  const before=camera.quaternion.clone();
  assert(orbit.jump());
  orbit.step(.03,false,0,0,true,false);
  assert(orbit.jumping);
  assert(relocate({...state,kneeling:true}));
  assert(!orbit.jumping&&orbit.supported);
  assert(before.angleTo(camera.quaternion)<1e-5);
  assert.equal(orbit.height,orbit.eye(3.86,true));
  assert.equal(camera.bodySize,3.86);
});

test('no landing or a finished game leaves the player in place',()=>{
  const game=setup(),before=game.orbit.remember();
  game.map.blocks.push([-50,-50,50,50]);
  assert.equal(relocate(game),false);
  assert.deepEqual(game.orbit.remember(),before);
  game.map.blocks[0].off=true;
  assert.equal(relocate({...game,ratio:1}),false);
  assert.deepEqual(game.orbit.remember(),before);
  assert.equal(relocate(game),true);
});

test('giant recovery checks the remaining planet and transports the sky with the player',()=>{
  const game=setup(5e6),{camera,orbit}=game;
  orbit.locate(135,42,.8,-.73);
  const from=camera.footing.up.clone(),edge=from.clone().negate();
  orbit.bind({support:n=>n.dot(edge)>.999?R:0,edge:()=>edge});
  assert(relocate({...game,ratio:.998}));
  assert(edge.dot(camera.footing.up)>.999);
  assert.equal(orbit.ground,R);
  assert.equal(orbit.pitch,-.73);
  assert(new T.Vector3(0,1,0).applyQuaternion(orbit.sky).dot(edge)>.999);
});
