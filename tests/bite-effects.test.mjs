import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {crumbs} from '../src/crumbs.js';
import {response} from '../src/pressure.js';

function kitchen({still=false,cream=true,matched=true}={}){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera();
  camera.bodySize=1;
  const handle=new T.Group(),fork=new T.Group(),plate=new T.Scene();
  handle.position.set(0,0,-.42);plate.add(handle);handle.add(fork);
  fork.item={id:'dessert'};
  fork.scale.set(.00039,.00057,.00044);
  fork.rails=[-9,-3,3,9].map(x=>Array.from({length:13},(_,i)=>V(x,3*i,0)));
  const tracks=[-.013,-.004,.004,.013].map((x,i)=>[V(x,.012,.011),V(x,-.012,i===0?-.011:.004)]);
  const stage={scene:plate,fork,handle,mass:{visible:true},tracks,metal:()=>({height:0,pitch:0,roll:0})};
  const fx=crumbs(scene,stage,{bodySize:1,floor:()=>-2},camera,{still});
  const body=scene.getObjectByName('Cake crumbs'),near=plate.getObjectByName('Cake crumbs');
  const marks=fork.getObjectByName('Crumbs on the steel');
  const position=handle.position.clone(),root=new T.Group(),edge=new T.Group();
  const geometry=new T.CircleGeometry(.035,48);
  geometry.translate(0,0,-.004);
  for(let i=0;i<geometry.attributes.uv.count;i++)geometry.attributes.uv.setXY(i,0,cream?.94:.35);
  const material=new T.MeshStandardMaterial();
  material.filling=true;
  root.add(new T.Mesh(geometry,material));handle.add(root);
  edge.position.copy(position);
  if(matched)edge.add(new T.Mesh(geometry.clone(),material));
  scene.add(edge);scene.updateMatrixWorld(true);plate.updateMatrixWorld(true);
  const tool={o:V(),r:.0445,n:V(0,0,1),w:V(1,0,0),h:V(0,1,0),seed:49519};
  const bit={key:'velvet',tool,volume:173,amount:1,root};
  const state={position,rotation:new T.Quaternion(),scale:V(1,1,1)};
  const bite={body:1,normal:tool.n,point:position.clone(),up:tool.h,radius:tool.r,state,edges:[edge],bit,
    reaction:response('dessert',bit.key),seed:tool.seed,aim:{locked:[true,true,true,true]},perks:{tempo:1},
    sliceTime:.43,age:.43,chew:0,center:position.clone()};
  function step(age,dt=1/60){
    bite.age=bite.sliceTime+age;plate.updateMatrixWorld(true);camera.updateMatrixWorld(true);
    fx.update(dt,bite);
  }
  return {bite,body,near,fx,edge,camera,plate,scene,handle,marks,step};
}
function positionAt(mesh,i=0){
  const m=new T.Matrix4();mesh.getMatrixAt(i,m);
  assert(m.elements.every(Number.isFinite));
  return V().setFromMatrixPosition(m);
}

test('only a pierced rail sheds a flake, from the intersection with the coating',()=>{
  const {fx,bite,body}=kitchen();
  fx.pierce(bite);fx.update(0,null);
  assert.equal(body.count,1);
  const p=positionAt(body);
  assert(Math.abs(p.x+.013)<1e-6);
  assert(Math.abs(p.y)<1e-6);
  assert(p.z>-.42&&p.z<-.416);
  fx.clear();assert.equal(body.count,0);
});

