import * as T from 'three/webgpu';
import {detailMaterial} from './surfaces.js';
import {clamp,rng,TAU} from './lib.js';

// Small tileable pigment and cloth patterns. UVs are baked at rest,
// so texture stays attached through jaw, elbow and hem deformations.
const cache=new Map();
export function finish(kind){
  if(cache.has(kind))return cache.get(kind);
  const knit=kind==='knit',woven=kind==='cloth',skin=kind==='skin';
  const rand=rng(987),n=256,data=new Uint8Array(n*n*4);
  const cols=Array.from({length:n},()=>rand()-.5);
  const lines=Array.from({length:n},()=>rand()-.5);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const a=i*TAU/n,b=j*TAU/n;
    const texture=rand()+rand()+rand()-1.5;
    const stain=Math.sin(5*a+3*b+Math.sin(12*b))+Math.cos(9*b-11*a+.75*Math.sin(9*a));
    let t=229+texture*13+stain*1.9;
    if(knit){
      const stitch=Math.sin(24*a+.98*Math.abs(Math.sin(9*b)));
      t+=16*stitch+10*Math.sin(48*a-5*b)+texture*12+6*cols[i]+2*lines[j];
    }else if(woven){
      t+=8*Math.sin(76*a+2*b+1.31*Math.sin(71*b))+8*Math.sin(59*b+.6*Math.cos(51*a));
      t+=5.4*cols[i]+4.5*lines[j]+12*texture;
    }else if(skin)t+=stain*1.2+4.32*texture;
    else t+=2*cols[i]+6*texture;
    const value=clamp(Math.round(t),145,255);
    data.set([value,value,value,255],4*(j*n+i));
  }
  const tex=new T.DataTexture(data,n,n);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
  tex.anisotropy=4;tex.generateMipmaps=true;tex.needsUpdate=true;
  tex.name=kind;
  const m=new T.MeshStandardMaterial({vertexColors:true,map:tex,roughness:skin?.682:knit?.902:woven?.872:.758});
  m.color.setRGB(1.117,1.117,1.117);
  detailMaterial(m,skin?'skin':knit||woven?'cotton':'enamel');
  cache.set(kind,m);
  return m;
}

export function bindSurface(geometry,kind){
  const {position,uv}=geometry.attributes;
  const scale=1/(kind==='skin'?198:kind==='knit'?126:kind==='cloth'?232:172);
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    uv.setXY(i,(x+.384*z+.033*y)*scale,(y-.331*z-.021*x)*scale);
  }
  uv.needsUpdate=true;
  return finish(kind);
}
