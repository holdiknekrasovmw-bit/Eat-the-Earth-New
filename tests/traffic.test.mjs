import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {onEarth,fieldUnit} from '../src/earth-space.js';
import {landform} from '../src/watershed.js';
import {scenery} from '../src/scenery.js';
import {roadside} from '../src/roadside.js';
import {trafficCar} from '../src/cars-traffic.js';
import {bendGeometry,placeLandscape} from '../src/valley-curve.js';
import {pack,unpack} from '../src/transfer.js';
import {edibleGround} from '../src/ground.js';

const orange=[-5.613,-3.219,-.01,'wagon',0xfc8f29,0];

test('every vehicle has a coherent surface and four tyre contacts on a steep bend',()=>{
  const land={altitude:(x,z)=>1.08+.183*x-.216*z};
  for(const type of ['wagon','hatch','pickup','camper']){
    const kit=scenery(land);
    trafficCar(kit,0,0,Math.PI/3,type,0x25acb4,2);
    const g=kit.surface.geometry(),{position:p,normal:n,uv}=g.attributes;
    const corners=new Set(),a=V(),b=V(),c=V(),face=V();
    for(let i=0;i<p.count;i++){
      a.fromBufferAttribute(p,i);
      const height=(a.y-land.altitude(a.x,a.z))*fieldUnit;
      assert(height>-.004&&height<2.18);
      if(height<0)corners.add(Math.sign(a.x)+','+Math.sign(a.z));
      assert(Math.abs(a.fromBufferAttribute(n,i).length()-1)<.000001);
      assert(uv.getX(i)>0&&uv.getX(i)<1&&uv.getY(i)>0&&uv.getY(i)<1);
    }
    assert.equal(corners.size,4,type);
    const index=g.index.array;
    for(let i=0;i<index.length;i+=3){
      const j=index[i],k=index[i+1],l=index[i+2];
      a.fromBufferAttribute(p,j);b.fromBufferAttribute(p,k);c.fromBufferAttribute(p,l);
      face.crossVectors(b.sub(a),c.sub(a));
      a.fromBufferAttribute(n,j).add(b.fromBufferAttribute(n,k)).add(c.fromBufferAttribute(n,l));
      assert(face.dot(a)>0,type+' reversed or collapsed face at '+i);
    }
  }
});

test('the bridge and the road keep their original two cut layers and survive transfer',t=>{
  const saved=globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas=class{
    getContext(){return new Proxy({createLinearGradient:()=>({addColorStop(){}})},
      {get:(target,name)=>target[name]??(()=>{})})}
  };
  t.after(()=>{if(saved)globalThis.OffscreenCanvas=saved;else delete globalThis.OffscreenCanvas});
  const scene=new T.Group();
  roadside(scene,{altitude:()=>1.08});
  for(const m of scene.children)bendGeometry(m.geometry);
  placeLandscape(scene,null);
  assert.deepEqual(scene.children.map(o=>o.name),['Hillside details','Lemon paving']);
  const [bridge,road]=scene.children;
  assert.equal(bridge.landmarks[0].tag.name,'Five Arches');
  assert.equal(bridge.landmarks[0].end,bridge.geometry.index.count);
  assert.equal(road.material.flatShading,false);
  assert.equal(road.material.map.colorSpace,T.SRGBColorSpace);
  assert.equal(road.geometry.index.array.BYTES_PER_ELEMENT,2);
  const source=pack(road.geometry);
  assert.deepEqual(pack(unpack(structuredClone(source))),source);
});

test('a bite through the orange wagon roof reveals cake and undo restores that roof',()=>{
  const scene=new T.Scene(),kit=scenery(landform());
  trafficCar(kit,...orange);
  const car=kit.finish(scene,'Lemon paving',{flatShading:false});
  bendGeometry(car.geometry);
  placeLandscape(scene,null);
  const field=edibleGround({scene,map:{halfX:60,halfZ:90,base:()=>0},world:{geo:{depth:(x,y)=>-y-1.37}},tags:[]});
  const ray=new T.Raycaster(onEarth(orange[0]-.052,1.37,orange[1]),V(0,-1,0));
  const hit=()=>ray.intersectObjects([car,field.root])[0];
  const first=hit(),cell={...first.point,entry:first.face.normal,key:'matcha'};
  assert(first.face.normal.y>.9);
  const cut=field.take(cell,829,V(1,0,0),{biteScale:6.33,body:6.33,form:'spoon'});
  assert(cut.bit.volume>0);
  const next=hit();
  assert(next.object.tile&&next.distance>first.distance+.05);
  cut.undo();cut.release();
  assert.equal(field.eaten,0);
  assert.equal(hit().object,car);
  assert.equal(hit().distance,first.distance);
});
