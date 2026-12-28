import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {V,rng} from '../src/lib.js';
import {center,R} from '../src/earth-space.js';
import {behindCake,cutIndex,edibleGround} from '../src/ground.js';
import {runCut} from '../src/terrain-cut.js';
import {planetServing} from '../src/serving.js';
import {fractureSeed,spoon} from '../src/tear.js';
import {trimLayer,groundLining,cutNeighborhood} from '../src/crust.js';
import {profileOf,section} from '../src/topography.js';
import {shape,pack,unpack} from '../src/transfer.js';
import {findPurchase} from '../src/sponge.js';

function tool(point,radius,seq=0){
  const n=V(0,1,0),up=V(0,0,-1);
  return spoon(point,n,up,radius,fractureSeed(point,seq),true,1,
    {biteScale:radius/.0445,unit:radius/.085,compound:true},'matcha');
}

test('worker rim samples preserve the saved outline, seeded depth and all cavity buffers',()=>{
  const build=tool=>pack(groundLining(tool,[],()=>0,.03,{depth:(x,y,z)=>-y},null).cavity);
  for(const form of ['knife','carve','ember']){
    const original=spoon(V(.2,0,.1),V(0,1,0),V(0,0,-1),.16,482,true,1,
      {form,restoring:7,detail:8,plunge:1.2},'matcha',[[.8,.6,.9,42]]);
    const saved=structuredClone(original.params),expected=build(original);
    const packet=structuredClone([...saved,undefined,original.pattern]);
    const received=shape(packet);
    assert.equal(received.pattern,packet.at(-1));
    assert.equal(received.depth,original.depth);
    assert.deepEqual(received.params,saved);
    assert.deepEqual(build(received),expected);
    assert.deepEqual(build(shape(saved)),expected);
  }
});

test('old cut bins retain every overlapping brush in order, including outside lighting probes',()=>{
  const rand=rng(6827),randPoint=()=>V(rand.range(-8,8),rand.range(-8,8),rand.range(-8,8));
  const scoop=tool(V(),3),list=Array.from({length:152},(_,i)=>tool(randPoint(),rand.range(.003,2),i));
  for(const n of [0,10,25,80,152]){
    const tools=list.slice(0,n),nearby=cutNeighborhood(scoop,tools);
    for(const p of [...Array.from({length:700},randPoint),...tools.flatMap(t=>[t.o,t.box.min,t.box.max])]){
      const candidates=nearby(p.x,p.y,p.z);
      const relevant=t=>t.box.containsPoint(p);
      assert.deepEqual(candidates.filter(relevant),tools.filter(relevant));
    }
  }
});

test('a visible line of sight to any part of a cut prevents horizon culling',()=>{
  const rand=rng(7533),unit=()=>V(rand()-.5,rand()-.5,rand()-.5).normalize();
  const core=R*.96,inner=new T.Sphere(center,core);
  const eye=center.clone().add(V(0,1.1*R,0));
  assert(!behindCake(eye,new T.Sphere(V(),5),core));
  assert(behindCake(eye,new T.Sphere(center.clone().add(V(0,-R,0)),5),core));
  for(let i=0;i<1000;i++){
    const origin=center.clone().addScaledVector(unit(),R*rand.range(1.01,1.22));
    const box=new T.Sphere(center.clone().addScaledVector(unit(),R*rand.range(.98,1.06)),rand()*R*.15);
    if(!behindCake(origin,box,core))continue;
    for(let j=0;j<16;j++){
      const target=box.center.clone().addScaledVector(unit(),box.radius);
      const chord=new T.Line3(origin,target);
      assert(inner.containsPoint(chord.closestPointToPoint(center,true,V())));
    }
  }
});

