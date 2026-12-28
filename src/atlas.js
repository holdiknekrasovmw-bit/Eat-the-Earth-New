import * as T from 'three/webgpu';
import albedo from './terrain/continents.webp';
import vapor from './terrain/cloudbanks.webp';
import disturbance from './terrain/disturbance.webp';
import coast from './terrain/shore.webp';
import {elevations} from './elevations.js';
import shape from './terrain/relief.webp';
import space from './terrain/orbit.webp';
import granite from './terrain/granite.webp';
import {clamp} from './lib.js';
import {decodeArt} from './bitmap.js';

export async function painting(src,lite=false,data=false,bitmap=false){
  const image=await decodeArt(src,bitmap);
  let pixels=image;
  if(lite&&image.width>2160){
    pixels=document.createElement('canvas');
    pixels.width=image.width/2;pixels.height=image.height/2;
    pixels.getContext('2d').drawImage(image,0,0,pixels.width,pixels.height);
    image.close?.();
  }
  const map=new T.Texture(pixels);
  if(!data)map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=8;map.wrapS=T.RepeatWrapping;map.needsUpdate=true;
  return map;
}
async function surfaceMaps(lite,upload,bitmap,limited){
  // Hosted mobile art is already compact. Match its memory budget for
  // the standalone build too, without changing the high-end maps.
  const [color,bumps,detail,clouds,shore,wind]=await Promise.all([painting(albedo,limited,false,bitmap),
    painting(shape,lite,true,bitmap),painting(granite,false,true,bitmap),painting(vapor,limited,true,bitmap),
    painting(coast,limited,false,bitmap),painting(disturbance,false,true,bitmap)]);
  wind.wrapT=detail.wrapT=T.RepeatWrapping;
  if(!lite)for(const map of [color,bumps,detail,clouds,shore,wind])map.anisotropy=16;
  if(upload)await upload(color,bumps,detail,clouds,shore,wind);
  // Same field drives highlights on the water, relief, and the flavour
  // of the surface layer. Keep a smaller CPU copy for the fork.
  const keys=document.createElement('canvas');
  const W=keys.width=2160,H=keys.height=W/2,g=keys.getContext('2d',{willReadFrequently:true});
  g.drawImage(bumps.image,0,0,W,H);
  // The CPU only needs the four flavour classifications, never RGBA.
  // Store a single byte per sample and free the temporary canvas.
  const surface=new Uint8Array(W*H),names=['blueberry','caramel','forest','matcha'];
  const pixels=g.getImageData(0,0,W,H).data;
  for(let i=0,k=0;i<surface.length;i++,k+=4)
    surface[i]=pixels[k+1]<126?0:pixels[k+2]>150?1:pixels[k]>115?2:3;
  keys.width=keys.height=1;
  function keyAt(lon,lat){
    const x=clamp(Math.floor((lon+180)*W/360),0,W-1);
    const y=clamp(Math.floor((90-lat)*H/180),0,H-1);
    return Math.abs(lat)>68?'vanilla':names[surface[y*W+x]];
  }
  return {color,bumps,detail,clouds,shore,keyAt,wind};
}
export async function hemisphere(lite,upload,bitmap,heightData=elevations(),limited=false){
  // Start the GPU copies as soon as the paint is decoded, even if the
  // worker is still using the elevation buffer to build the continents.
  const [maps,heights]=await Promise.all([surfaceMaps(lite,upload,bitmap,limited),heightData]);
  return {...maps,heights};
}
export const night=(lite,bitmap)=>painting(space,lite,false,bitmap);
