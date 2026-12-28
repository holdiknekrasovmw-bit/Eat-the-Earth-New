import test from 'node:test';
import assert from 'node:assert/strict';
import {packGrain} from '../src/crumb-volume.js';

// Match linear sampling at texel centers, fractional positions and wraps.
function linear(data,x,y,z,w,h,d){
  const f=(u,n)=>{const v=u*n-.5,i=Math.floor(v);return [i,v-i]};
  const [a,u]=f(x,w),[b,v]=f(y,h),[c,t]=f(z,d);
  const wrap=(x,n)=>((x%n)+n)%n;
  const result=[0,0,0,0];
  for(let i=0;i<8;i++){
    const X=i&1,Y=(i>>1)&1,Z=i>>2;
    const weight=(X?u:1-u)*(Y?v:1-v)*(Z?t:1-t);
    const offset=(wrap(a+X,w)+w*(wrap(b+Y,h)+h*wrap(c+Z,d)))*4;
    for(let j=0;j<4;j++)result[j]+=weight*data[offset+j];
  }
  return result;
}
test('packing cake noise, filtered noise and normals into one texture preserves all three',()=>{
  const n=64;
  const maps=[n,n/2,n].map((size,i)=>({size,data:Uint8Array.from({length:4*size**3},(_,j)=>
    (Math.floor(j/3)*11+Math.floor(j/169)*31+Math.floor(j/16457)*3+i*71)%256)}));
  const {bytes,depth,layers}=packGrain(n,maps);
  assert.equal(depth,166);
  for(const [k,{size,start,scale}] of layers.entries()){
    for(const x of [-1.13,-.001,0,1/128,.992,1,4.62]){
      for(const y of [-3.59,0,.5,.94,2.08])for(const z of [-2.001,-1,-.01,0,.0001,.31,.5,.993,1,3.5]){
        const a=linear(maps[k].data,x,y,z,size,size,size);
        const b=linear(bytes,x*scale,y*scale,((z-Math.floor(z))*size+start)/depth,n,n,depth);
        a.forEach((value,i)=>assert.ok(Math.abs(value-b[i])<1e-9));
      }
    }
  }
});
