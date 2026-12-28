import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three/webgpu';
import {stock} from '../src/stock.js';

// At this size the profile has one sample per centimetre. A single
// missing sample seals like a paint seam, but a wide opening stays open.
function panels(){
  const root=new T.Group();
  for(const [lo,hi] of [[0,1.995],[2.005,3.8],[4.2,6.96]]){
    const g=new T.BoxGeometry(6.96,hi-lo,1.5).translate(0,(hi+lo)/2,0);
    root.add(new T.Mesh(g));
  }
  const bounds=new T.Box3().setFromObject(root);
  return {root,tag:{kind:'tree'},bounds,size:bounds.getSize(new T.Vector3())};
}

test('cut depth preserves narrow seams and rail openings in either scan direction',()=>{
  const p=panels(),a=stock(p),b=stock(panels());
  // A later cut can replace the shell before a new row is first queried.
  for(const mesh of p.root.children)mesh.geometry.attributes.position.array.fill(0);
  const samples=Array.from({length:696},(_,i)=>i*.01);
  const forward=samples.map(y=>a.depth(.125,y,.1));
  const backward=samples.reverse().map(y=>b.depth(.125,y,.1)).reverse();
  assert.deepEqual(forward,backward);
  assert(forward[200]>.64);
  assert(forward[400]<0);
});

test('column interval tests agree with individual depths and original vertex support',()=>{
  const p=panels(),form=stock(p),{nx,ny,nz,min,edge,q,nearest,depth}=form;
  assert(form.count>5000);
  const support=new Set();
  for(const m of p.root.children){
    const v=m.geometry.attributes.position.array;
    for(let i=0;i<v.length;i+=3)support.add(nearest(v[i],v[i+1],v[i+2]));
  }
  const start=min.clone().addScaledVector(edge,.5),ids=[];
  for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const i=x+nx*(y+ny*z);
    if(support.has(i)||depth(start.x+x*edge.x,start.y+y*edge.y,start.z+z*edge.z)>-q*.4)ids.push(i);
  }
  assert.deepEqual(form.ids,Int32Array.from(ids));
});
