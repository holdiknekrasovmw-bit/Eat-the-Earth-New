import * as T from 'three/webgpu';
import extension from './terrain/outer.webp';
import {outerRim} from './watershed.js';
import {Surface,fade} from './lib.js';
import {decodeArt} from './bitmap.js';

// Carry the actual stream, including the animated water, under the archways.
export function riverbed(s,land){
  const {nx,nz,cross,radius}=land;
  for(let j=0,l=0;j<=nz;j++)for(let i=0;i<=nx;i++,l++){
    const x=6+i/16,z=-6.5+j/16;
    const k=s.vert(x,cross[l],z,(x+radius)/(2*radius),1-(z+radius)/(2*radius));
    if(i&&j)s.quad(k-nx-2,k-1,k,k-nx-1);
  }
}

export async function farMap(){
  const img=await decodeArt(extension);
  const map=new T.Texture(img);map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;
  map.wrapS=T.RepeatWrapping;map.anisotropy=8;
  return map;
}
// Match the valley perimeter vertex for vertex before thinning the grid.
export async function horizon(scene,land,texture=farMap()){
  const {ring,point,rows,count,radii}=outerRim(land);
  const band=new Surface();
  for(let j=0;j<=rows;j++)for(let i=0;i<=count;i++){
    const [x,z]=point(i%count,radii[j]);
    // Round the outer edge away from the walkable region. Otherwise its
    // corners can be seen as a point on the open-water horizon.
    const stretch=1+fade(rows-29,rows,j)*(411/Math.hypot(x,z)-1);
    const n=band.vert(x*stretch,ring[j*count+i%count],z*stretch,i/count,1-j/rows);
    if(j&&i)band.quad(n-count-2,n-count-1,n,n-1);
  }
  for(let i=0;i<=count;i++){
    const [x,z]=point(i%count,1);
    const d=716/Math.hypot(x,z);
    const n=band.vert(x*d,0,z*d,i/count,0);
    if(i)band.quad(n-count-2,n-count-1,n,n-1);
  }
  const map=await texture;
  const m=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.94});
  band.finish(scene,m,false,true).name='Distant basin';
}
