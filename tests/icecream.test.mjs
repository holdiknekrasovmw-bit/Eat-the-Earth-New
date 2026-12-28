import test from 'node:test';
import assert from 'node:assert/strict';
import {V} from '../src/lib.js';
import {utensil,metalSurface} from '../src/flatware.js';
import {toolById} from '../src/cutlery.js';

test('the disher sweeps the inside of the fixed cup as its lever closes',()=>{
  const tool=utensil();
  tool.fit(toolById.icecream);
  const cup=metalSurface(tool.children[0].geometry);
  const blade=tool.getObjectByName('Disher blade'),lever=tool.getObjectByName('Squeeze lever');
  const p=blade.geometry.attributes.position,v=V();
  const depth=(blade.position.z-cup(0,blade.position.y).height)*.443;
  assert(depth>50,'a deep hemispherical cup');
  function pose(release){
    tool.animate(1,release);
    tool.updateMatrixWorld(true);
    for(const [k,row] of tool.rails.entries())for(const [j,point] of row.entries()){
      assert(tool.railPoint(v,k,j).equals(point));
      assert(Math.abs(cup(v.x,v.y).height-v.z)*.443<.35,'contact follows the steel');
    }
    let count=0,x=0;
    for(let i=0;i<p.count;i++){
      v.fromBufferAttribute(p,i).applyMatrix4(blade.matrix);
      // Leave out the drive shaft and the two bearings at the rim.
      if(Math.abs(v.y-blade.position.y)>70)continue;
      assert(v.z>cup(v.x,v.y).height,'blade clears the shell');
      count++;x+=v.x;
    }
    return {across:x/count,lever:lever.geometry.boundingBox.getCenter(v).applyMatrix4(lever.matrix).x};
  }
  const start=pose(0),half=pose(.5),end=pose(1);
  assert(start.across>60&&Math.abs(half.across)<15&&end.across< -60);
  assert(start.lever<half.lever&&half.lever<end.lever);
  assert.deepEqual(pose(0),start);
});
