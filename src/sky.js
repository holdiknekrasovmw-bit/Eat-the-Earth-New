import * as T from 'three/webgpu';
import afternoon from './terrain/afternoon.webp';
import {decodeArt} from './bitmap.js';

// The same bank of cumulus stays over the coast through both scales.
export async function skyMap(){
  const sky=new T.Texture(await decodeArt(afternoon));sky.needsUpdate=true;
  sky.colorSpace=T.SRGBColorSpace;
  sky.wrapS=T.RepeatWrapping;
  return sky;
}
