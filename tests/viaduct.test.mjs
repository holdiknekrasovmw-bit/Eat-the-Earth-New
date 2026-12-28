import {before,test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {landform} from '../src/watershed.js';
import {roadside} from '../src/roadside.js';
import {onEarth} from '../src/earth-space.js';
import {bendGeometry,placeLandscape} from '../src/valley-curve.js';
import {edibleGround} from '../src/ground.js';

const land=landform(),scene=new T.Group();
let bridge,road;
before(()=>{
  const saved=globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas=class{
    getContext(){return new Proxy({createLinearGradient:()=>({addColorStop(){}})},
      {get:(target,key)=>target[key]??(()=>{})})}
  };
  try{roadside(scene,land)}finally{
    if(saved)globalThis.OffscreenCanvas=saved;else delete globalThis.OffscreenCanvas;
  }
  for(const m of scene.children)bendGeometry(m.geometry);
  placeLandscape(scene,null);
  [bridge,road]=scene.children;
});

const angle=-Math.atan2(.111,1),s=Math.sin(angle),c=Math.cos(angle);
function across(x,y,sign){
  const eye=onEarth(12.3+x*c-sign*s,y,-3.6733+x*s+sign*c);
  return new T.Raycaster(eye,V(sign*s,0,-sign*c),0,30);
}

test('all five openings stay clear and the masonry and road markers fit the original two draws',()=>{
  assert.equal(scene.children.length,2);
  assert.equal(bridge.landmarks.length,1);
  assert.equal(bridge.landmarks[0].end,bridge.geometry.index.count);
  assert(bridge.geometry.index.count<36000*3);
  assert(road.geometry.index.count<90000*3);
  for(const m of [bridge,road]){
    assert(m.material.map);
    assert.equal(m.geometry.index.array.BYTES_PER_ELEMENT,2);
    for(const t of m.geometry.attributes.uv.array)assert(t>0&&t<1);
  }
  for(let j=-2;j<=2;j++)for(const sign of [-1,1]){
    const mid=j*1.558;
    assert.equal(across(mid,.57,sign).intersectObject(bridge).length,0);
    const ray=across(mid+.435,.892,sign),wall=ray.intersectObject(bridge)[0];
    assert(wall.face.normal.dot(ray.ray.direction)<-.98);
  }
  // An outside turn on each surveyed route, including the high passes.
  for(const [x,z] of [[-27.88,-3.82],[-11.053,3.324],[24.734,12.837],[-43.482,8.511],[20.43,-31.59]]){
    const above=onEarth(x,land.altitude(x,z)+.25,z);
    const hit=new T.Raycaster(above,V(0,-1,0),0,3.1).intersectObject(road)[0];
    assert(hit,'Missing stone at '+[x,z]);
  }
});

test('scoops through the raised trim reach cake on both banks, and undo restores every surface',()=>{
  const geo={depth:(x,y)=>-y-15,flavor:()=>'caramel'};
  const ground=edibleGround({scene,map:{halfX:60,halfZ:90,base:()=>0},world:{geo},tags:[]});
  for(const side of [-1,1]){
    const ray=across(.435,1.008,side);
    const hit=()=>ray.intersectObjects([bridge,ground.root])[0];
    const original=hit(),cuts=[];
    for(let j=0;j<3;j++){
      const before=hit(),cell=ground.hit(before,8.95);
      cell.entry.copy(before.face.normal).multiplyScalar(.66).addScaledVector(ray.ray.direction,-.58).normalize();
      const cut=ground.take(cell,829+j,V(0,1,0),{biteScale:10.6,body:8.95,form:'melon'});
      cuts.push(cut);scene.updateMatrixWorld(true);
      const after=hit();
      assert(cut.bit.volume>0&&after.object.tile);
      assert(after.distance>before.distance+.05&&after.distance<before.distance+.9);
    }
    for(const cut of cuts.reverse()){cut.undo();cut.release()}
    assert.equal(hit().distance,original.distance);
    assert.equal(ground.eaten,0);
  }
});
