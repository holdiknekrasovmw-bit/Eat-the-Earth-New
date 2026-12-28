import test from 'node:test';
import {strict as assert} from 'node:assert';
import * as T from 'three/webgpu';
import {batch} from '../src/static.js';
import {fence} from '../src/fence.js';
import {addTree} from '../src/grove.js';
import {plan} from '../src/portions.js';
import {V,rng} from '../src/lib.js';
import {carve,fragmentAt} from '../src/carve.js';
import {hollow} from '../src/scoop.js';
import {stock,connected} from '../src/stock.js';
import {gravity,rapierReady} from '../src/gravity.js';
import {Streetscape} from '../src/plan.js';
import {encoded,decoded} from '../src/transfer.js';
import {surfaceRaycast} from '../src/ray-sections.js';

// Exercise the same generated meshes and batch extraction as the town.
// The cuts are through wood, so a blank texture atlas is sufficient here.
function fixture(kind,length=6){
  const canvas=globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas=class {
    constructor(w,h){this.width=w;this.height=h}
    getContext(){
      const pixels=()=>({data:new Uint8ClampedArray(this.width*this.height*4)});
      return new Proxy({createImageData:pixels,getImageData:pixels,
        createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},
        {get:(obj,key)=>obj[key]??(()=>{})});
    }
  };
  try{
    const scene=new T.Group(),cedar=kind==='cedar';
    const obj=kind==='tree'?addTree(scene,0,0,8.99,rng(5338).int(1,1e8),'maple'):
      fence(scene,[0,0],[cedar?16:length,0],{style:kind,height:cedar?1.88:.956,low:cedar});
    batch(scene);scene.updateMatrixWorld(true);
    plan(obj.foodTag);carve(obj.foodTag);
    return obj.foodTag.parts[0];
  }finally{
    if(canvas)globalThis.OffscreenCanvas=canvas;
    else delete globalThis.OffscreenCanvas;
  }
}
function stroke(p,point,n,size,form='spoon',seed){
  const tree=p.tag.kind==='tree';
  return hollow(p,point,n,V(0,1,0),seed??(tree?118:82),{filling:true},{
    body:size*.72,biteScale:size,press:.86,plunge:tree?1.7:1,form,
    tool:form==='knife'?'mint':'cherry',edge:[.007,.001,.021,.006]});
}
function inWorker(p){
  const q=decoded(structuredClone(encoded(p)));
  q.form=stock(q);q.ids=q.form.ids;
  return q;
}

async function falls(p,cut,eye,frames=120){
  await rapierReady;
  const map=new Streetscape({id:'planet',index:0}),tag=p.tag;
  map.drop=()=>0;
  const world=gravity({map,scene:new T.Group(),tags:[tag],lights:{sun:{shadow:{}}}});
  try{
    for(let i=0;i<4;i++)world.prepare({bit:p,result:cut});
    const undo=world.detach(p,{position:eye},cut).undo;
    assert.equal(world.rigs.size,2);
    const loose=cut.parts.find(part=>!part.fixed),held=cut.parts.find(part=>part.fixed);
    const centre=q=>q.center.clone().applyMatrix4(q.rig.root.matrixWorld);
    const top=centre(loose),base=centre(held);
    assert(loose.rig.body.numColliders()>0);
    for(let j=0;j<frames;j++){
      world.update(1/60);
      if(j===5)assert(centre(loose).y<=top.y+.01,'the broken piece should not pop upward');
    }
    assert(centre(loose).y<top.y-.42,'the detached piece should drop clear');
    assert(centre(held).distanceTo(base)<1e-5,'neighbouring wood should remain fixed');
    undo();
    assert.equal(world.rigs.size,0);
    assert(!tag.rigs);
    for(const r of tag.regions)if(r.backup)
      assert.deepEqual(r.mesh.geometry.index.array.slice(r.start,r.end),r.backup);
  }finally{world.w.free()}
}

