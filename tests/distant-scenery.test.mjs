import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,PerspectiveCamera,Sphere,Vector3} from 'three/webgpu';
import {distantScenery} from '../src/distant-scenery.js';

function scene(){
  const camera=new PerspectiveCamera(76,2,.1,1e5);
  camera.position.z=27000;
  camera.bodySize=881;
  const world={street:new Group(),landscape:new Group()};
  const detail=new Group(),terrain=new Group(),disabled=new Group();
  disabled.visible=false;
  disabled.earthLayer=detail.earthLayer='detail';
  world.landscape.add(detail,terrain,disabled);
  const car={root:new Group(),skin:new Group()},house={root:new Group()},nearby={root:new Group()};
  nearby.root.position.z=26980;
  const root=new Group();
  const cut=(z,r)=>{
    const patch=new Group();
    patch.extent=new Sphere(new Vector3(0,0,z),r);
    root.add(patch);
    return patch;
  };
  const tiny=cut(12,.5),local=cut(26999,.5),large=cut(0,250),eaten=cut(0,.3);
  eaten.visible=false;
  const view=distantScenery(world,{root,physics:{rigs:[car,house,nearby]}});
  return {view,camera,far:[world.street,detail,car.skin,house.root,tiny],
    keep:[terrain,local,large,nearby.root,car.root],off:[disabled,eaten]};
}

test('distant detail hides only for drawing, even on a failed frame',()=>{
  const {view,camera,far,keep,off}=scene();
  assert.throws(()=>{
    try{
      view.begin(camera);
      for(const node of far)assert.equal(node.visible,false);
      for(const node of keep)assert.equal(node.visible,true);
      throw Error('draw failed');
    }finally{view.end()}
  },/draw failed/);
  for(const node of [...keep,...far])assert.equal(node.visible,true);
  for(const node of off)assert.equal(node.visible,false);
  camera.position.z=850;
  view.begin(camera);
  for(const node of far)assert.equal(node.visible,true);
  view.end();
});

test('respect normal player size and optical zoom when drawing the street',()=>{
  const {view,camera,far}=scene();
  camera.bodySize=1;
  view.begin(camera);
  for(const node of far)assert.equal(node.visible,true);
  view.end();
  camera.bodySize=881;
  camera.fov=20;
  camera.updateProjectionMatrix();
  view.begin(camera);
  assert.equal(far[0].visible,true);
  assert.equal(far[1].visible,true);
  view.end();
});
