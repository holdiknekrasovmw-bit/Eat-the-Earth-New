import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import * as T from 'three/webgpu';
import {stock} from '../src/stock.js';
import {hollow} from '../src/scoop.js';
import {encoded,decoded} from '../src/transfer.js';
import {visiblePaint,leafMask,leafSection} from '../src/leaf-cut.js';
import {findPurchase} from '../src/sponge.js';
import {groundMaterials,roadways} from '../src/paving.js';
import {edibleGround} from '../src/ground.js';
import {baker} from '../src/baker.js';
import {localShade} from '../src/canopy.js';

const v=(...a)=>new T.Vector3(...a);
function sprig(){
  const g=new T.PlaneGeometry(1,1,5,5),bark=new T.BoxGeometry(.15,.75,.25);
  bark.translate(-.61,0,-.14);
  for(const geo of [g,bark])geo.setAttribute('color',new T.BufferAttribute(new Float32Array(geo.attributes.position.count*3).fill(1),3));
  const mask=new Uint8Array(8*8*4);
  for(let i=0;i<64;i++)mask[4*i+3]=i%8<4?255:0;
  const leaf=new T.MeshStandardMaterial();
  leaf.name='Folded leaves';leaf.alphaTest=.5;
  leaf.map={image:{width:8,height:8,getContext(){return {getImageData(){return {data:mask}}}}}};
  const root=new T.Group();
  root.add(new T.Mesh(g,leaf),new T.Mesh(bark,new T.MeshStandardMaterial()));
  const bounds=new T.Box3().setFromObject(root);
  const p={tag:{kind:'tree',h:.4,units:1,volumeScale:1},root,bounds,size:bounds.getSize(v()),slot:0,fixed:true,key:'matcha',cuts:[]};
  p.tag.parts=[p];return p;
}

test('a fork can only find filling behind visible leaf paint, on both sides of worker transfer',()=>{
  const p=sprig(),m=p.root.children[0].material;
  assert.equal(leafMask(m),leafMask(m));
  assert.equal(visiblePaint(m,{x:.23,y:.47}),true);
  assert.equal(visiblePaint(m,{x:.8,y:.47}),false);
  let volume;
  for(const piece of [p,decoded(structuredClone(encoded(p)))]){
    piece.form=stock(piece);piece.ids=piece.form.ids;
    const tool={r:.1,n:v(0,0,1),box:piece.bounds};
    const section=leafSection(piece.form.depth,tool);
    assert(section(-.25,.2,-.012)>0);
    assert(section(-.25,.2,-.1)<0);
    assert(section(.25,.2,-.012)<0);
    const bite=(x,savedVolume)=>hollow(piece,v(x,.2,0),tool.n,v(0,1,0),1214,{filling:true},
      {body:1.72,biteScale:1.9,edge:[.007,.001,.021,.006]},savedVolume);
    assert.equal(bite(.29).bit,null);
    assert.equal(bite(.85).bit,null);
    const result=bite(-.25);
    assert(result.bit.volume>0);
    assert(result.bit.root.children.some(o=>o.material.filling));
    assert.equal(bite(.29,result.bit.volume).bit,null);
    const saved=bite(-.25,result.bit.volume);
    assert.deepEqual(saved.bit.bounds,result.bit.bounds);
    assert.equal(saved.bit.root.children.length,0);
    assert.deepEqual(saved.parts[0].ids,result.parts[0].ids);
    volume??=result.bit.volume;
    assert.equal(result.bit.volume,volume);
  }
});

test('the tines grip painted leaves and pass through holes even after worker transfer',()=>{
  const source=sprig();
  for(const part of [source,decoded(structuredClone(encoded(source)))]){
    const tine=x=>[v(x,.176,.023),v(x,.176,-.024)];
    for(const side of [-1,1]){
      const pins=findPurchase(part,v(),new T.Quaternion(),v(side,1,1),
        [tine(-.21*side),tine(.18*side),tine(.31*side).reverse()]);
      assert.deepEqual(pins,[true,false,false]);
    }
  }
});

