import test,{before} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V} from '../src/lib.js';
import {Streetscape} from '../src/plan.js';
import {batch,food} from '../src/static.js';
import {dressSurfaces} from '../src/surfaces.js';
import {plan} from '../src/portions.js';
import {carve} from '../src/carve.js';
import {encoded,decoded,pack} from '../src/transfer.js';
import {stock} from '../src/stock.js';
import {hollow} from '../src/scoop.js';
import {visiblePaint} from '../src/leaf-cut.js';
import {supportWindow} from '../src/support.js';
import {surfaceRaycast} from '../src/ray-sections.js';

// Build the real street with blank canvases. The transparent sprig atlas
// makes the solid canopy responsible for every blocked line of sight.
const tags=new Set(),cast=surfaceRaycast();
before(async()=>{
  const saved={document:globalThis.document,OffscreenCanvas:globalThis.OffscreenCanvas};
  globalThis.OffscreenCanvas=class {
    constructor(w,h){this.width=w;this.height=h}
    getContext(){
      const pixels=()=>({data:new Uint8ClampedArray(4*this.width*this.height)});
      const gradient=()=>({addColorStop(){}});
      return new Proxy({createImageData:pixels,getImageData:pixels,createLinearGradient:gradient,createRadialGradient:gradient},
        {get:(obj,key)=>obj[key]??(()=>{})});
    }
  };
  globalThis.document={createElement:()=>new OffscreenCanvas(256,256)};
  try{
    const {buildStreet}=await import('../src/world.js');
    const scene=new T.Scene(),map=new Streetscape({id:'planet',index:0});
    const tex={road:new T.Texture(),pavement:new T.Texture(),turf:new T.Texture(),bark:new T.Texture()};
    const street=await buildStreet({scene,tex,map,progress:async()=>{},options:{lite:true}});
    street.fitUtilities({land:{altitude:()=>0}});
    scene.updateMatrixWorld(true);
    dressSurfaces(scene);
    scene.traverse(o=>{for(const r of o.regions||[])tags.add(r.tag)});
  }finally{
    for(const [k,v] of Object.entries(saved))if(v===undefined)delete globalThis[k];else globalThis[k]=v;
  }
});

function sight(meshes,from,direction,far=3){
  const ray=new T.Raycaster(from,direction,.036,far),hits=[];
  for(const m of meshes)if(!m.material.alphaTest)cast(m,ray,hits);
  return hits.sort((a,b)=>a.distance-b.distance)[0];
}

// Reattach the source paint to the transferred triangles, as in baker.js.
// A ray starting 1 mm behind an opaque face must hit that exact face.
function checkInterior(p){
  const copy=decoded(structuredClone(encoded(p))),triangle=new T.Triangle();
  for(const m of copy.root.children){
    m.material=p.root.children[m.material.source].material;
    if(m.material.transparent||m.material.alphaTest)continue;
    const {index,attributes}=m.geometry,ix=index.array;
    for(let j=0;j<ix.length;j+=3){
      triangle.setFromAttributeAndIndices(attributes.position,ix[j],ix[j+1],ix[j+2]);
      if(triangle.getArea()<1e-9)continue;
      const n=triangle.getNormal(V()),eye=triangle.getMidpoint(V()).addScaledVector(n,-.001);
      const hits=[];
      cast(m,new T.Raycaster(eye,n,0,.003),hits);
      assert(hits.some(h=>h.faceIndex===j/3),p.tag.name);
      break;
    }
  }
}

test('every edible street prop retains its solid faces through batching, wind and cut extraction',()=>{
  const sample=new Map();
  for(const t of tags)for(const {mesh} of t.regions){
    const m=mesh.material;
    if(m.transparent)continue;
    if(m.alphaTest){
      assert.equal(m.name,'Folded leaves');
      assert.equal(m.side,T.FrontSide); // already wound both ways
      assert.equal(visiblePaint(m,{x:.22,y:.27}),false);
      continue;
    }
    assert.equal(m.side,T.DoubleSide,t.name);
    if(m.userData.staticSkin)assert.equal(m.userData.staticSkin.side,T.DoubleSide,t.name);
    if(!sample.has(t.kind))sample.set(t.kind,t);
    if(t.kind==='tree'&&!sample.has(t.type))sample.set(t.type,t);
  }
  for(const kind of ['tree','bush','flowers','house','car','sign','bike','bed','hydrant',
    'mailbox','fence','pole','tower','detail','sweet'])assert(sample.has(kind),kind);
  for(const t of new Set(sample.values())){
    plan(t);carve(t,true);
    for(const p of t.parts)if(!p.empty)checkInterior(p);
  }
});

test('a shared paint leaves the ground, glass and the gap between separate pieces alone',()=>{
  const root=new T.Group(),pair=new T.Group(),m=new T.MeshStandardMaterial();
  root.add(pair);food(pair,'detail');
  for(const x of [-1,1]){
    const rail=new T.Mesh(new T.BoxGeometry(),m);
    rail.position.x=x;pair.add(rail);
  }
  const glass=new T.MeshStandardMaterial({transparent:true,opacity:.3});
  pair.add(new T.Mesh(new T.PlaneGeometry(),glass));
  root.add(new T.Mesh(new T.PlaneGeometry(),m));
  batch(root);
  const body=root.children.find(o=>o.regions&&!o.material.transparent);
  assert.equal(body.material.shadowSide,T.BackSide);
  assert.equal(root.children.find(o=>!o.regions).material.side,T.FrontSide);
  assert.equal(root.children.find(o=>o.material.transparent).material.side,T.FrontSide);
  const inward=V(0,0,-1);
  assert(!sight([body],V(.02,.03,1),inward));
  // The near plane clips the front face. Only the intact far wall remains.
  assert.equal(sight([body],V(1.02,.03,.51),inward).point.z,-.5);
});

