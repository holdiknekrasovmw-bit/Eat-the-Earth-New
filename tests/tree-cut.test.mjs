import test from 'node:test';
import {strict as assert} from 'node:assert';
import * as T from 'three/webgpu';
import {Batch,branch,C,rng,V} from '../src/grove-shapes.js';
import {food,batch} from '../src/static.js';
import {plan} from '../src/portions.js';
import {carve} from '../src/carve.js';
import {hollow} from '../src/scoop.js';
import {stock} from '../src/stock.js';
import {actions} from '../src/fork.js';
import {encoded,decoded} from '../src/transfer.js';
import {surfaceRaycast} from '../src/ray-sections.js';

// The first approximation of the interior used to read the first leaf
// above a hollow trunk as its lower end. Exercise the actual bark sweep,
// paint batching and shell extraction without requiring a canvas.
function trunk(radius=.245,sides=12){
  const batchRoot=new T.Group(),tree=new T.Group(),wood=new Batch();
  tree.position.set(5.28,.14,1.53);
  tree.rotateY(-Math.PI/2);
  const tag=food(tree,'tree',{h:8.99,type:'maple'});
  batchRoot.add(tree);
  const path=[V(0,-.064,0),V(0,.4,0),V(.011,1,.012),V(.023,2.1,.022),V(.017,3.2,.012)];
  branch(wood,path,[1.55,1.12,.98,.91,.67].map(a=>radius*a),sides,C(0x8d5a49),rng(238));
  wood.mesh(tree,new T.MeshLambertMaterial(),'Painted trunks');
  batch(batchRoot);batchRoot.updateMatrixWorld(true);
  plan(tag);carve(tag);
  return tag.parts[0];
}
const cast=surfaceRaycast();
const look=(p,x,y,back=false)=>{
  const ray=new T.Raycaster(V(x,y,back?-1:1),V(0,0,back?1:-1),0,2);
  const hits=[];
  for(const mesh of p.root.children)cast(mesh,ray,hits);
  return hits.sort((a,b)=>a.distance-b.distance)[0];
};
const sponge=new T.MeshStandardMaterial({side:T.DoubleSide});
sponge.filling=true;
const knife={body:1.65,biteScale:1.65*1.33,press:.778,cant:.03,rake:.628,
  tool:'mint',form:actions.mint.form,edge:[.007,.001,.021,.006]};
function cut(p,x,y,seed){
  const hit=look(p,x,y);
  assert(hit,'the sight line should still land on cake');
  const n=hit.face.normal.clone();
  if(n.z<0)n.negate();
  n.multiplyScalar(.66).addScaledVector(V(0,0,1),.58).normalize();
  const r=hollow(p,hit.point,n,V(0,1,0),seed,sponge,knife);
  assert(r.bit?.volume>0);assert.equal(r.bit.key,'roll');
  return r;
}

test('a tree is solid down to its roots, including after transfer to the cut worker',()=>{
  for(const sides of [6,7,9,12]){
    const p=trunk(.245,sides);
    const copy=decoded(structuredClone(encoded(p))),worker=stock(copy);
    for(let y=.15;y<2.06;y+=.113)for(let j=0;j<12;j++){
      const a=j*Math.PI/6,x=.105*Math.sin(a),z=.105*Math.cos(a);
      const depth=p.form.depth(x,y,z);
      assert(depth>.03,'missing core at '+[sides,x,y,z]);
      assert.equal(worker.depth(x,y,z),depth);
      assert(worker.depth(x,-.1,z)<0,'air below the trunk must stay air');
    }
  }
});

test('overlapping knife strokes leave a visible interior and the untouched back intact',()=>{
  let p=trunk();
  const back=look(p,0,1.7,true);
  for(const [x,y,seed] of [[0,1.7,173],[-.05,1.737,922],[.004,1.787,198],[.041,1.562,211]]){
    const result=cut(p,x,y,seed);
    assert.equal(result.parts.length,1);
    p=result.parts[0];
    assert.equal(look(p,x,y).object.material,sponge);
    const untouched=look(p,0,1.7,true);
    assert(!untouched.object.material.filling);
    assert(back.point.distanceTo(untouched.point)<1e-6);
    for(let a=-6;a<=6;a++)for(let b=-6;b<=6;b++){
      const face=look(p,x+a*.006,y+b*.006);
      assert(face&&face.point.z>.02,'a shallow scrape let daylight through');
    }
  }
});

test('a real cut all the way across a slender branch still opens a hole',()=>{
  const p=trunk(.012,7),x=.017,y=1.6;
  assert(look(p,x,y)&&look(p,x,y,true));
  const {parts}=cut(p,x,y,940);
  assert(!parts.some(q=>look(q,x,y)||look(q,x,y,true)));
  assert(parts.some(q=>look(q,x,y-.27)));
  assert(parts.some(q=>look(q,x,y+.27)));
});