test('only the severed bough, its fork and their leaves drop, even where crowns overlap',async()=>{
  const p=fixture('tree'),path=p.tag.arbor.arms[7].path;
  const a=V().fromArray(path[0]),b=V().fromArray(path[1]);
  const n=b.clone().sub(a).cross(V(0,1,0)).normalize();
  const point=a.lerp(b,.45).addScaledVector(n,.045);
  const nick=stroke(p,point,n,2.66);
  assert(nick.bit&&nick.parts.length===1&&nick.parts[0].fixed);
  const cut=stroke(p,point,n,6.5);
  assert.equal(cut.parts.length,2);
  const moving=cut.parts.find(q=>!q.fixed),still=cut.parts.find(q=>q.fixed);
  const crown=q=>q.root.getObjectByName('Summer leaves').geometry.attributes;
  const arms=q=>new Set([...crown(q).twig.array].map(v=>Math.floor(v/32)));
  assert.deepEqual(arms(moving),new Set([7,8]));
  assert(!arms(still).has(7)&&!arms(still).has(8)&&arms(still).has(9));
  const repeat=stroke(inWorker(p),point,n,6.5);
  assert.deepEqual(repeat.parts.map(q=>q.ids),cut.parts.map(q=>q.ids));
  const vertex=V().fromBufferAttribute(crown(moving).position,0);
  assert(still.bounds.containsPoint(vertex));
  const rigs=[{group:[still]},{group:[moving]}];
  assert.equal(fragmentAt({rigs},p.slot,vertex),moving);
  // The loose bough can still be eaten. Biting it again must not
  // reconnect it to the trunk or make an untouched neighbour move.
  const next=stroke(moving,V().fromArray(path[1]).addScaledVector(n,.081),n,2.3);
  assert(next.bit&&next.parts.length===1&&!next.parts[0].fixed);
  await falls(p,cut,point.clone().add(n));
});

test('two strokes meeting from opposite sides can finish the same cut',()=>{
  const p=fixture('tree'),path=p.tag.arbor.arms[7].path;
  const a=V().fromArray(path[0]),b=V().fromArray(path[1]);
  const n=b.clone().sub(a).cross(V(0,1,0)).normalize(),centre=a.lerp(b,.45);
  const cast=surfaceRaycast();
  const bite=(q,normal,seed)=>{
    const ray=new T.Raycaster(centre.clone().add(normal),normal.clone().negate(),0,2),hits=[];
    for(const mesh of q.root.children)cast(mesh,ray,hits);
    const hit=hits.sort((a,b)=>a.distance-b.distance)[0];
    assert.equal(hit.object.name,'Painted trunks');
    return stroke(q,hit.point,normal,5.3,'spoon',seed);
  };
  const first=bite(p,n,118);
  assert(first.bit&&first.parts.length===1&&first.parts[0].fixed);
  const second=bite(first.parts[0],n.clone().negate(),119);
  assert.equal(second.parts.length,2);
  assert.equal(second.parts.filter(q=>!q.fixed).length,1);
});

test('a trunk can lose its crown while the exposed stump remains rooted',async()=>{
  const p=fixture('tree'),at=V(.06,1.46,.18),n=V(0,0,1);
  const nick=stroke(p,at,n,2.75);
  assert(nick.bit&&nick.parts.length===1&&nick.parts[0].fixed);
  const cut=stroke(p,at,n,13);
  assert.equal(cut.parts.length,2);
  assert(cut.parts.find(q=>!q.fixed).bounds.min.y>1.1);
  assert(cut.parts.find(q=>q.fixed).bounds.max.y<1.6);
  await falls(p,cut,V(.1,1.57,1.95),240);
});

test('a picket stays up on its second rail but the loose end above the rail falls',async()=>{
  const p=fixture('picket'),x=p.tag.timber.panels[1].x,n=V(0,0,1);
  const middle=stroke(p,V(x,.37,.051),n,2.75,'knife');
  assert(middle.bit&&middle.parts.length===1&&middle.parts[0].fixed);
  assert(!middle.loose.length);
  const top=stroke(p,V(x,.68,.051),n,2.75,'knife');
  assert.equal(top.parts.length,2);
  assert(top.parts.find(q=>!q.fixed).bounds.min.y>.65);
  await falls(p,top,V(x,.68,.8));
});

