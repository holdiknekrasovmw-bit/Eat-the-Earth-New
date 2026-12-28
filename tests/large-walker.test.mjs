import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {Streetscape} from '../src/plan.js';
import {B} from '../src/earth-space.js';
import {homesteads} from '../src/homesteads.js';
import {placeLandscape,bendGeometry} from '../src/valley-curve.js';
import {walkingSurfaces} from '../src/walk-surface.js';
import {sphereWalk} from '../src/sphere-walk.js';
import {edibleGround} from '../src/ground.js';
import {prepareSurface} from '../src/ray-sections.js';
import {stride} from '../src/growth.js';
import {relocate} from '../src/unstuck.js';

function walk(scene,tags=[]){
  const map=new Streetscape(),camera=new T.PerspectiveCamera();
  const geo={height:()=>B,depth:(x,y)=>-y,flavor:()=>'vanilla'};
  const orbit=sphereWalk(map,geo,{});
  map.obstacles=walkingSurfaces(map,tags,[]);
  let ground;
  if(scene){
    scene.updateMatrixWorld(true);
    ground=edibleGround({scene,map,world:{geo},tags:[]});
    map.obstacles.landscape(ground);
  }
  function start(s,x,z,dx=0,dz=-1){
    camera.bodySize=map.bodySize=s;
    orbit.pose(camera,[x,orbit.eye(s),z,x+dx,orbit.eye(s),z+dz],true);
    return stride(s,1,false,true,false);
  }
  return {ground,camera,orbit,map,start};
}

test('sprinting and jumping into the actual merged farm meshes stops at each facade',()=>{
  const scene=new T.Group();
  homesteads(scene,{altitude:()=>1.08});
  for(const mesh of scene.children){
    bendGeometry(mesh.geometry);
    prepareSurface(mesh.geometry);
  }
  placeLandscape(scene);
  const {camera,orbit,start}=walk(scene);
  for(const [name,offset,wall] of [['Barn',16,8.6],['Silo',9,4.7]]){
    const {tag}=scene.children[0].landmarks.find(l=>l.tag.name===name);
    const p=V().setFromMatrixPosition(tag.frame);
    for(const s of [8.95,14,24])for(const jump of [false,true]){
      const speed=start(s,p.x+offset,p.z,-1,0);
      if(jump)assert(orbit.jump());
      for(let i=0;i<40;i++){
        orbit.step(1/30,false,0,-speed,false,true);
        assert(camera.position.x>p.x+wall,name+' crossed at '+s);
      }
      assert(camera.position.x<p.x+offset-1,name+' blocked the approach at '+s);
    }
  }
});

test('a cut in a valley wall passes a small player, keeps the solid edges, and closes on Undo',()=>{
  const scene=new T.Group();
  const mesh=new T.Mesh(new T.BoxGeometry(12,12,.2,4,4,1).translate(160,6,0),
    new T.MeshStandardMaterial({side:T.DoubleSide}));
  mesh.earthLayer='detail';
  scene.add(mesh);
  const {camera,orbit,ground,start}=walk(scene);
  function cross(s=1,x=160){
    const speed=start(s,x,6);
    for(let i=0;i<75;i++)orbit.step(1/30,false,0,-speed,false,true);
    return camera.position.z;
  }
  const stop=cross();
  assert(stop>.29&&stop<.32);
  const cut=ground.take({x:160,y:1,z:.1,key:'vanilla',entry:V(0,0,1)},173,V(0,1,0),
    {body:21,biteScale:47,press:.85,plunge:1.2});
  scene.updateMatrixWorld(true);
  assert(cross()<-1);
  assert(cross(1,164)>.29);
  assert(cross(8.95)>.6);
  cut.undo();
  cut.release();
  assert.equal(cross(),stop);
});

test('Unstuck avoids the entire footprint of a valley building taller than the player',()=>{
  const scene=new T.Group(),shed=new T.Mesh(new T.BoxGeometry(20,15,20).translate(160,7.5,0));
  shed.earthLayer='detail';
  scene.add(shed);
  const game=walk(scene);
  game.start(8.95,160,0);
  assert(relocate({...game,ratio:.1}));
  const {x,z}=game.camera.position;
  assert(Math.max(Math.abs(x-160),Math.abs(z))>10);
});

function town(h,d){
  const mesh=new T.Mesh(new T.BoxGeometry(6,h,d).translate(0,h/2,0));
  const tag={kind:'house',blocks:[[-3,-d/2,3,d/2]],regions:[
    {mesh,slot:0,start:0,end:mesh.geometry.index.count}
  ]};
  const walker=walk(null,[tag]);
  walker.start(8.95,0,6);
  return walker;
}

test('growing within one substep of a thin wall allows retreat without tunnelling',()=>{
  const {map}=town(3,.02),p=V(.1,8.95,.08);
  map.move(p,0,-2);
  assert(Math.abs(p.z-.08)<1e-6);
  map.move(p,0,2);
  assert(p.z>2);
});

test('a large player steps onto low objects and can jump onto a higher roof',()=>{
  for(const [height,jump] of [[1.5,false],[3,false],[3,true]]){
    const {camera,orbit}=town(height,6);
    if(jump)assert(orbit.jump());
    for(let i=0;i<48;i++)orbit.step(1/30,false,0,i<14?-16:0,false,false);
    assert(orbit.supported);
    if(!jump&&height===3){
      assert(camera.position.z>3.5);
      assert(Math.abs(orbit.ground-B)<.001);
    }else{
      assert(Math.abs(camera.position.z)<2);
      assert(Math.abs(orbit.ground-B-height)<.001);
      const save=orbit.remember();
      orbit.recall(save);
      orbit.step(1/30,false,0,0,false,true);
      assert(Math.abs(orbit.ground-B-height)<.001);
    }
  }
});