test('buttercream stretches from a matching cut on a moving object and can only break once',()=>{
  const {fx,bite,edge,scene,handle,step}=kitchen();
  const ribbons=scene.children.filter(o=>o.name==='Buttercream');
  const initial=bite.bit.root.children[0].geometry.attributes.position.array.slice();
  fx.breakOff(bite);step(.01);
  assert(ribbons.every(m=>!m.visible));
  const first=bite.pull[0];
  handle.position.z+=.016;edge.position.x+=.004;
  bite.reaction.torn=.6;step(.08);
  assert(ribbons[0].visible);
  assert(ribbons[0].position.distanceTo(first.base.clone().applyMatrix4(edge.matrixWorld))<.00001);
  for(const x of ribbons[0].geometry.attributes.normal.array)assert(Number.isFinite(x));
  handle.position.z+=.12;bite.reaction.broken=true;step(.17);
  assert(first.broken);
  handle.position.z-=.12;step(.19);
  assert(ribbons.every(m=>!m.visible));
  assert.deepEqual(bite.bit.root.children[0].geometry.attributes.position.array,initial);
  for(const options of [{cream:false},{matched:false}]){
    const k=kitchen(options);k.fx.breakOff(k.bite);
    assert(!k.bite.pull);
  }
});

test('only the two anchored ends of a cream thread recoil when the neck gives way',()=>{
  const {fx,bite,scene,handle,step,body}=kitchen();
  const thread=scene.getObjectByName('Buttercream'),g=thread.geometry;
  fx.breakOff(bite);
  const length=bite.fleck*bite.pull[0].length;
  const z=handle.position.z;
  bite.reaction.torn=.8;handle.position.z=z+.64*length;step(.064);
  assert.equal(g.drawRange.count,g.index.count);
  handle.position.z=z+1.05*length;step(.095);
  assert(thread.visible&&g.drawRange.count<g.index.count);
  const count=body.count;
  const seamEnds=()=>{
    const p=g.attributes.position;
    return [4,5].map(ring=>p.getZ(7*ring));
  };
  const [left,right]=seamEnds();
  assert(0<left&&left<right&&right<1.05*length);
  handle.position.z=z+1.3*length;step(.111);
  const [a,b]=seamEnds();
  assert(a<left&&b>right);
  assert.equal(body.count,count);
  step(.17);
  assert(!thread.visible);
});

test('an abrupt turn at fracture leaves the crumbs at the actual cut',()=>{
  const {fx,bite,camera,body,step}=kitchen();
  fx.breakOff(bite);
  step(.02);const initial=body.count;
  camera.rotation.y=2.41;
  bite.reaction.broken=true;
  step(.118,.098);
  assert(body.count>initial);
  for(let i=0;i<body.count-initial;i++){
    assert(positionAt(body,i).distanceTo(bite.point)<.041);
  }
});

test('a flake that shakes off the lifted bite continues along its own arc during free look',()=>{
  const {fx,bite,camera,near,step}=kitchen();
  bite.reaction.broken=true;
  fx.breakOff(bite);
  step(.27);assert.equal(near.count,0);
  const points=[];
  for(let k=0;k<3;k++){
    camera.rotation.y=k*.08;
    step(.3+k/60);
    assert(near.count>0&&near.count<=2);
    points.push(positionAt(near).applyMatrix4(camera.matrixWorld));
  }
  const [a,b,c]=points;
  const accel=a.add(c).addScaledVector(b,-2).multiplyScalar(3600);
  assert(accel.distanceTo(V(0,-9.81,0))<.002);
  step(.67,.33);assert.equal(near.count,0);
  bite.leading=-.092;step(.69);assert(near.count>0);
  fx.clear();assert.equal(near.count,0);
});

test('traces stay on loaded rails, then expire even if the player does not take another bite',()=>{
  const {fx,bite,marks,body,near,step}=kitchen({still:true});
  fx.pierce(bite);fx.breakOff(bite);bite.reaction.broken=true;step(.42);
  assert.equal(body.count+near.count,0);
  bite.paid=true;bite.aim.locked=[false,false,true,false];
  fx.finish(bite);step(.58);
  assert(marks.count>0&&marks.count<=9);
  for(let i=0;i<marks.count;i++)assert(Math.abs(positionAt(marks,i).z-.04)<1e-5);
  step(7.2,6.4);assert.equal(marks.count+near.count,0);
  fx.clear();
});
