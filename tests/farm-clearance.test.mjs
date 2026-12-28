import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group} from 'three/webgpu';
import {homesteads,nearBuilding} from '../src/homesteads.js';
import {landform} from '../src/watershed.js';
import {verges} from '../src/verge.js';
import {orchard} from '../src/orchard.js';
import {scenery} from '../src/scenery.js';
import {rng} from '../src/lib.js';

const land=landform(),scene=new Group();
homesteads(scene,land);
const [buildings,props]=scene.children;
const vertices=(mesh,from=0,to=mesh.geometry.index.count)=>{
  const {index,attributes:{position:p}}=mesh.geometry;
  return Array.from(new Set(index.array.subarray(from,to)),i=>[p.getX(i),p.getY(i),p.getZ(i)]);
};
// The barns sit at different angles. A gap in any ground-plane projection
// proves the two complete meshes are separated, even under the eaves.
const axes=Array.from({length:36},(_,i)=>[Math.cos(i*Math.PI/36),Math.sin(i*Math.PI/36)]);
const lots=buildings.regions.map(({tag,start,end},i)=>{
  const points=vertices(buildings,start,end);
  const limits=axes.map(([c,s])=>{
    const p=points.map(([x,,z])=>x*c+z*s);
    return [Math.min(...p),Math.max(...p)];
  });
  return {name:tag.name+' '+i,tag,points,limits};
});

test('all cuttable farm landmarks have room between their roofs, steps and walls',()=>{
  assert.deepEqual(lots.map(lot=>lot.tag.name),[
    'Barn','Silo','Cottage','Cottage','Barn','Silo','Cottage','Barn','Silo',
    'Cottage','Cottage','Headland light','Cottage','Orchard mill'
  ]);
  for(const [i,a] of lots.entries())for(const b of lots.slice(i+1)){
    const gap=Math.max(...a.limits.map(([lo,hi],j)=>Math.max(b.limits[j][0]-hi,lo-b.limits[j][1])));
    assert(gap>.13,a.name+' against '+b.name+', gap '+gap);
  }
});

test('the terrain under each foundation supports it without burying the doorways',()=>{
  for(const {name,tag,points} of lots){
    const [x,y,z]=tag.frame.elements.slice(12);
    assert(nearBuilding(x,z),name);
    const base=points.filter(([,Y])=>Y<y-.1);
    assert(base.length>=4,name);
    for(const [x,yBottom,z] of base){
      const level=land.altitude(x,z);
      assert(level>yBottom,name+' floating above ground');
      assert(Math.abs(level-y)<.017,name+' on an ungraded slope');
    }
    for(const [x,Y,z] of points)if(Y>y+.08)assert(land.altitude(x,z)<Y,name+' buried');
  }
});

test('farm equipment, yard fences and flower beds stay outside the buildings',()=>{
  const outside=([x,,z],lot)=>axes.some(([c,s],i)=>{
    const [lo,hi]=lot.limits[i],d=x*c+z*s;
    return d<lo||d>hi;
  });
  for(const point of vertices(props))for(const lot of lots)assert(outside(point,lot),lot.name);
  // Remove other planting restrictions so a building must protect itself
  // even when a field ends in its yard or its path is absent.
  const flowers=new Group();
  verges(flowers,land,{feature:()=>false,roadAt:()=>false});
  const p=flowers.children[0].geometry.attributes.position;
  for(let i=0;i<p.count;i++)assert(!nearBuilding(p.getX(i),p.getZ(i)));
});

test('orchard crowns, fruit, flower heads and hay rolls have no open edges or collapsed texture triangles',()=>{
  const kit=scenery(land,21786),{surface:s}=kit;
  const rows=kit.place(-13.91,10.01,.145),crop=orchard(s);
  for(const n of [4,5,6])crop.leaves(rows,n,.63,-1,.21,.22,.193,0x88bd56,n);
  crop.bloom(rows,0,.6,-1,0xe55c2c,rng(153));
  crop.bloom(rows,1,.6,-1,0x9862cb,rng(776),false,true);
  crop.bloom(rows,2,.6,-1,0xff8d84,rng(962),true);
  crop.fruit(rows,3,.6,-1,0xfd2815,rng(461));
  crop.bale(rows,0,0,.187,0xefa554);
  const point=i=>s.pos.slice(3*i,3*i+3).map(v=>Math.round(v*1e6)).join('/');
  const edges=new Map();
  for(let i=0;i<s.idx.length;i+=3){
    const [a,b,c]=s.idx.slice(i,i+3).map(p=>p*2),uv=s.uv;
    const area=(uv[b]-uv[a])*(uv[c+1]-uv[a+1])-(uv[c]-uv[a])*(uv[b+1]-uv[a+1]);
    assert(Math.abs(area)>1e-8);
    for(let j=0;j<3;j++){
      const edge=[point(s.idx[i+j]),point(s.idx[i+(j+1)%3])].sort().join(' ');
      edges.set(edge,(edges.get(edge)||0)+1);
    }
  }
  for(const count of edges.values())assert.equal(count,2);
});
