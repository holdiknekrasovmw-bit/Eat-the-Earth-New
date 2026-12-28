import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {picnicKit} from '../src/birthday-props.js';
import {birthdayTable} from '../src/birthday-table.js';
import {TerrainPass} from '../src/terrain-view.js';

function census(root){
  let draws=0,triangles=0;
  root.traverseVisible(o=>{
    if(!o.isMesh)return;
    draws++;
    triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)*(o.count??1)/3;
  });
  return {draws,triangles};
}

test('constrained party batches the original decorations without losing triangles or movable props',t=>{
  for(const limited of [false,true]){
    const kit=picnicKit(limited),root=birthdayTable(new T.Group(),kit);
    t.after(()=>kit.dispose());
    const cloth=root.getObjectByName('Picnic gingham'),paper=root.getObjectByName('Paper confetti');
    const sliding=new T.Group();
    sliding.userData.live=true;
    root.add(sliding);
    const handle=kit.box(sliding,0x047d9d,0,0,0,1,1,1);
    const before=census(root);
    kit.pack(root);
    const after=census(root);
    assert.equal(after.triangles,before.triangles);
    assert.equal(cloth.parent,root);
    assert.equal(paper.parent,root);
    assert.equal(handle.parent,sliding);
    if(limited)assert(after.draws<before.draws/3);
    else assert.equal(before.draws,after.draws);
  }
});

test('only reuse a covered street after the first draw, at the correct resolution and inside the cabin',()=>{
  const pass=new TerrainPass(new T.Scene(),new T.PerspectiveCamera(),{});
  let width=844;
  const frame={renderer:{
    getDrawingBufferSize:size=>size.set(width,390),
    getRenderObjectFunction(){throw Error('draw street')}
  }};
  const draw=()=>pass.updateBefore(frame);
  pass.setSize(width,390);
  pass.coveredByCabin=true;
  assert.throws(draw,/draw street/);
  pass.hasStreetImage=true;
  assert.doesNotThrow(draw);
  width=900;
  assert.throws(draw,/draw street/);
  pass.setResolutionScale(.7);
  pass.setSize(width,390);
  assert.doesNotThrow(draw);
  pass.coveredByCabin=false;
  assert.throws(draw,/draw street/);
  pass.dispose();
});