test('both cross streets meet the concrete gutter without coplanar road triangles',()=>{
  const scene=new T.Scene();
  roadways(scene,groundMaterials({road:null,pavement:null,turf:null,bark:null}));
  scene.updateMatrixWorld(true);
  for(const side of [-1,1])for(const x of [-31.277,20.31,35.172]){
    for(const z of [50.19,50.259,50.261,50.38,50.569]){
      const hits=new T.Raycaster(v(x,1,z*side),v(0,-1,0)).intersectObjects(scene.children,true)
        .filter(h=>Math.abs(h.point.y)<1e-6);
      assert.deepEqual(hits.map(h=>h.object.name),[z<50.26?'Road surface':'Lemon paving']);
    }
  }
});

test('road wear is trimmed with the paving without giving the fork a transparent target',()=>{
  const scene=new T.Scene();
  const surface=new T.PlaneGeometry(2,2).rotateX(-Math.PI/2);
  const road=new T.Mesh(surface,new T.MeshStandardMaterial());road.name='Road surface';
  const wear=new T.Mesh(surface.clone().translate(0,.002,0),new T.MeshStandardMaterial({
    transparent:true,opacity:.12,depthWrite:false,polygonOffset:true}));
  wear.name='Surface wear';
  scene.add(wear,road);
  const map={halfX:60,halfZ:90,base:()=>0},world={geo:{depth:(_x,y)=>-y}};
  const field=edibleGround({scene,map,world,tags:[]});
  assert.deepEqual(field.targets,[road]);
  assert.equal(field.layers.find(f=>f.o===road).order,0);
  const original=wear.geometry;
  const painted=x=>{
    const ray=new T.Raycaster(v(x,1,0),v(0,-1,0));
    return ray.intersectObjects([wear,field.root]).some(h=>h.object.visible&&h.object.material===wear.material);
  };
  assert(painted(0));
  const cell=field.choose(0,0,'cocoa',v());cell.entry=v(0,1,0);
  const cut=field.take(cell,1552,v(1,0,0),{body:1,biteScale:1,tool:'dessert'});
  assert(!painted(0)&&painted(.28));
  assert(!cut.bit.root.children.some(m=>m.material===wear.material));
  cut.undo();cut.release();
  assert.equal(wear.geometry,original);assert(painted(0));
});

test('roof shadow updates stay local until the old shadow can no longer cover the change',()=>{
  const sun=new T.DirectionalLight();sun.position.set(1,106,0);
  const patch=localShade(sun);
  patch.size(6656);sun.shadow.needsUpdate=false;
  assert(patch.stamp(v(11,6,8),.7));
  assert(patch.stamp(v(12,6,8),.7));
  assert(!patch.stamp(v(40,6,8),.7));
  patch.reset();
  assert(patch.stamp(v(40,6,8),.7));
  assert(!patch.stamp(v(40,6,8),10));
  sun.shadow.needsUpdate=true;
  assert(!patch.stamp(v(40,6,8),.7));
});

test('one failed cut does not put the rest of the run on the main thread',async t=>{
  const worker=globalThis.Worker;
  t.after(()=>{
    if(worker===undefined)delete globalThis.Worker;
    else globalThis.Worker=worker;
    delete globalThis.__SCOOP_WORKER__;
  });
  globalThis.__SCOOP_WORKER__='';
  let attempts=0;
  globalThis.Worker=class {
    postMessage({job,data}){
      if(!job)return;
      assert.equal(data.paving.older.additions.length,1);
      const response=++attempts===1?{job,error:'test cut'}:{job,result:{volume:12}};
      queueMicrotask(()=>this.onmessage({data:response}));
    }
    terminate(){}
  };
  const cutting=baker(true,{geo:{land:{}}});
  const stroke={tool:{params:[]},older:[{params:[]}],triangles:[],step:.01};
  assert.equal(await cutting.reline(stroke),null);
  assert.equal(cutting.enabled,true);
  assert.equal((await cutting.reline(stroke)).volume,12);
  assert.equal(attempts,2);
  cutting.dispose();
});
