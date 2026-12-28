import test from 'node:test';
import assert from 'node:assert/strict';
import {DoubleSide,Mesh,MeshBasicMaterial,Raycaster} from 'three/webgpu';
import {TAU,V} from '../src/lib.js';
import {utensil} from '../src/flatware.js';
import {toolById} from '../src/cutlery.js';

test('the melon baller has a concentric steel wall and an open drain',t=>{
  // Undo the maker's unequal scales before measuring the fitted metal
  // in millimetres. Stop each ray before it can reach the stem.
  const tool=utensil(),mm=V(.394,.57,.443);
  tool.fit(toolById.melon);
  const geometry=tool.children[0].geometry.clone().scale(mm.x,mm.y,mm.z);
  const shell=new Mesh(geometry,new MeshBasicMaterial({side:DoubleSide}));
  t.after(()=>{shell.geometry.dispose();shell.material.dispose()});
  const center=V(0,tool.extension*1000-23,10.5),x=V(1,0,0);
  const ray=new Raycaster();
  ray.far=23.04;
  function cast(direction,offset=0){
    ray.set(center.clone().addScaledVector(x,offset),direction.applyAxisAngle(x,.26));
    return ray.intersectObject(shell);
  }
  for(const offset of [-2.5,0,2.5])assert.equal(cast(V(0,0,-1),offset).length,0);
  for(let i=0;i<24;i++){
    const azimuth=i*TAU/24+.084,angle=.17+1.32*i/23,r=Math.sin(angle);
    const hits=cast(V(r*Math.cos(azimuth),r*Math.sin(azimuth),-Math.cos(angle)));
    assert.equal(hits.length,2);
    assert(Math.abs(hits[0].distance-22)<.025);
    assert(Math.abs(hits[1].distance-23)<.025);
    assert(hits[0].face.normal.dot(ray.ray.direction)<-.99);
    assert(hits[1].face.normal.dot(ray.ray.direction)>.99);
  }
  assert.equal(tool.rails.length,4);
  for(const path of tool.rails){
    assert.equal(path.length,13);
    for(const [i,p] of path.entries()){
      if(i)assert(p.y>path[i-1].y);
      const radius=p.clone().multiply(mm).distanceTo(center);
      if(i===12)assert(radius>23&&radius<24);
      else assert(Math.abs(radius-22)<1e-8);
    }
  }
});
