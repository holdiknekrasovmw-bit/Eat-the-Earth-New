import test from 'node:test';
import assert from 'node:assert/strict';
import {Surface,V} from '../src/lib.js';
import {woodland} from '../src/copse.js';
import {pack,unpack} from '../src/transfer.js';

// A broadleaf and a spruce by the street, an upper valley tree and a
// high-country pair. The first soil coordinate at each site is sampled
// from the previous map so a change in branch count cannot reseed a row.
const sites=[
  [4.75,-2.25,4.650631912,-2.295373926],
  [12.25,5.75,12.089219965,5.605372585],
  [25.25,-22.75,25.222580198,-22.794194060],
  [62.75,-61.75,62.621741195,-61.798169531],
  [85.75,-55.75,85.586413292,-55.833172802]
];
function plant(){
  const soil=new Surface(),wood=woodland(soil);
  for(const [x,z,X,Z] of sites){
    const corners=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([u,v])=>soil.vert(x+u*.25,1.25,z+v*.25));
    const a=soil.pos.length,b=wood.canopy.pos.length;
    wood.grow(corners,x,z,.5,1.25,.15,.6);
    assert(Math.abs(soil.pos[a]-X)<1e-7);
    assert(Math.abs(soil.pos[a+2]-Z)<1e-7);
    assert(wood.canopy.pos[b+1]<soil.pos[a+1]);
    for(let j=b;j<wood.canopy.pos.length;j+=3){
      const [u,y,v]=wood.canopy.pos.slice(j,j+3);
      assert(y>=1.25&&Math.hypot(x-u,z-v)<.6);
    }
  }
  return wood.canopy.geometry();
}
test('crown detail preserves planted positions and the worker reproduces the complete edible geometry',()=>{
  const g=plant(),other=plant();
  assert.deepEqual(pack(g),pack(unpack(pack(other))));
});
test('valley trunks, forks, folded leaves and spruce tiers are closed with usable texture coordinates',()=>{
  const g=plant(),{normal:n,position:p,uv}=g.attributes;
  assert.equal(p.count,n.count);
  for(let i=0;i<p.count;i++){
    assert(Math.abs(V().fromBufferAttribute(n,i).length()-1)<1e-5);
    assert(uv.getX(i)>0&&uv.getX(i)<1&&uv.getY(i)>0&&uv.getY(i)<1);
  }
  const edges=new Map(),index=g.index.array;
  function add(i,j){
    const k=i*p.count+j;
    edges.set(k,(edges.get(k)||0)+1);
  }
  for(let j=0;j<index.length;j+=3){
    const a=index[j],b=index[j+1],c=index[j+2];
    add(a,b);add(b,c);add(c,a);
    const du=uv.getX(b)-uv.getX(a),dv=uv.getY(b)-uv.getY(a);
    assert(Math.abs(du*(uv.getY(c)-uv.getY(a))-dv*(uv.getX(c)-uv.getX(a)))>1e-8);
  }
  for(const [edge,hits] of edges){
    const a=Math.floor(edge/p.count),b=edge%p.count;
    assert.equal(hits,1);
    assert.equal(edges.get(b*p.count+a),1);
  }
});
