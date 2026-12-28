import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster} from 'three/webgpu';
import {toolById} from '../src/cutlery.js';
import {utensil} from '../src/flatware.js';
import {TAU,V} from '../src/lib.js';

test('the pizza wheel rolls in millimetres while its guard and cutting arc stay fixed',()=>{
  const tool=utensil();
  tool.scale.set(.394,.57,.443);
  tool.fit(toolById.pizza);
  tool.updateMatrixWorld(true);
  const wheel=tool.getObjectByName('Pizza wheel'),guard=tool.children[0].matrixWorld.clone();
  const axis=V(1,0,0),center=wheel.getWorldPosition(V()),point=V(),expected=V();
  const pos=wheel.geometry.attributes.position;
  const rest=pos.clone().applyMatrix4(wheel.matrixWorld);
  let radius=0;
  for(let i=0;i<rest.count;i++){
    point.fromBufferAttribute(rest,i).sub(center);
    radius=Math.max(radius,Math.hypot(point.y,point.z));
  }
  assert(Math.abs(radius-50)<.0001);
  const ray=new Raycaster(V(),axis);
  for(const [press,extra] of [[0,0],[.47,0],[1,.25*TAU],[1,1.63*TAU]]){
    tool.animate(press,0,extra);
    tool.updateMatrixWorld(true);
    assert(tool.children[0].matrixWorld.equals(guard));
    const angle=-(106*press/50+extra);
    for(let i=0;i<rest.count;i++){
      expected.fromBufferAttribute(rest,i).sub(center).applyAxisAngle(axis,angle).add(center);
      point.fromBufferAttribute(pos,i).applyMatrix4(wheel.matrixWorld);
      assert(point.distanceTo(expected)<.0001,'blade distorted as it turned');
    }
    for(const [k,row] of tool.rails.entries())for(const [i,p] of row.entries()){
      assert(tool.railPoint(point,k,i).equals(p));
      ray.ray.origin.copy(p).multiply(tool.scale).setX(-10);
      assert(ray.intersectObject(wheel).length,'a vent interrupted the contact arc');
    }
  }
  tool.fit(toolById.tongs);
  assert(wheel.matrixAutoUpdate,'the same mount must be free to pivot a jaw');
});
