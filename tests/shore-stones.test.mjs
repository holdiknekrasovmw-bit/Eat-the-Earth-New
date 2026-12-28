import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {geography,onEarth} from '../src/earth-space.js';
import {geology} from '../src/geology.js';
import {placeLandscape,bendGeometry} from '../src/valley-curve.js';
import {biteSize} from '../src/growth.js';
import {latePower} from '../src/late-progression.js';
import {edibleGround} from '../src/ground.js';
import {pack,unpack} from '../src/transfer.js';

test('the stones beside the fishing jetty stay solid through repeated cuts, replay and undo',t=>{
  const saved=globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas=class{
    getContext(){return {createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}}}
  };
  t.after(()=>{if(saved)globalThis.OffscreenCanvas=saved;else delete globalThis.OffscreenCanvas});
  const geo=geography(),scene=new T.Scene();
  geology(scene,geo.land,{feature:()=>false});
  assert.equal(scene.children.length,1);
  const [mesh]=scene.children;
  bendGeometry(mesh.geometry);
  mesh.geometry=unpack(structuredClone(pack(mesh.geometry)));
  placeLandscape(scene,null);
  const ground=edibleGround({scene,map:{halfX:60,halfZ:90,base:()=>0},world:{geo,keyAt:()=>'matcha'},tags:[]});
  // These centres use the unmasked river, so nearby road and crop artwork
  // don't change which stone is exercised. Check the side and the crown.
  for(const [x,h,z,angle,body] of [
    [3.65627,.11255,40.321995,1.15,8.95],
    [3.65627,.11255,40.321995,1.15,16],
    [4.03371,.15527,39.294815,0,16]
  ]){
    const normal=V(Math.sin(angle),Math.cos(angle),0);
    const ray=new T.Raycaster(onEarth(x,h,z).addScaledVector(normal,12),normal.clone().negate());
    const hit=()=>ray.intersectObjects([mesh,ground.root])[0];
    const first=hit(),stroke={biteScale:biteSize(body)*latePower.melon.width,body,form:'melon',tool:'melon'};
    assert(first?.object===mesh&&first.face.normal.dot(normal)>.5);
    const distances=[],volumes=[];
    for(const replay of [false,true]){
      const cuts=[];
      for(let j=0;j<3;j++){
        const before=hit(),cell=ground.hit(before,body);
        const cut=ground.take(cell,827+j,V(0,0,-1),replay?{...stroke,restoring:volumes[j]}:stroke);
        scene.updateMatrixWorld(true);
        const next=hit(),depth=next?.distance-before.distance;
        assert(cut.bit.volume>0&&next?.object.tile,'missing cake at '+body+'× on cut '+j);
        assert(depth>.045*stroke.biteScale&&depth<.068*stroke.biteScale);
        if(replay)assert.equal(next.distance,distances[j]);
        else{distances.push(next.distance);volumes.push(cut.bit.volume)}
        cuts.push(cut);
      }
      for(const c of cuts.reverse()){c.undo();c.release()}
      assert.equal(ground.eaten,0);
      assert.equal(hit().distance,first.distance);
      assert.equal(hit().object,mesh);
    }
  }
});
