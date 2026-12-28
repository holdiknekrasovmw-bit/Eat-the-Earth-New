import test from 'node:test';
import assert from 'node:assert/strict';
import {Group,Raycaster} from 'three/webgpu';
import {V} from '../src/lib.js';
import {landform} from '../src/watershed.js';
import {bendGeometry,placeLandscape} from '../src/valley-curve.js';
import {homesteads} from '../src/homesteads.js';
import {scenery} from '../src/scenery.js';
import {beehives} from '../src/farm-equipment.js';
import {plan} from '../src/portions.js';
import {carve} from '../src/carve.js';
import {hollow} from '../src/scoop.js';
import {encoded,pack} from '../src/transfer.js';
import {checkpoint} from '../src/prop-checkpoint.js';

const land=landform();
function build(){
  const scene=new Group();
  homesteads(scene,land);
  for(const q of scene.children)bendGeometry(q.geometry);
  placeLandscape(scene);scene.updateMatrixWorld();
  return scene.children;
}
test('farm panels and implements keep the two original draws and deterministic cut buffers',()=>{
  const meshes=build(),other=build();
  assert.deepEqual(meshes.map(m=>m.name),['Hillside details','Lemon paving']);
  assert.equal(meshes[0].material,meshes[1].material);
  for(const [i,{geometry}] of meshes.entries()){
    assert(geometry.index.array instanceof Uint16Array);
    assert(geometry.attributes.uv.array.every(v=>v>=0&&v<=1));
    assert.deepEqual(pack(geometry),pack(other[i].geometry));
  }
});

test('all four feet on each hive reach the sloping garden',()=>{
  const kit=scenery(land);
  beehives(kit);
  const {pos}=kit.surface;
  let below=0;
  for(let i=0;i<pos.length;i+=3)if(pos[i+1]<land.altitude(pos[i],pos[i+2]))below++;
  assert.equal(below,6*4*4);
});

test('replaying a cut preserves the zinc roof, silo wall and slate courses on the original lots',()=>{
  const [buildings]=build();
  const stroke={body:6.33,biteScale:8.44,press:.86,plunge:1.15};
  const samples=[
    [0,-.35,[.242,1.99,.412],[0,-1,0],'velvet'],
    [1,-.12,[.117,.652,1.1],[0,0,-1],'vanilla'],
    [2,-.816,[.29,1.78,-.191],[0,-1,0],'lemon']
  ];
  for(const [i,angle,v,d,key] of samples){
    const {tag}=buildings.landmarks[i];
    plan(tag);carve(tag);
    const source=tag.parts[0],spin=v=>V(...v).applyAxisAngle(V(0,1,0),-angle);
    const hit=new Raycaster(spin(v),spin(d)).intersectObject(source.root)[0];
    const n=hit.face.normal,up=V(1,0,0),seed=397;
    assert(hit.uv.x<.8); // the textured surface, clear of fasteners
    const cut=hollow(source,hit.point,n,up,seed,{filling:true},stroke);
    assert(cut.bit.volume>0);
    assert.equal(cut.bit.key,key);
    const recipe={slot:0,p:hit.point.toArray(),n:n.toArray(),u:up.toArray(),stroke};
    const replay=checkpoint([structuredClone(encoded(source))],[{recipe,seed,vol:cut.bit.volume}]);
    const [row]=replay.history;
    assert.equal(row.bit.volume,cut.bit.volume);
    assert.deepEqual(row.parts.map(p=>p.meshes.map(m=>m.data)),
      cut.parts.map(p=>p.root.children.map(m=>pack(m.geometry))));
  }
});