test('a painted rail has one surface at the trim, and grain wraps around a bitten picket edge',()=>{
  const p=fixture('picket'),{height,panels}=p.tag.timber;
  const x=(panels[2].x+panels[3].x)/2;
  const through=new T.Raycaster(V(x,height*.69-.039,.25),V(0,0,-1));
  const hits=through.intersectObject(p.root);
  assert.equal(hits.filter(h=>Math.abs(h.point.z-.0135)<1e-6).length,1);
  const edge=(part,z)=>new T.Raycaster(V(x,.389,z),V(-1,0,0)).intersectObject(part.root)[0];
  const front=edge(p,.049),back=edge(p,.019);
  assert(front.uv.distanceTo(back.uv)>.08,'a side wall must use the depth of the grain map');
  const contact=edge(p,.034);
  const cut=stroke(p,contact.point,V(1,0,0),1.35,'knife');
  assert(cut.bit?.volume>0);
  const carried=edge(cut.bit,.034);
  assert.equal(carried.object.material,contact.object.material);
  assert(carried.uv.distanceTo(contact.uv)<1e-5);
  assert(carried.point.distanceTo(contact.point)<1e-5);
});

test('the cut surface follows the actual trim, finial and rail thickness, including after transfer',()=>{
  for(const kind of ['picket','cedar','rail']){
    const source=fixture(kind,8.56);
    for(const p of [source,inWorker(source)]){
      const {height,panels,st}=p.tag.timber;
      const depth=p.form.depth;
      if(kind==='rail'){
        const y=height*.853;
        for(const sign of [-1,1]){
          assert(depth(.73,y+sign*.063,-.014)>0);
          assert(depth(.73,y+sign*.064,-.014)<0);
        }
        continue;
      }
      const x=(panels[2].x+panels[3].x)/2;
      assert(depth(x,height*.195-.04,-.014)>0);
      assert.equal(depth(x,height*.195-.044,-.014)>0,kind==='picket');
      assert(depth(x,height*.89,.03)<0);
      if(kind==='cedar')continue;
      const top=height*1.018+.045,half=(st*.835+.017)*.5*Math.SQRT1_2;
      assert(depth(half-.0005,top,0)>0);
      assert(depth(half+.0005,top,0)<0);
      assert(depth(panels[2].x,height*.69,.0545)>0);
      assert(depth(panels[2].x+.008,height*.69,.0545)<0);
    }
  }
});

test('a tiny seam between cedar boards cannot support a cut board',async()=>{
  const p=fixture('cedar'),x=p.tag.timber.panels[1].x,n=V(0,0,1);
  const point=V(x,1.53,.051);
  const nick=stroke(p,point,n,2.75,'knife');
  assert(nick.bit&&nick.parts.length===1&&nick.parts[0].fixed);
  const cut=stroke(p,point,n,4.5);
  assert.equal(cut.parts.length,2);
  const loose=cut.parts.find(q=>!q.fixed);
  assert(loose.size.x<p.tag.timber.pw+.01);
  assert(loose.bounds.min.y>1.5);
  await falls(p,cut,V(x,1.53,.8));
});

test('both sides of the street gate retain every overhanging post cap',()=>{
  for(const length of [4.28,5.61,6.03]){
    const p=fixture('picket',length);
    const {groups}=connected(p,{distance:()=>1,r:.05});
    assert.equal(groups.length,1);
    assert(groups[0].fixed);
  }
});

test('a rail stays on its far post until the second through-cut releases it',()=>{
  const p=fixture('rail'),y=.956*.853,n=V(0,0,1);
  const left=stroke(p,V(.46,y,.012),n,3.5,'knife');
  assert(left.bit&&left.parts.length===1&&left.parts[0].fixed);
  const right=stroke(left.parts[0],V(1.56,y,.012),n,3.5,'knife');
  assert.equal(right.parts.length,2);
  const span=right.parts.find(q=>!q.fixed);
  assert(span.size.x>.5&&span.size.x<1.3);
  assert(Math.abs(span.center.x-1)<.1&&Math.abs(span.center.y-y)<.1);
});