function maple(){
  const t=[...tags].find(t=>t.kind==='tree'&&t.h===8.99);
  if(!t.parts)plan(t);
  carve(t);
  return t.parts[0];
}
test('restored street cuts omit the forkful but retain exact physics and painted surfaces',()=>{
  const up=V(0,1,0),front=V(0,0,1),filling={filling:true};
  const cases=[
    ['house',0,V(-2,15,-2),up,front],
    ['car',0,V(-.52,.78,3),front,up],
    ['car',1,V(-2,.39,-1.12),V(-1,0,0),up],
    ['tree',0,V(.06,1.46,1),front,up],
    ['fence',0,V(.33,1.32,1),front,up]
  ];
  for(const [kind,slot,eye,n,u] of cases){
    const tag=[...tags].find(t=>t.kind===kind&&(kind!=='tree'||t.h===8.99)&&
      (kind!=='fence'||t.timber?.panels?.length));
    if(!tag.parts)plan(tag);
    carve(tag);
    let source=tag.parts[slot];
    for(const scale of [4.405,6.5]){
      const hit=sight(source.root.children,eye,n.clone().negate(),20);
      assert(hit,kind);
      const stroke={body:3.755,biteScale:scale,press:.86,plunge:1.15,edge:[.007,.001,.021,.006]};
      const args=[source,hit.point,n,u,301,filling,stroke];
      const live=hollow(...args);
      assert(live.bit,kind);
      const saved=hollow(...args,live.bit.volume);
      assert.equal(saved.bit.root.children.length,0);
      assert.deepEqual(saved.bit.bounds,live.bit.bounds);
      assert.deepEqual(saved.bit.center,live.bit.center);
      assert.equal(saved.bit.amount,live.bit.amount);
      assert.equal(saved.parts.length,live.parts.length);
      assert.equal(saved.loose.length,live.loose.length);
      for(const [i,p] of saved.parts.entries()){
        const q=live.parts[i];
        for(const k of ['fixed','bounds','ids','zones','gaps'])assert.deepEqual(p[k],q[k]);
        const buffers=r=>r.root.children.map(m=>pack(m.geometry));
        assert.deepEqual(buffers(p),buffers(q));
      }
      source=saved.parts[0];
      // The first cut goes all the way through the thin panel.
      if(kind==='fence')eye.x=tag.timber.panels[2].x;
      else eye.x+=.08;
    }
  }
});
function center({tag:{arbor}},i){
  return V().fromArray(arbor.arms[arbor.crowns[i].arm].path.at(-1));
}
test('the eye inside each of the maple crowns sees a nearby wall in every direction',()=>{
  const tree=maple(),body=tree.root.getObjectByName('Painted boughs');
  assert.equal(body.material.shadowSide,T.BackSide);
  for(let i=0;i<tree.tag.arbor.crowns.length;i++){
    const from=center(tree,i);
    for(let j=0;j<96;j++){
      const d=V(Math.sin(j*2.39996),Math.sin(j*.412)*.9,Math.cos(j*2.39996)).normalize();
      assert(sight([body],from,d,1.18),'open crown '+i+' in direction '+j);
    }
  }
});

test('a server bite into overlapping crowns keeps the loose branch solid on both cutting paths',()=>{
  const tree=maple(),path=tree.tag.arbor.arms[7].path;
  const a=V().fromArray(path[0]),b=V().fromArray(path[1]),up=V(0,1,0);
  const n=b.clone().sub(a).cross(up).normalize();
  const filling=new T.MeshStandardMaterial({side:T.DoubleSide});
  filling.filling=true;
  const snap=hollow(tree,a.lerp(b,.45).addScaledVector(n,.045),n,up,118,filling,{
    body:4.68,biteScale:6.5,press:.86,plunge:1.7,form:'spoon',tool:'cherry',edge:[.007,.001,.021,.006]});
  const loose=snap.parts.find(p=>!p.fixed);
  const view=V(.12963,-.66786,.73291).normalize();
  const eye=center(tree,1).addScaledVector(view,-1.5);
  const hit=sight([loose.root.getObjectByName('Painted boughs')],eye,view);
  const normal=hit.face.normal.clone().multiplyScalar(.66).addScaledVector(view,-.58).normalize();
  const bite=p=>hollow(p,hit.point,normal,up,735,filling,{
    tool:'honey',body:3.89,biteScale:3.89*1.25,press:.75,edge:[.007,.001,.021,.006]});
  const cut=bite(loose);
  assert(cut.bit?.volume>0);
  const across=view.clone().cross(up).normalize(),down=view.clone().cross(across);
  const walls=cut.parts.flatMap(p=>p.root.children);
  for(let x=-5;x<=5;x++)for(let y=-5;y<=5;y++){
    const start=eye.clone().addScaledVector(across,x*.01).addScaledVector(down,y*.01);
    const face=sight(walls,start,view);
    assert.equal(face?.object.material,filling,'daylight at '+[x,y]);
    assert(face.distance>hit.distance&&face.distance<1.2);
  }
  const base=decoded(structuredClone(encoded(tree)));
  const worker=decoded(structuredClone(encoded(loose,supportWindow(cut.tool).union(cut.tool.box))));
  worker.form=stock(base);
  const replay=bite(worker);
  assert.equal(replay.bit.volume,cut.bit.volume);
  const lining=p=>p.parts[0].root.children.findLast(o=>o.material.filling).geometry.attributes.position.array;
  assert.deepEqual(lining(replay),lining(cut));
});