test('batched sight lines preserve the same reachable cuts after trimming, undo and reset',()=>{
  const index=cutIndex(),cells=[],rand=rng(668);
  for(let i=0;i<231;i++){
    const mid=V(2*Math.sin(i*.02),.044*i,-i*.22);
    const cutBounds=new T.Box3().setFromCenterAndSize(mid,V(.33,1,.57));
    const tile={bounds:cutBounds.clone().expandByScalar(.021),patch:{cutBounds,children:[{}],i}};
    cells.push(tile);index.add(tile);
  }
  for(let i=0;i<20;i++)cells[i*8].patch=null;
  cells[26].patch.children=[];
  const check=()=>{
    for(let i=0;i<420;i++){
      const ray=new T.Ray(V(rand.range(-2,2),15,-i*.133),V(rand.range(-.03,.03),-1,0).normalize());
      const expected=cells.filter(c=>c.patch?.children.length&&ray.intersectsBox(c.patch.cutBounds)).map(c=>c.patch.i);
      assert.deepEqual([...index.along(ray)].map(p=>p.i),expected);
    }
  };
  check();
  for(let i=0;i<32;i++){index.pop();cells.pop()}
  check();index.clear();cells.length=0;check();
});

test('only gather small, low-area crumbs in the last 1.5% of Earth',()=>{
  for(const [size,ratio,finish] of [[.3,.99,true],[.3,.96,false],[.55,.99,false]]){
    const g=new T.BoxGeometry(size,size,size),rest=[{root:{children:[{geometry:g}]},center:V()}];
    const total=(4*Math.PI/3)*1e6,eaten=total*ratio;
    const part={tag:{radius:1},cuts:[{params:{7:{planetEaten:eaten}}}]},tool={params:{7:{}}};
    const volume=planetServing(part,rest,tool,4000,{empty:true});
    assert.equal(rest.length===0,finish);
    if(finish)assert.equal(volume,total-eaten);
    else assert(volume<total-eaten);
    assert.equal(tool.params[7].planetEaten,eaten+volume);
  }
});

test('remaining volume cache follows edited indices and their undo',()=>{
  const g=new T.BoxGeometry(.5,.5,.5);
  const original=g.index.array.slice();
  function last(){
    const rest=[{root:{children:[{geometry:g}]},center:V()}];
    const part={tag:{radius:1},cuts:[{params:{7:{planetEaten:4e6}}}]};
    planetServing(part,rest,{params:{7:{}}},40000,{empty:true});
    return !rest.length;
  }
  assert(!last());
  g.index.array.fill(0);g.index.needsUpdate=true;
  assert(last());
  g.index.array.set(original);g.index.needsUpdate=true;
  assert(!last());
  g.dispose();
});

test('a fork wider than a house still touches the selected treetop',()=>{
  const crown=new T.Mesh(new T.BoxGeometry(5.4,12,5.4));
  crown.position.set(37,6,-16);crown.updateMatrixWorld();
  const hit=V(37,12,-16);
  for(const r of [31,33,44]){
    const t=tool(hit,r);
    const profile=profileOf(t,[],[section(crown)]);
    assert.ok(profile);
    const index=Math.floor(profile.data.length/2);
    assert.ok(profile.data[index]+t.o.y>11.95);
    const pair=groundLining(t,[],()=>0,t.r*.64,{depth:(x,y)=>-y},profile);
    assert.ok(pair.volume>0&&pair.peel.attributes.glaze);
    const mesh=new T.Mesh(unpack(structuredClone(pack(pair.peel))));
    const grip=findPurchase({root:{children:[mesh]}},hit,new T.Quaternion(),V(1,1,1),[[V(0,.1,0),V(0,-.1,0)]]);
    assert.equal(grip[0],true);
    mesh.geometry.dispose();
    pair.cavity?.dispose();pair.peel.dispose();
  }
});

test('a new incision does not count sponge already eaten at the same point',()=>{
  const t=tool(V(1,0,1),.035);
  t.params[7].compound=false;
  const revived=shape(JSON.parse(JSON.stringify(t.params)));
  const fill=cuts=>groundLining(revived,cuts,()=>0,t.r*.63,{depth:(x,y)=>-y},null);
  const a=fill([]),b=fill([t]);
  assert.ok(a.volume>1);
  assert.equal(b.volume,0);
  const other=tool(V(1,0,1),.035,1);
  const p=V(),normal=V(.5,-.46,.88).normalize();
  t.project(normal.x,normal.y,normal.z,p);
  assert.ok(Math.abs(revived.distance(p.x,p.y,p.z))<1e-6);
  assert.ok(Math.abs(other.distance(p.x,p.y,p.z))>1e-5);
  for(const data of [a,b]){data.cavity?.dispose();data.peel?.dispose()}
});

