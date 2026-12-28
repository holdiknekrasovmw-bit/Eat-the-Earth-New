import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {Batch,C,V} from '../src/grove-shapes.js';
import {spray} from '../src/grove-sprays.js';
import {split} from '../src/scoop.js';
import {bending} from '../src/impression.js';
import {batch,food} from '../src/static.js';
import {summerBreeze} from '../src/breeze.js';
import {timings} from '../src/gesture.js';
import {dressSurfaces} from '../src/surfaces.js';
import {canopyShadows} from '../src/canopy.js';

test('the lifted sheet has no open interior edges when neighbouring triangles flex',()=>{
  const leaves=new Batch(),n=V(0,0,1);
  spray(leaves,V(),V(0,1,0),V(1,0,0),1.55,n,C(0x456574),3);
  const leaf=leaves.mesh(new T.Group(),new T.MeshBasicMaterial(),'Summer leaves').geometry;
  const plank=new T.PlaneGeometry(1.3,1.6);
  plank.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(12).fill(1),3));
  // Opposite windings on the leaf must have the same triangulation.
  // Every internal edge has two neighbours per drawn side.
  for(const [g,o,degree] of [[leaf,V().fromBufferAttribute(leaf.attributes.position,4),4],[plank,V(),2]]){
    for(const r of [.055,.275]){
      const distance=(x,y,z)=>Math.hypot(x-o.x,y-o.y,z-o.z)-r;
      const box=new T.Box3().setFromCenterAndSize(o,V(3*r,3*r,3*r));
      const {take}=split(g,{o,n,r,box,distance,seed:343,params:[,,,,,,,{edge:true}]},false,true);
      const {position:p}=take.attributes,ix=take.index.array,edges=new Map();
      const interior=i=>distance(p.getX(i),p.getY(i),p.getZ(i))<-.05*r;
      for(let i=0;i<ix.length;i++){
        const a=ix[i],b=ix[i%3===2?i-2:i+1];
        if(!interior(a)||!interior(b))continue;
        const key=Math.min(a,b)*p.count+Math.max(a,b);
        edges.set(key,(edges.get(key)||0)+1);
      }
      assert(edges.size>30);
      for(const count of edges.values())assert.equal(count,degree);
    }
  }
});

test('both sides of a folded sprig keep their light and paint through small bends and a cut',()=>{
  const leaves=new Batch(),n=V(.1,.5,.7).normalize();
  spray(leaves,V(1.72,2.25,.261),V(.166,.997,-.33).normalize(),V(.917,.12,-.23).normalize(),
    .31,n,C(0x456574),3);
  const g=leaves.mesh(new T.Group(),new T.MeshBasicMaterial(),'Summer leaves').geometry;
  const o=V().fromBufferAttribute(g.attributes.position,4),r=.055;
  const tool={o,n,r,box:new T.Box3().setFromCenterAndSize(o,V(.2,.2,.2)),seed:343,
    distance:(x,y,z)=>Math.hypot(x-o.x,y-o.y,z-o.z)-r,params:[,,,,,,,{edge:true}]};
  const {take,rest}=split(g,tool,false,true);
  for(const geo of [g,take,rest]){
    const {position,normal,uv}=geo.attributes,p=position.array.slice();
    const index=geo.index.array.slice(),initial=normal.array.slice(),paint=uv.array.slice();
    // Even the curled lip needs a matching triangle on its reverse.
    const faces=new Map();
    for(let i=0;i<index.length;i+=3){
      const a=index[i],b=index[i+1],c=index[i+2];
      const side=Math.sign((a-b)*(b-c)*(c-a));
      if(!side)continue;
      const key=[a,b,c].sort((x,y)=>x-y).join(',');
      faces.set(key,(faces.get(key)||0)+side);
    }
    for(const sum of faces.values())assert.equal(sum,0);
    const turn=bending(geo),a=V(),b=V();
    for(const delta of [.00001,.00002,-.00001]){
      for(let i=0;i<p.length;i+=3)position.array[i+2]=p[i+2]+delta*Math.sin(40*p[i+1]+26*p[i]);
      turn(.95);
      for(let i=0;i<normal.count;i++){
        a.fromBufferAttribute(normal,i);b.fromArray(initial,3*i).normalize();
        assert(a.dot(b)>.999,'a tiny deflection should not flip the light');
      }
    }
    turn(0);
    assert.deepEqual(normal.array,initial);
    assert.deepEqual(uv.array,paint);
    assert.deepEqual(geo.index.array,index);
  }
});

test('only the selected plant settles into the cutter frame, including the pressure patch',()=>{
  const scene=new T.Group(),lot=new T.Group();
  scene.add(lot);
  const m=new T.MeshLambertMaterial({name:'Folded leaves',alphaTest:.37});
  const tags=[];
  for(const x of [0,1,2]){
    const root=new T.Group(),leaf=new T.Mesh(new T.PlaneGeometry(),m);
    tags.push(food(root,'tree'));
    leaf.userData.tree=leaf.castShadow=true;
    root.position.x=x;root.add(leaf);lot.add(root);
  }
  batch(lot);
  const breeze=summerBreeze(scene,[lot]);
  dressSurfaces(scene);
  canopyShadows(scene);
  const tag=tags[1],mesh=tag.regions[0].mesh;
  assert.equal(mesh,tags[0].regions[0].mesh);
  assert.equal(mesh.material.userData.staticSkin.alphaTest,.37);
  assert(mesh.material.maskShadowNode);
  assert.equal(mesh.material.userData.staticSkin.maskShadowNode,mesh.material.maskShadowNode);
  const patch=new T.Mesh(new T.PlaneGeometry(1,1,5,5),mesh.material);
  mesh.add(patch);
  // Exercise the actual draw uniform shared by the colour and depth passes.
  let range;
  mesh.material.positionNode.traverse(node=>{
    if(node.isUniformNode&&node.updateType==='object'&&node.value.isVector3)range=node;
  });
  function draw(object){
    range.update({object});
    const {x,y,z}=range.value;
    return i=>i>=x&&i<=y?z:1;
  }
  const bite={bit:{tag},age:0};
  for(const [time,w] of [[0,1],[.5,.5],[1,0],[1.3,0]]){
    bite.age=time*timings.touch;
    breeze.step(bite.age);breeze.settle(bite);
    const wind=draw(mesh);
    for(let i=0;i<12;i++)assert.equal(wind(i),i>=4&&i<8?w:1);
    const press=draw(patch);
    assert.equal(press(0),w);assert.equal(press(35),w);
  }
  breeze.step(bite.age+timings.touch*.5);breeze.settle(null);
  assert(Math.abs(draw(mesh)(5)-.5)<1e-6);
  breeze.step(bite.age+timings.touch*1.1);breeze.settle(null);
  assert.equal(draw(mesh)(5),1);
});
