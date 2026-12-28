import test from 'node:test';
import assert from 'node:assert/strict';
import {forkById} from '../src/cutlery.js';
import {utensil} from '../src/flatware.js';
import {whiskTurn} from '../src/whisk.js';
import {whiskCream} from '../src/whisk-cream.js';
import {V,TAU} from '../src/lib.js';

test('all four contact rails follow the turning whisk while the shank stays fixed',()=>{
  const tool=utensil(),axis=V(0,1,0),point=V();
  tool.fit(forkById.whisk);
  tool.updateMatrixWorld(true);
  const cage=tool.getObjectByName('Whisk wires'),shank=tool.children[0].matrix.clone();
  const vertices=cage.geometry.attributes.position;
  // Remember the actual wire vertex under each contact before the turn.
  const contacts=tool.rails.map(row=>row.map(p=>{
    for(let i=0;i<vertices.count;i++){
      point.fromBufferAttribute(vertices,i).add(cage.position);
      if(point.distanceTo(p)<.00005)return i;
    }
    assert.fail('Contact outside the wire');
  }));
  assert.deepEqual(contacts.map(row=>row.length),[13,13,13,13]);
  // The cage turns during insertion, then returns to the planned pose
  // at full purchase before the vortex adds its own angle.
  tool.animate(.125,0);
  assert(tool.railPoint(V(),0,0).distanceTo(tool.rails[0][0])>1);
  for(const angle of [0,.17*TAU,.5*TAU,.76*TAU,TAU]){
    tool.animate(1,0,angle);
    tool.updateMatrixWorld(true);
    assert(tool.children[0].matrix.equals(shank));
    for(const [k,row] of contacts.entries())for(const [i,index] of row.entries()){
      const expected=tool.rails[k][i].clone().sub(cage.position).applyAxisAngle(axis,angle).add(cage.position);
      const rail=tool.railPoint(V(),k,i);
      assert(rail.distanceTo(expected)<.00005);
      assert(point.fromBufferAttribute(vertices,index).applyMatrix4(cage.matrix).distanceTo(rail)<.00005);
    }
  }
});
test('a whisk stroke reverses and damps to rest without a full rotation',()=>{
  assert.equal(whiskTurn(0),0);
  const turn=Array.from({length:121},(_,i)=>whiskTurn(i/120));
  assert(Math.max(...turn)>.53&&Math.min(...turn)<-.27);
  assert(Math.abs(Math.min(...turn))<Math.max(...turn));
  for(let i=1;i<turn.length;i++){
    assert(Math.abs(turn[i])<Math.PI/3);
    assert(Math.abs(turn[i]-turn[i-1])<.2);
    if(i>48)assert(Math.abs(turn[i])<1e-8);
  }
});

test('one coating follows the moving head, clears on eating and reuses the original texture coordinates',()=>{
  const fork=utensil(),hand={fork,hasFood:true};
  fork.fit(forkById.whisk);fork.extension=.007;
  const frosting=whiskCream(hand);
  const scoop=key=>({seed:23,cradle:{folds:[1]},bit:{key},age:.29,sliceTime:0,chew:0});
  const target=()=>fork.getObjectByName('Frosting on the Whisk');
  frosting.update(null);assert.equal(target(),undefined);
  const first=scoop('velvet');
  fork.animate(1,0,.31);frosting.update(first);
  const coating=target(),g=coating.geometry;
  assert(coating.visible);
  const before=Array.from(g.attributes.uv.array),rest=Array.from(g.attributes.cakeRest.array);
  assert.equal(coating.material.recipe,'velvet');
  assert(coating.quaternion.equals(fork.getObjectByName('Whisk wires').quaternion));
  first.chew=.58;frosting.update(first);assert(!coating.visible);
  frosting.update(scoop('roll'));
  assert.equal(coating.material.recipe,'roll');assert(coating.visible);
  assert.notDeepEqual(Array.from(g.attributes.uv.array),before);
  frosting.update(scoop('matcha'));assert.equal(target(),coating);
  assert.deepEqual(Array.from(g.attributes.uv.array),before);
  assert.deepEqual(Array.from(g.attributes.cakeRest.array),rest);
  hand.hasFood=false;frosting.update(first);assert(!coating.visible);
});