test('a second cut through surviving icing seats the fork, opens the surface and undoes cleanly',()=>{
  // The first scoop moves both original triangles to its patch. The next
  // fork hits the part left over on that patch, away from the first hole.
  const scene=new T.Scene(),g=new T.PlaneGeometry(4,4).rotateX(-Math.PI/2);
  const lawn=new T.Mesh(g,new T.MeshLambertMaterial({side:T.DoubleSide}));
  lawn.name='Matcha turf';lawn.position.y=.127;scene.add(lawn);
  const field=edibleGround({scene,map:{halfX:60,halfZ:90,base:()=>.127},
    world:{geo:{depth:(x,y)=>.127-y}},tags:[]});
  const at=x=>({x,y:.127,z:.03,key:'matcha'});
  const dir=V(0,0,-1),stroke={biteScale:2,body:1,form:'carve'};
  const ray=new T.Raycaster(V(.21,.137,.03),V(0,-1,0),0,.02);
  const surface=()=>ray.intersectObjects([field.root,lawn]).length;
  const first=field.take(at(0),6,dir,{...stroke});
  const plan=field.plan(at(.21),7,dir,{...stroke});
  assert.equal(plan.surfaces.length,0);
  assert.equal(plan.previous.length,1);
  assert.equal(surface(),1);
  const cut=field.take(at(.21),7,dir,{...stroke},plan);
  const tine=[V(0,.012,0),V(0,-.012,0)];
  assert.deepEqual(findPurchase(cut.bit,V(.21,.127,.03),new T.Quaternion(),V(1,1,1),[tine]),[true]);
  assert.equal(surface(),0);
  cut.undo();cut.release();
  assert.equal(surface(),1);
  first.undo();first.release();
  assert.equal(surface(),1);
  assert.equal(field.eaten,0);
});

test('a compound worker cut trims an earlier icing patch even with no original layer left',()=>{
  const t=tool(V(),1.25),g=new T.PlaneGeometry(5,5).rotateX(-Math.PI/2);
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(12).fill(1),3));
  const work={added:[],state:[],street:[],outer:[],roof:[],props:[],
    interiors:[{id:43,projected:true,geometry:pack(g),seam:t.r*.017}]};
  const result=runCut(work,t,[],{depth:(x,y)=>-y},t.r*.63);
  assert.equal(result.edits.length,0);
  assert.deepEqual(result.old.map(([id])=>id),[43]);
  const sheet=new T.Mesh(unpack(result.old[0][1]),new T.MeshBasicMaterial({side:T.DoubleSide}));
  const probe=x=>new T.Raycaster(V(x,1,0),V(0,-1,0)).intersectObject(sheet);
  assert.equal(probe(0).length,0);
  assert(probe(2.45).length);
});

test('a prepared index mask and subsequent local cut undo independently',()=>{
  const o=new T.Mesh(new T.PlaneGeometry(12,12,20,20).rotateX(-Math.PI/2));
  const f=section(o),g=o.geometry,start=g.index.array.slice(),undo=[];
  f.order=0;
  const t=tool(V(),1.6);
  const finished=new Map([[0,{count:2,ranges:new Uint32Array([0,6])}]]);
  trimLayer(f,{...t,finished},undo);
  const masked=o.geometry.index.array.slice();
  assert.notDeepEqual(masked,start);
  const cut=trimLayer(f,t,undo);
  assert.ok(cut.changed);
  assert.notDeepEqual(o.geometry.index.array,masked);
  while(undo.length>1)undo.pop()();
  assert.deepEqual(o.geometry.index.array,masked);
  undo.pop()();
  assert.equal(o.geometry,g);
  assert.deepEqual(o.geometry.index.array,start);
});
