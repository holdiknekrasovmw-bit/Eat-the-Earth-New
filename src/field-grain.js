import * as T from 'three/webgpu';
import {rng,TAU} from './lib.js';

// A repeating ground detail map. The red channel holds grass, green
// carries the stony shoulder, blue picks out little heads of clover.
// Keep the marks in metre space so stepping forward never resizes them.
const n=512;
export function grainPixels(){
  const mask=n-1,r=rng(26648),bytes=new Uint8Array(n*n*4);
  for(let k=0;k<bytes.length;k+=4){
    bytes[k]=r.int(105,148);bytes[k+1]=r.int(106,149);bytes[k+3]=255;
  }
  function mark(x,y,a,length,width,channel,value){
    const c=Math.cos(a),s=Math.sin(a);
    const dx=Math.ceil(Math.abs(length*c)+Math.abs(width*s));
    const dy=Math.ceil(Math.abs(length*s)+Math.abs(width*c));
    for(let j=Math.floor(y)-dy;j<=y+dy;j++)for(let i=Math.floor(x)-dx;i<=x+dx;i++){
      const u=((i-x)*c+(j-y)*s)/length,v=((j-y)*c-(i-x)*s)/width;
      const q=u*u+v*v;
      if(q>=1)continue;
      const k=4*((i&mask)+(j&mask)*n)+channel;
      bytes[k]+=(value-bytes[k])*Math.min(1,(1-q)*3.1);
    }
  }
  for(let i=0;i<733;i++){
    const x=r()*n,y=r()*n,a=r.range(.55,2.59);
    const tint=r.range(91,196);
    for(let j=-3;j<=3;j++){
      const angle=a+.376*j,dx=Math.cos(angle),dy=Math.sin(angle);
      const k=r.range(3.1,11.7),u=x+k*dx,v=y+k*dy;
      mark(u+2,v+1,angle,k,2.01,0,r.range(19,81));
      mark(u,v,angle,k,r.range(.911,2.38),0,Math.min(255,tint+r.range(8,97)));
    }
    if(i%18===0)for(let j=0;j<4;j++){
      const a=TAU*j/4;
      mark(x+Math.cos(a)*2,y+Math.sin(a)*2,a,2.5,1.91,2,231);
    }
  }
  for(let i=0;i<3980;i++){
    const x=r()*n,y=r()*n,a=r()*TAU,k=1.31+5.61*r()**4;
    const w=k*r.range(.41,.86);
    mark(x+1.2,y+.75,a,k,w,1,33);
    mark(x,y,a,k,w,1,r.range(83,226));
  }
  return bytes;
}
export function fieldGrain(bytes=grainPixels()){
  const map=new T.DataTexture(bytes,n,n);
  map.name='Clover and gravel';
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipMapLinearFilter;
  map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true;
  return map;
}
