import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {loosen} from '../src/support.js';

test('trim spanning the bite stays attached on both sides of a loose piece',()=>{
  // No roof vertex is in the support window. Each attached strip
  // relies on contact with the middle of a long painted triangle.
  const roof=new T.BoxGeometry(8,.3,2);
  const strip=(x,y)=>new T.BoxGeometry(.19,.1,.12).translate(x,y,.3);
  const left=strip(-.5,.2),free=strip(0,.35),right=strip(.5,.2);
  const geometry=mergeGeometries([roof,left,free,right]);
  const mesh=new T.Mesh(geometry),root=new T.Group();
  root.add(mesh);
  const part={root,bounds:new T.Box3().setFromObject(root)};
  const pieces=loosen(part,{r:1,o:new T.Vector3()});
  assert.equal(pieces.length,1);
  const bounds=g=>new T.Box3().setFromBufferAttribute(g.attributes.position);
  assert(pieces[0].bounds.equals(bounds(free)));
  const retained=mesh.geometry,points=retained.attributes.position;
  assert.equal(retained.index.count,roof.index.count+left.index.count+right.index.count);
  for(const strip of [left,right]){
    const end=bounds(strip).max;
    assert(Array.from(retained.index.array).some(i=>points.getX(i)===end.x&&points.getY(i)===end.y));
  }
});
