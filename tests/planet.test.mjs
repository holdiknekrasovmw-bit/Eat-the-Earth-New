import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {geography,center,R,B,onEarth,fieldUnit,outward,valleyPoint,radiusAt,atCoordinates,coordinates} from '../src/earth-space.js';
import {elevations} from '../src/elevations.js';
import {continents} from '../src/continents.js';
import {sphereWalk} from '../src/sphere-walk.js';
import {Streetscape} from '../src/plan.js';
import {earth} from '../src/journey.js';
import {V} from '../src/lib.js';

const geo=geography();
geo.heights=await elevations();
const close=(a,b,tolerance=1e-6)=>assert.ok(Math.abs(a-b)<=tolerance,a+' vs '+b);
const vector=(a,b,eps)=>close(a.distanceTo(b),0,eps);

test('the street and all four cross-street exits meet the same radial field',()=>{
  for(let i=-6;i<=6;i+=.125){
    for(const x of [-4,4]){
      const world=onEarth(x,geo.land.altitude(x,i),i);
      vector(world,V(x*fieldUnit,0,i*fieldUnit),2e-6);
      close(geo.depth(world.x,world.y,world.z),0);
    }
    if(Math.abs(i)<=4)for(const z of [-6,6]){
      vector(onEarth(i,geo.land.altitude(i,z),z),V(i*fieldUnit,0,z*fieldUnit),2e-6);
    }
  }
  for(const u of [-108,-90,-60,-22,0,6,11,24,60,105,108])for(const v of [-107,-55,-6,-3.6,7,72,108]){
    const p=onEarth(u,geo.elevation(u,v),v),q=valleyPoint(p);
    close(q.x,u);close(q.z,v);
    close(geo.height(outward(p)),radiusAt(p));
    close(geo.depth(p.x,p.y,p.z),0);
  }
  for(const dir of [-1,1])for(const z of [-3.1,3.1]){
    let previous=0;
    for(let i=1;i<=4;i++){
      const y=onEarth(dir*(4+.5*i),geo.land.altitude(dir*(4+.5*i),z),z).y;
      assert.ok(Math.abs(y-previous)<1.75);previous=y;
    }
  }
});

test('all edges of the globe close except for the exact outline of the valley',()=>{
  const scene=new T.Group(),material=new T.MeshBasicMaterial();
  continents(scene,geo,material);
  assert.equal(scene.children.length,9);
  const {N,radius,step}=geo.land;
  const keys=new Map();
  const id=(x,y,z)=>{
    const key=[x,y,z].map(n=>Math.round(n*1000)).join(',');
    if(!keys.has(key))keys.set(key,keys.size+1);
    return keys.get(key);
  };
  const border=new Set();
  function edge(i,j){
    const code=Math.min(i,j)*2097152+Math.max(i,j);
    if(!border.delete(code))border.add(code);
  }
  for(const o of scene.children){
    const {attributes:{position:p},index:{array:ix}}=o.geometry;
    const ids=[];
    for(let i=0;i<p.count;i++)ids.push(id(p.getX(i),p.getY(i),p.getZ(i)));
    for(let i=0;i<ix.length;i+=3){
      const a=ids[ix[i]],b=ids[ix[i+1]],c=ids[ix[i+2]];
      assert.ok(a!==b&&b!==c&&a!==c);
      edge(a,b);edge(b,c);edge(c,a);
    }
    o.geometry.dispose();
  }
  material.dispose();
  assert.equal(border.size,4*N);
  for(let k=0;k<4;k++){
    let previous;
    for(let j=0;j<=N;j++){
      const t=j*step-radius;
      const [u,v]=[[t,-radius],[radius,t],[-t,radius],[-radius,-t]][k];
      const p=onEarth(u,geo.land.altitude(u,v),v);
      const here=id(Math.fround(p.x),Math.fround(p.y),Math.fround(p.z));
      if(j)edge(previous,here);
      previous=here;
    }
  }
  assert.equal(border.size,0);
});

test('walking a full great circle crosses both poles without a view change',()=>{
  const flat={height:()=>R},map=new Streetscape(earth),o=sphereWalk(map,flat,{});
  const c=new T.PerspectiveCamera();c.bodySize=9000;
  o.pose(c,[0,1,1,0,0,0]);o.locate(12,0,0,-1.15);
  const start=c.position.clone(),frame=c.footing.frame.clone();
  let north=-90,south=90;
  const n=720;
  for(let i=0;i<n;i++){
    const prior=c.footing.up.clone();
    o.step(.04,false,0,-2*Math.PI*R/(.04*n),false,true);
    close(c.footing.up.angleTo(prior),2*Math.PI/n,1e-8);
    close(c.footing.up.dot(c.footing.right),0);
    close(c.footing.up.dot(c.footing.back),0);
    close(o.pitch,-1.15);
    const lat=coordinates(c.position)[1];
    north=Math.max(north,lat);south=Math.min(south,lat);
  }
  assert.ok(north>89.99&&south< -89.99);
  vector(c.position,start,1e-5);
  close(frame.angleTo(c.footing.frame),0);
});

test('one pair of feet under the same camera from street to planet',()=>{
  const map=new Streetscape(earth),o=sphereWalk(map,geo,{}),c=new T.PerspectiveCamera();
  c.bodySize=1;
  o.pose(c,[2,1.19,12,2.6,.83,11.7]);
  const foot=c.footing.up.clone(),floor=o.ground,FOV=c.fov;
  for(let i=1;i<=1800;i++){
    const s=(R*.54)**(i/1800);c.bodySize=map.bodySize=s;
    o.scale(s);o.step(.02,false,0,0,false,false);
    vector(foot,c.footing.up);
    close(o.ground,floor);
    close(radiusAt(c.position),o.ground+o.height);
    close(c.fov,FOV);
  }
  const before=o.remember(),pos=c.position.clone();
  o.locate(165,-32,.25,-1.1);o.recall(before);
  vector(pos,c.position);
  for(const lon of [-179.7,-116.9,0,86,179.98])for(const lat of [-89,0,36,89]){
    const p=V(0,1,0).applyQuaternion(atCoordinates(lon,lat,.7)).multiplyScalar(B).add(center);
    const [x,y]=coordinates(p);close(x,lon);close(y,lat);
  }
});
